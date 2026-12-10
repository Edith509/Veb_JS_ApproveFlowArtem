import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, FilterQuery, Model, Types } from 'mongoose';
import { ApprovalStatus } from '../common/enums/approval-status.enum';
import { RequestStatus } from '../common/enums/request-status.enum';
import { AuthUser } from '../common/interfaces/auth-user.interface';
import { parseObjectIdOrNotFound } from '../common/utils/object-id.util';
import { EventsGateway } from '../events/events.gateway';
import { Approval, ApprovalDocument } from '../requests/schemas/approval.schema';
import { RequestDocument, RequestEntity } from '../requests/schemas/request.schema';
import { ApprovalActionDto } from './dto/approval-action.dto';
import { ListApprovalsDto } from './dto/list-approvals.dto';
import { ReturnApprovalDto } from './dto/return-approval.dto';

interface DecisionPostCommit {
  requestId: string;
  requestTitle: string;
  authorId: string;
  reviewerId: string;
  nextReviewerId: string | null;
  nextApprovalId: string | null;
  nextStatus: RequestStatus;
  nextStage: number | null;
  versionNumber: number;
  guardVersion: number;
  action: 'approved' | 'rejected' | 'returned';
}

@Injectable()
export class ApprovalsService {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(Approval.name) private readonly approvalModel: Model<ApprovalDocument>,
    @InjectModel(RequestEntity.name) private readonly requestModel: Model<RequestDocument>,
    private readonly eventsGateway: EventsGateway,
  ) {}

  async listQueue(user: AuthUser, query: ListApprovalsDto) {
    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(query.limit || 20)));

    const filter: FilterQuery<ApprovalDocument> = {
      reviewerId: new Types.ObjectId(user.id),
    };
    if (query.status) {
      filter.status = query.status;
    }

    const [docs, total] = await Promise.all([
      this.approvalModel
        .find(filter)
        .sort({ status: 1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate({
          path: 'requestId',
          populate: [
            { path: 'categoryId', select: 'name code' },
            { path: 'authorId', select: 'fullName email' },
          ],
        })
        .lean(),
      this.approvalModel.countDocuments(filter),
    ]);

    const items = docs.map((doc: any) => {
      const req = doc.requestId && typeof doc.requestId === 'object' ? doc.requestId : null;
      const cat = req?.categoryId && typeof req.categoryId === 'object' ? req.categoryId : null;
      const author = req?.authorId && typeof req.authorId === 'object' ? req.authorId : null;

      return {
        id: doc._id.toString(),
        requestId: req ? req._id.toString() : doc.requestId?.toString(),
        versionNumber: doc.versionNumber,
        stageNumber: doc.stageNumber,
        status: doc.status,
        comment: doc.comment ?? null,
        reason: doc.reason ?? null,
        decidedAt: doc.decidedAt ? new Date(doc.decidedAt).toISOString() : null,
        createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
        request: req
          ? {
              id: req._id.toString(),
              title: req.title,
              status: req.status,
              currentStage: req.currentStage ?? null,
              currentVersionNumber: req.currentVersionNumber,
              guardVersion: req.guardVersion,
              categoryName: cat?.name ?? null,
              categoryCode: cat?.code ?? null,
              authorName: author?.fullName ?? null,
              authorEmail: author?.email ?? null,
              requisites: req.requisites,
            }
          : null,
      };
    });

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async approve(user: AuthUser, approvalId: string, dto: ApprovalActionDto) {
    return this.decide(user, approvalId, {
      action: 'approved',
      comment: dto.comment?.trim() ?? null,
      reason: null,
      guardVersion: dto.guardVersion,
    });
  }

  async reject(user: AuthUser, approvalId: string, dto: ApprovalActionDto) {
    return this.decide(user, approvalId, {
      action: 'rejected',
      comment: dto.comment?.trim() ?? null,
      reason: null,
      guardVersion: dto.guardVersion,
    });
  }

  async returnForRevision(user: AuthUser, approvalId: string, dto: ReturnApprovalDto) {
    return this.decide(user, approvalId, {
      action: 'returned',
      comment: dto.comment?.trim() ?? null,
      reason: dto.reason.trim(),
      guardVersion: dto.guardVersion,
    });
  }

  private async decide(
    user: AuthUser,
    approvalId: string,
    opts: {
      action: 'approved' | 'rejected' | 'returned';
      comment: string | null;
      reason: string | null;
      guardVersion?: number;
    },
  ) {
    const approvalObjectId = parseObjectIdOrNotFound(approvalId, 'Этап согласования не найден');
    const session = await this.connection.startSession();
    let postCommit: DecisionPostCommit | null = null;
    let responsePayload: Record<string, unknown> = {};

    try {
      await session.withTransaction(async () => {
        const approval = await this.approvalModel
          .findById(approvalObjectId)
          .session(session);

        // Private object protection: never leak another reviewer's approval
        if (!approval || approval.reviewerId.toString() !== user.id) {
          throw new NotFoundException({
            code: 'NOT_FOUND',
            message: 'Этап согласования не найден',
            fields: {},
          });
        }

        const request = await this.requestModel
          .findById(approval.requestId)
          .session(session);

        if (!request) {
          throw new NotFoundException({
            code: 'NOT_FOUND',
            message: 'Заявка не найдена',
            fields: {},
          });
        }

        // Strict optimistic locking + state verification
        const expectedGuardVersion = opts.guardVersion ?? request.guardVersion;
        if (request.guardVersion !== expectedGuardVersion) {
          throw new ConflictException({
            code: 'CONFLICT_GUARD_VERSION',
            message:
              'Конфликт версий: заявка уже была изменена другим действием. Обновите данные.',
            fields: {},
          });
        }

        if (
          approval.status !== ApprovalStatus.Pending ||
          request.status !== RequestStatus.InReview ||
          request.currentVersionNumber !== approval.versionNumber ||
          request.currentStage !== approval.stageNumber
        ) {
          throw new ConflictException({
            code: 'CONFLICT_APPROVAL_STATE',
            message:
              'Этап согласования уже обработан или не соответствует активной версии/этапу заявки.',
            fields: {},
          });
        }

        const now = new Date();
        const approvalTargetStatus =
          opts.action === 'approved'
            ? ApprovalStatus.Approved
            : opts.action === 'rejected'
              ? ApprovalStatus.Rejected
              : ApprovalStatus.Returned;

        const updatedApproval = await this.approvalModel.findOneAndUpdate(
          {
            _id: approval._id,
            reviewerId: new Types.ObjectId(user.id),
            status: ApprovalStatus.Pending,
            versionNumber: request.currentVersionNumber,
            stageNumber: request.currentStage,
          },
          {
            $set: {
              status: approvalTargetStatus,
              comment: opts.comment,
              reason: opts.reason,
              decidedAt: now,
            },
          },
          { new: true, session },
        );

        if (!updatedApproval) {
          throw new ConflictException({
            code: 'CONFLICT_APPROVAL_STATE',
            message: 'Конфликт при сохранении решения по этапу согласования',
            fields: {},
          });
        }

        let nextStatus: RequestStatus;
        let nextStage: number | null = null;
        let nextReviewerId: Types.ObjectId | null = null;
        let nextApprovalId: string | null = null;
        const extraRequestSet: Record<string, unknown> = {};

        if (opts.action === 'approved') {
          if (approval.stageNumber === 1) {
            nextStatus = RequestStatus.InReview;
            nextStage = 2;
            nextReviewerId = request.stage2ReviewerId ?? approval.reviewerId;
          } else {
            nextStatus = RequestStatus.Approved;
            nextStage = null;
            nextReviewerId = null;
          }
        } else if (opts.action === 'rejected') {
          nextStatus = RequestStatus.Rejected;
          nextStage = null;
          nextReviewerId = null;
        } else {
          nextStatus = RequestStatus.Returned;
          nextStage = null;
          nextReviewerId = null;
          extraRequestSet.lastReturnReason = opts.reason;
        }

        const updatedRequest = await this.requestModel.findOneAndUpdate(
          {
            _id: request._id,
            guardVersion: expectedGuardVersion,
            status: RequestStatus.InReview,
            currentVersionNumber: approval.versionNumber,
            currentStage: approval.stageNumber,
          },
          {
            $set: {
              status: nextStatus,
              currentStage: nextStage,
              currentReviewerId: nextReviewerId,
              ...extraRequestSet,
            },
            $inc: { guardVersion: 1 },
          },
          { new: true, session },
        );

        if (!updatedRequest) {
          throw new ConflictException({
            code: 'CONFLICT_GUARD_VERSION',
            message: 'Конфликт версий при обновлении статуса заявки. Обновите данные.',
            fields: {},
          });
        }

        if (opts.action === 'approved' && approval.stageNumber === 1 && nextReviewerId) {
          const [stage2Approval] = await this.approvalModel.create(
            [
              {
                requestId: updatedRequest._id,
                versionNumber: approval.versionNumber,
                stageNumber: 2,
                reviewerId: nextReviewerId,
                status: ApprovalStatus.Pending,
                comment: null,
                reason: null,
                decidedAt: null,
              },
            ],
            { session },
          );
          nextApprovalId = stage2Approval._id.toString();
        }

        postCommit = {
          requestId: updatedRequest._id.toString(),
          requestTitle: updatedRequest.title,
          authorId: updatedRequest.authorId.toString(),
          reviewerId: user.id,
          nextReviewerId: nextReviewerId ? nextReviewerId.toString() : null,
          nextApprovalId,
          nextStatus,
          nextStage,
          versionNumber: updatedRequest.currentVersionNumber,
          guardVersion: updatedRequest.guardVersion,
          action: opts.action,
        };

        responsePayload = {
          approval: {
            id: updatedApproval._id.toString(),
            requestId: updatedApproval.requestId.toString(),
            versionNumber: updatedApproval.versionNumber,
            stageNumber: updatedApproval.stageNumber,
            status: updatedApproval.status,
            comment: updatedApproval.comment,
            reason: updatedApproval.reason,
            decidedAt: updatedApproval.decidedAt?.toISOString() ?? null,
          },
          request: {
            id: updatedRequest._id.toString(),
            status: updatedRequest.status,
            currentStage: updatedRequest.currentStage,
            currentVersionNumber: updatedRequest.currentVersionNumber,
            guardVersion: updatedRequest.guardVersion,
            lastReturnReason: updatedRequest.lastReturnReason,
          },
        };
      });
    } finally {
      await session.endSession();
    }

    // Emit Socket.IO events strictly AFTER DB transaction commits
    if (postCommit) {
      const committed = postCommit as DecisionPostCommit;
      const nowIso = new Date().toISOString();

      await this.eventsGateway.emitRequestChanged(
        [committed.authorId, committed.reviewerId, committed.nextReviewerId],
        {
          requestId: committed.requestId,
          status: committed.nextStatus,
          currentStage: committed.nextStage,
          currentVersionNumber: committed.versionNumber,
          guardVersion: committed.guardVersion,
          action: committed.action,
          timestamp: nowIso,
        },
      );

      if (committed.nextReviewerId && committed.nextApprovalId && committed.nextStage === 2) {
        this.eventsGateway.emitApprovalPending(committed.nextReviewerId, {
          approvalId: committed.nextApprovalId,
          requestId: committed.requestId,
          requestTitle: committed.requestTitle,
          stageNumber: 2,
          versionNumber: committed.versionNumber,
          timestamp: nowIso,
        });
      }
    }

    return responsePayload;
  }
}
