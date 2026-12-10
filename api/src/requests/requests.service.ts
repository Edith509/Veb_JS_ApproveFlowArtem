import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { ClientSession, Connection, FilterQuery, Model, Types } from 'mongoose';
import { Category, CategoryDocument } from '../categories/schemas/category.schema';
import { ApprovalStatus } from '../common/enums/approval-status.enum';
import { RequestStatus } from '../common/enums/request-status.enum';
import { Role } from '../common/enums/role.enum';
import { AuthUser } from '../common/interfaces/auth-user.interface';
import { parseObjectIdOrNotFound } from '../common/utils/object-id.util';
import { EventsGateway } from '../events/events.gateway';
import { User, UserDocument } from '../users/schemas/user.schema';
import { CreateRequestDto } from './dto/create-request.dto';
import { CreateVersionDto } from './dto/create-version.dto';
import { ListRequestsDto } from './dto/list-requests.dto';
import { SubmitRequestDto } from './dto/submit-request.dto';
import { UpdateRequestDto } from './dto/update-request.dto';
import { Approval, ApprovalDocument } from './schemas/approval.schema';
import { RequestVersion, RequestVersionDocument } from './schemas/request-version.schema';
import { RequestDocument, RequestEntity } from './schemas/request.schema';

export interface RequestListItemView {
  id: string;
  title: string;
  status: RequestStatus;
  categoryId: string;
  categoryName: string | null;
  categoryCode: string | null;
  authorId: string;
  authorName: string | null;
  authorEmail: string | null;
  requisites: {
    organization: string;
    inn: string;
    amount: number;
    currency: string;
    accountNumber: string;
    comment: string;
  };
  currentVersionNumber: number;
  currentStage: number | null;
  currentReviewerId: string | null;
  lastReturnReason: string | null;
  guardVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface RequestVersionView {
  id: string;
  versionNumber: number;
  content: string;
  requisitesSnapshot: {
    organization: string;
    inn: string;
    amount: number;
    currency: string;
    accountNumber: string;
    comment: string;
  };
  isImmutable: boolean;
  createdBy: string;
  createdAt: string;
}

export interface ApprovalDecisionView {
  id: string;
  requestId: string;
  versionNumber: number;
  stageNumber: number;
  reviewerId: string;
  reviewerName: string | null;
  reviewerEmail: string | null;
  status: ApprovalStatus;
  comment: string | null;
  reason: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface RequestDetailView extends RequestListItemView {
  versions: RequestVersionView[];
  approvals: ApprovalDecisionView[];
}

export interface PaginatedRequestsView {
  items: RequestListItemView[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

@Injectable()
export class RequestsService {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(RequestEntity.name) private readonly requestModel: Model<RequestDocument>,
    @InjectModel(RequestVersion.name)
    private readonly versionModel: Model<RequestVersionDocument>,
    @InjectModel(Approval.name) private readonly approvalModel: Model<ApprovalDocument>,
    @InjectModel(Category.name) private readonly categoryModel: Model<CategoryDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly eventsGateway: EventsGateway,
  ) {}

  private normalizeRequisites(req: {
    organization: string;
    inn: string;
    amount: number;
    currency: string;
    accountNumber?: string;
    comment?: string;
  }) {
    return {
      organization: req.organization.trim(),
      inn: req.inn.trim(),
      amount: Number(req.amount),
      currency: req.currency.trim().toUpperCase(),
      accountNumber: req.accountNumber?.trim() ?? '',
      comment: req.comment?.trim() ?? '',
    };
  }

  private mapRequestItem(doc: any): RequestListItemView {
    const category =
      doc.categoryId && typeof doc.categoryId === 'object' && '_id' in doc.categoryId
        ? doc.categoryId
        : null;
    const author =
      doc.authorId && typeof doc.authorId === 'object' && '_id' in doc.authorId
        ? doc.authorId
        : null;

    return {
      id: doc._id.toString(),
      title: doc.title,
      status: doc.status,
      categoryId: category ? category._id.toString() : doc.categoryId?.toString(),
      categoryName: category?.name ?? null,
      categoryCode: category?.code ?? null,
      authorId: author ? author._id.toString() : doc.authorId?.toString(),
      authorName: author?.fullName ?? null,
      authorEmail: author?.email ?? null,
      requisites: {
        organization: doc.requisites?.organization ?? '',
        inn: doc.requisites?.inn ?? '',
        amount: Number(doc.requisites?.amount ?? 0),
        currency: doc.requisites?.currency ?? 'RUB',
        accountNumber: doc.requisites?.accountNumber ?? '',
        comment: doc.requisites?.comment ?? '',
      },
      currentVersionNumber: doc.currentVersionNumber,
      currentStage: doc.currentStage ?? null,
      currentReviewerId: doc.currentReviewerId ? doc.currentReviewerId.toString() : null,
      lastReturnReason: doc.lastReturnReason ?? null,
      guardVersion: doc.guardVersion,
      createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
    };
  }

  private async ensureActiveCategory(categoryId: string, session?: ClientSession) {
    const catObjectId = parseObjectIdOrNotFound(categoryId, 'Категория не найдена');
    const query = this.categoryModel.findOne({ _id: catObjectId, isActive: true });
    if (session) query.session(session);
    const category = await query.lean();
    if (!category) {
      throw new BadRequestException({
        code: 'INVALID_CATEGORY',
        message: 'Выбранная категория не найдена или неактивна',
        fields: { categoryId: 'Категория не найдена или неактивна' },
      });
    }
    return category;
  }

  private async resolveStageReviewers(
    existingStage1: Types.ObjectId | null,
    existingStage2: Types.ObjectId | null,
    session: ClientSession,
  ): Promise<{ stage1ReviewerId: Types.ObjectId; stage2ReviewerId: Types.ObjectId }> {
    if (existingStage1 && existingStage2) {
      return { stage1ReviewerId: existingStage1, stage2ReviewerId: existingStage2 };
    }

    const reviewers = await this.userModel
      .find({ role: Role.Reviewer })
      .sort({ reviewerStage: 1, createdAt: 1 })
      .session(session)
      .lean();

    if (reviewers.length === 0) {
      throw new ConflictException({
        code: 'NO_REVIEWERS_AVAILABLE',
        message: 'В системе не настроены проверяющие (reviewer). Выполните seed.',
        fields: {},
      });
    }

    const stage1 =
      reviewers.find((r) => r.reviewerStage === 1) ?? reviewers[0];
    const stage2 =
      reviewers.find((r) => r.reviewerStage === 2) ??
      reviewers.find((r) => r._id.toString() !== stage1._id.toString()) ??
      stage1;

    return {
      stage1ReviewerId: existingStage1 ?? stage1._id,
      stage2ReviewerId: existingStage2 ?? stage2._id,
    };
  }

  async create(user: AuthUser, dto: CreateRequestDto): Promise<RequestDetailView> {
    const session = await this.connection.startSession();
    let createdRequestId = '';

    try {
      await session.withTransaction(async () => {
        await this.ensureActiveCategory(dto.categoryId, session);
        const normalizedReq = this.normalizeRequisites(dto.requisites);

        const [createdRequest] = await this.requestModel.create(
          [
            {
              title: dto.title.trim(),
              categoryId: new Types.ObjectId(dto.categoryId),
              authorId: new Types.ObjectId(user.id),
              status: RequestStatus.Draft,
              requisites: normalizedReq,
              currentVersionNumber: 1,
              currentStage: null,
              currentReviewerId: null,
              stage1ReviewerId: null,
              stage2ReviewerId: null,
              lastReturnReason: null,
              guardVersion: 1,
            },
          ],
          { session },
        );

        await this.versionModel.create(
          [
            {
              requestId: createdRequest._id,
              versionNumber: 1,
              content: dto.content.trim(),
              requisitesSnapshot: normalizedReq,
              isImmutable: false,
              createdBy: new Types.ObjectId(user.id),
            },
          ],
          { session },
        );

        createdRequestId = createdRequest._id.toString();
      });
    } finally {
      await session.endSession();
    }

    return this.findDetailById(user, createdRequestId);
  }

  async findList(user: AuthUser, query: ListRequestsDto): Promise<PaginatedRequestsView> {
    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(query.limit || 10)));

    const filter: FilterQuery<RequestDocument> = {};

    if (user.role === Role.Author) {
      filter.authorId = new Types.ObjectId(user.id);
    } else if (user.role === Role.Reviewer) {
      const uid = new Types.ObjectId(user.id);
      const approvalRequestIds = await this.approvalModel.distinct('requestId', {
        reviewerId: uid,
      });
      filter.$or = [
        { currentReviewerId: uid },
        { stage1ReviewerId: uid },
        { stage2ReviewerId: uid },
        { _id: { $in: approvalRequestIds } },
      ];
    }

    if (query.status) {
      filter.status = query.status;
    }
    if (query.categoryId && Types.ObjectId.isValid(query.categoryId)) {
      filter.categoryId = new Types.ObjectId(query.categoryId);
    }
    if (query.search && query.search.trim().length > 0) {
      const escaped = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.title = { $regex: escaped, $options: 'i' };
    }

    const [docs, total] = await Promise.all([
      this.requestModel
        .find(filter)
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('categoryId', 'name code')
        .populate('authorId', 'fullName email')
        .lean(),
      this.requestModel.countDocuments(filter),
    ]);

    return {
      items: docs.map((d) => this.mapRequestItem(d)),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  private async assertCanReadRequest(user: AuthUser, requestDoc: any): Promise<void> {
    if (user.role === Role.Admin) {
      return;
    }

    const authorId =
      requestDoc.authorId && typeof requestDoc.authorId === 'object' && '_id' in requestDoc.authorId
        ? requestDoc.authorId._id.toString()
        : requestDoc.authorId?.toString();

    if (user.role === Role.Author) {
      if (authorId !== user.id) {
        // Never leak existence of another user's private object
        throw new NotFoundException({
          code: 'NOT_FOUND',
          message: 'Заявка не найдена',
          fields: {},
        });
      }
      return;
    }

    if (user.role === Role.Reviewer) {
      const isAssigned =
        requestDoc.currentReviewerId?.toString() === user.id ||
        requestDoc.stage1ReviewerId?.toString() === user.id ||
        requestDoc.stage2ReviewerId?.toString() === user.id;

      if (isAssigned) {
        return;
      }

      const hasApproval = await this.approvalModel.exists({
        requestId: requestDoc._id,
        reviewerId: new Types.ObjectId(user.id),
      });

      if (!hasApproval) {
        throw new NotFoundException({
          code: 'NOT_FOUND',
          message: 'Заявка не найдена',
          fields: {},
        });
      }
      return;
    }

    throw new NotFoundException({
      code: 'NOT_FOUND',
      message: 'Заявка не найдена',
      fields: {},
    });
  }

  async findDetailById(user: AuthUser, id: string): Promise<RequestDetailView> {
    const objectId = parseObjectIdOrNotFound(id, 'Заявка не найдена');

    const requestDoc = await this.requestModel
      .findById(objectId)
      .populate('categoryId', 'name code')
      .populate('authorId', 'fullName email')
      .lean();

    if (!requestDoc) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Заявка не найдена',
        fields: {},
      });
    }

    await this.assertCanReadRequest(user, requestDoc);

    const [versions, approvals] = await Promise.all([
      this.versionModel
        .find({ requestId: objectId })
        .sort({ versionNumber: 1 })
        .lean(),
      this.approvalModel
        .find({ requestId: objectId })
        .sort({ versionNumber: 1, stageNumber: 1, createdAt: 1 })
        .populate('reviewerId', 'fullName email')
        .lean(),
    ]);

    return {
      ...this.mapRequestItem(requestDoc),
      versions: versions.map((v) => ({
        id: v._id.toString(),
        versionNumber: v.versionNumber,
        content: v.content,
        requisitesSnapshot: {
          organization: v.requisitesSnapshot?.organization ?? '',
          inn: v.requisitesSnapshot?.inn ?? '',
          amount: Number(v.requisitesSnapshot?.amount ?? 0),
          currency: v.requisitesSnapshot?.currency ?? 'RUB',
          accountNumber: v.requisitesSnapshot?.accountNumber ?? '',
          comment: v.requisitesSnapshot?.comment ?? '',
        },
        isImmutable: Boolean(v.isImmutable),
        createdBy: v.createdBy.toString(),
        createdAt: v.createdAt ? new Date(v.createdAt).toISOString() : new Date().toISOString(),
      })),
      approvals: approvals.map((a: any) => {
        const rev =
          a.reviewerId && typeof a.reviewerId === 'object' && '_id' in a.reviewerId
            ? a.reviewerId
            : null;
        return {
          id: a._id.toString(),
          requestId: a.requestId.toString(),
          versionNumber: a.versionNumber,
          stageNumber: a.stageNumber,
          reviewerId: rev ? rev._id.toString() : a.reviewerId?.toString(),
          reviewerName: rev?.fullName ?? null,
          reviewerEmail: rev?.email ?? null,
          status: a.status,
          comment: a.comment ?? null,
          reason: a.reason ?? null,
          decidedAt: a.decidedAt ? new Date(a.decidedAt).toISOString() : null,
          createdAt: a.createdAt ? new Date(a.createdAt).toISOString() : new Date().toISOString(),
        };
      }),
    };
  }

  async updateDraft(
    user: AuthUser,
    id: string,
    dto: UpdateRequestDto,
  ): Promise<RequestDetailView> {
    const objectId = parseObjectIdOrNotFound(id, 'Заявка не найдена');
    const session = await this.connection.startSession();

    try {
      await session.withTransaction(async () => {
        const request = await this.requestModel.findById(objectId).session(session);
        if (!request || request.authorId.toString() !== user.id) {
          throw new NotFoundException({
            code: 'NOT_FOUND',
            message: 'Заявка не найдена',
            fields: {},
          });
        }

        if (request.status === RequestStatus.Returned) {
          throw new ConflictException({
            code: 'VERSION_IMMUTABLE',
            message:
              'Прошлая версия после возврата неизменяема. Создайте новую версию через POST /requests/:id/versions',
            fields: {},
          });
        }

        if (request.status !== RequestStatus.Draft) {
          throw new ConflictException({
            code: 'INVALID_STATUS',
            message: 'Редактирование доступно только для черновика (draft)',
            fields: {},
          });
        }

        const expectedGuardVersion = dto.guardVersion ?? request.guardVersion;
        if (request.guardVersion !== expectedGuardVersion) {
          throw new ConflictException({
            code: 'CONFLICT_GUARD_VERSION',
            message:
              'Заявка была изменена в другом окне или процессе. Обновите данные перед сохранением.',
            fields: {},
          });
        }

        if (dto.categoryId) {
          await this.ensureActiveCategory(dto.categoryId, session);
        }

        const nextRequisites = dto.requisites
          ? this.normalizeRequisites(dto.requisites)
          : request.requisites;

        const currentVersion = await this.versionModel
          .findOne({
            requestId: request._id,
            versionNumber: request.currentVersionNumber,
          })
          .session(session);

        if (!currentVersion || currentVersion.isImmutable) {
          throw new ConflictException({
            code: 'VERSION_IMMUTABLE',
            message: 'Текущая версия заявки уже зафиксирована и не может быть изменена',
            fields: {},
          });
        }

        const reqUpdate: Record<string, unknown> = {
          requisites: nextRequisites,
        };
        if (dto.title !== undefined) reqUpdate.title = dto.title.trim();
        if (dto.categoryId !== undefined) reqUpdate.categoryId = new Types.ObjectId(dto.categoryId);

        const updatedRequest = await this.requestModel.findOneAndUpdate(
          {
            _id: request._id,
            authorId: new Types.ObjectId(user.id),
            status: RequestStatus.Draft,
            guardVersion: expectedGuardVersion,
            currentVersionNumber: request.currentVersionNumber,
          },
          {
            $set: reqUpdate,
            $inc: { guardVersion: 1 },
          },
          { new: true, session },
        );

        if (!updatedRequest) {
          throw new ConflictException({
            code: 'CONFLICT_GUARD_VERSION',
            message: 'Конфликт версий при сохранении черновика. Обновите данные.',
            fields: {},
          });
        }

        const versionUpdate: Record<string, unknown> = {
          requisitesSnapshot: nextRequisites,
        };
        if (dto.content !== undefined) {
          versionUpdate.content = dto.content.trim();
        }

        const updatedVersion = await this.versionModel.findOneAndUpdate(
          {
            _id: currentVersion._id,
            isImmutable: false,
          },
          { $set: versionUpdate },
          { new: true, session },
        );

        if (!updatedVersion) {
          throw new ConflictException({
            code: 'VERSION_IMMUTABLE',
            message: 'Версия заявки стала неизменяемой во время сохранения',
            fields: {},
          });
        }
      });
    } finally {
      await session.endSession();
    }

    return this.findDetailById(user, id);
  }

  async createVersion(
    user: AuthUser,
    id: string,
    dto: CreateVersionDto,
  ): Promise<RequestDetailView> {
    const objectId = parseObjectIdOrNotFound(id, 'Заявка не найдена');
    const session = await this.connection.startSession();

    let postCommitEvent: {
      authorId: string;
      requestId: string;
      status: string;
      currentStage: number | null;
      currentVersionNumber: number;
      guardVersion: number;
    } | null = null;

    try {
      await session.withTransaction(async () => {
        const request = await this.requestModel.findById(objectId).session(session);
        if (!request || request.authorId.toString() !== user.id) {
          throw new NotFoundException({
            code: 'NOT_FOUND',
            message: 'Заявка не найдена',
            fields: {},
          });
        }

        if (request.status !== RequestStatus.Returned) {
          throw new ConflictException({
            code: 'INVALID_STATUS',
            message: 'Создать новую версию можно только для возвращенной заявки (returned)',
            fields: {},
          });
        }

        const expectedGuardVersion = dto.guardVersion ?? request.guardVersion;
        if (request.guardVersion !== expectedGuardVersion) {
          throw new ConflictException({
            code: 'CONFLICT_GUARD_VERSION',
            message: 'Заявка была обновлена параллельно. Обновите данные перед созданием версии.',
            fields: {},
          });
        }

        if (dto.categoryId) {
          await this.ensureActiveCategory(dto.categoryId, session);
        }

        const prevVersionNumber = request.currentVersionNumber;
        const nextVersionNumber = prevVersionNumber + 1;
        const nextRequisites = dto.requisites
          ? this.normalizeRequisites(dto.requisites)
          : request.requisites;

        // Guarantee past version stays immutable
        await this.versionModel.updateOne(
          { requestId: request._id, versionNumber: prevVersionNumber },
          { $set: { isImmutable: true } },
          { session },
        );

        await this.versionModel.create(
          [
            {
              requestId: request._id,
              versionNumber: nextVersionNumber,
              content: dto.content.trim(),
              requisitesSnapshot: nextRequisites,
              isImmutable: false,
              createdBy: new Types.ObjectId(user.id),
            },
          ],
          { session },
        );

        const updateFields: Record<string, unknown> = {
          status: RequestStatus.Draft,
          currentVersionNumber: nextVersionNumber,
          currentStage: null,
          currentReviewerId: null,
          requisites: nextRequisites,
        };
        if (dto.title !== undefined) updateFields.title = dto.title.trim();
        if (dto.categoryId !== undefined) {
          updateFields.categoryId = new Types.ObjectId(dto.categoryId);
        }

        const updatedRequest = await this.requestModel.findOneAndUpdate(
          {
            _id: request._id,
            authorId: new Types.ObjectId(user.id),
            status: RequestStatus.Returned,
            currentVersionNumber: prevVersionNumber,
            guardVersion: expectedGuardVersion,
          },
          {
            $set: updateFields,
            $inc: { guardVersion: 1 },
          },
          { new: true, session },
        );

        if (!updatedRequest) {
          throw new ConflictException({
            code: 'CONFLICT_GUARD_VERSION',
            message: 'Конфликт версий при создании новой версии заявки',
            fields: {},
          });
        }

        postCommitEvent = {
          authorId: user.id,
          requestId: updatedRequest._id.toString(),
          status: updatedRequest.status,
          currentStage: updatedRequest.currentStage,
          currentVersionNumber: updatedRequest.currentVersionNumber,
          guardVersion: updatedRequest.guardVersion,
        };
      });
    } finally {
      await session.endSession();
    }

    if (postCommitEvent) {
      const evt = postCommitEvent as {
        authorId: string;
        requestId: string;
        status: string;
        currentStage: number | null;
        currentVersionNumber: number;
        guardVersion: number;
      };
      await this.eventsGateway.emitRequestChanged([evt.authorId], {
        requestId: evt.requestId,
        status: evt.status,
        currentStage: evt.currentStage,
        currentVersionNumber: evt.currentVersionNumber,
        guardVersion: evt.guardVersion,
        action: 'version_created',
        timestamp: new Date().toISOString(),
      });
    }

    return this.findDetailById(user, id);
  }

  async submit(
    user: AuthUser,
    id: string,
    dto: SubmitRequestDto,
  ): Promise<RequestDetailView> {
    const objectId = parseObjectIdOrNotFound(id, 'Заявка не найдена');
    const session = await this.connection.startSession();

    let postCommit: {
      requestId: string;
      requestTitle: string;
      authorId: string;
      stage1ReviewerId: string;
      approvalId: string;
      currentVersionNumber: number;
      guardVersion: number;
    } | null = null;

    try {
      await session.withTransaction(async () => {
        const request = await this.requestModel.findById(objectId).session(session);
        if (!request || request.authorId.toString() !== user.id) {
          throw new NotFoundException({
            code: 'NOT_FOUND',
            message: 'Заявка не найдена',
            fields: {},
          });
        }

        if (request.status === RequestStatus.Returned) {
          throw new ConflictException({
            code: 'NEW_VERSION_REQUIRED',
            message:
              'После возврата необходимо создать новую версию заявки перед повторной отправкой',
            fields: {},
          });
        }

        if (request.status !== RequestStatus.Draft || request.currentStage !== null) {
          throw new ConflictException({
            code: 'INVALID_STATUS',
            message: 'Отправить на согласование можно только черновик (draft)',
            fields: {},
          });
        }

        const expectedGuardVersion = dto.guardVersion ?? request.guardVersion;
        if (request.guardVersion !== expectedGuardVersion) {
          throw new ConflictException({
            code: 'CONFLICT_GUARD_VERSION',
            message:
              'Конфликт версий: заявка уже была изменена. Обновите данные и повторите попытку.',
            fields: {},
          });
        }

        const activeVersionNumber = request.currentVersionNumber;
        const versionDoc = await this.versionModel
          .findOne({
            requestId: request._id,
            versionNumber: activeVersionNumber,
          })
          .session(session);

        if (!versionDoc) {
          throw new ConflictException({
            code: 'VERSION_NOT_FOUND',
            message: 'Не найдена активная версия текста заявки',
            fields: {},
          });
        }

        const { stage1ReviewerId, stage2ReviewerId } = await this.resolveStageReviewers(
          request.stage1ReviewerId,
          request.stage2ReviewerId,
          session,
        );

        // Lock current version as immutable upon submission
        await this.versionModel.updateOne(
          { _id: versionDoc._id },
          { $set: { isImmutable: true } },
          { session },
        );

        // Optimistic locking atomic update: check guardVersion, currentVersionNumber, currentStage
        const updatedRequest = await this.requestModel.findOneAndUpdate(
          {
            _id: request._id,
            authorId: new Types.ObjectId(user.id),
            status: RequestStatus.Draft,
            guardVersion: expectedGuardVersion,
            currentVersionNumber: activeVersionNumber,
            currentStage: null,
          },
          {
            $set: {
              status: RequestStatus.InReview,
              currentStage: 1,
              currentReviewerId: stage1ReviewerId,
              stage1ReviewerId,
              stage2ReviewerId,
            },
            $inc: { guardVersion: 1 },
          },
          { new: true, session },
        );

        if (!updatedRequest) {
          throw new ConflictException({
            code: 'CONFLICT_GUARD_VERSION',
            message: 'Конфликт при отправке заявки на согласование. Обновите страницу.',
            fields: {},
          });
        }

        // Always start from Stage 1 for the current versionNumber; old approvals are never carried over
        const [approval] = await this.approvalModel.create(
          [
            {
              requestId: updatedRequest._id,
              versionNumber: activeVersionNumber,
              stageNumber: 1,
              reviewerId: stage1ReviewerId,
              status: ApprovalStatus.Pending,
              comment: null,
              reason: null,
              decidedAt: null,
            },
          ],
          { session },
        );

        postCommit = {
          requestId: updatedRequest._id.toString(),
          requestTitle: updatedRequest.title,
          authorId: user.id,
          stage1ReviewerId: stage1ReviewerId.toString(),
          approvalId: approval._id.toString(),
          currentVersionNumber: updatedRequest.currentVersionNumber,
          guardVersion: updatedRequest.guardVersion,
        };
      });
    } finally {
      await session.endSession();
    }

    // Emit real-time events strictly AFTER MongoDB transaction commits
    if (postCommit) {
      const committed = postCommit as {
        requestId: string;
        requestTitle: string;
        authorId: string;
        stage1ReviewerId: string;
        approvalId: string;
        currentVersionNumber: number;
        guardVersion: number;
      };
      const nowIso = new Date().toISOString();
      await this.eventsGateway.emitRequestChanged(
        [committed.authorId, committed.stage1ReviewerId],
        {
          requestId: committed.requestId,
          status: RequestStatus.InReview,
          currentStage: 1,
          currentVersionNumber: committed.currentVersionNumber,
          guardVersion: committed.guardVersion,
          action: 'submitted',
          timestamp: nowIso,
        },
      );

      this.eventsGateway.emitApprovalPending(committed.stage1ReviewerId, {
        approvalId: committed.approvalId,
        requestId: committed.requestId,
        requestTitle: committed.requestTitle,
        stageNumber: 1,
        versionNumber: committed.currentVersionNumber,
        timestamp: nowIso,
      });
    }

    return this.findDetailById(user, id);
  }
}
