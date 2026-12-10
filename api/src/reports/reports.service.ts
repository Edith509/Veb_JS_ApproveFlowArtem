import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Response } from 'express';
import { Model } from 'mongoose';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { formatCsvRow } from '../common/utils/csv.util';
import { Approval, ApprovalDocument } from '../requests/schemas/approval.schema';
import { RequestDocument, RequestEntity } from '../requests/schemas/request.schema';

const MAX_ANONYMIZED_FACTS = 5000;
const REPORT_SERVICE_TIMEOUT_MS = 3000;

@Injectable()
export class ReportsService {
  constructor(
    @InjectModel(RequestEntity.name) private readonly requestModel: Model<RequestDocument>,
    @InjectModel(Approval.name) private readonly approvalModel: Model<ApprovalDocument>,
    private readonly configService: ConfigService,
  ) {}

  async streamCsvExport(res: Response): Promise<void> {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="approveflow-requests.csv"');

    const cursor = this.requestModel
      .find({})
      .sort({ createdAt: -1 })
      .populate('categoryId', 'name code')
      .populate('authorId', 'fullName email')
      .lean()
      .cursor();

    let headerWritten = false;
    const csvHeader = formatCsvRow([
      'request_id',
      'title',
      'status',
      'category_code',
      'category_name',
      'author_name',
      'organization',
      'inn',
      'amount',
      'currency',
      'current_version',
      'current_stage',
      'guard_version',
      'created_at',
      'updated_at',
    ]);

    const toCsvTransform = new Transform({
      objectMode: true,
      transform(doc: any, _encoding, callback) {
        try {
          if (!headerWritten) {
            // UTF-8 BOM for clean Excel opening
            this.push('\uFEFF' + csvHeader);
            headerWritten = true;
          }

          const category =
            doc.categoryId && typeof doc.categoryId === 'object' ? doc.categoryId : null;
          const author =
            doc.authorId && typeof doc.authorId === 'object' ? doc.authorId : null;

          const line = formatCsvRow([
            doc._id?.toString() ?? '',
            doc.title ?? '',
            doc.status ?? '',
            category?.code ?? '',
            category?.name ?? '',
            author?.fullName ?? '',
            doc.requisites?.organization ?? '',
            doc.requisites?.inn ?? '',
            doc.requisites?.amount ?? 0,
            doc.requisites?.currency ?? '',
            doc.currentVersionNumber ?? 1,
            doc.currentStage ?? '',
            doc.guardVersion ?? 1,
            doc.createdAt ? new Date(doc.createdAt).toISOString() : '',
            doc.updatedAt ? new Date(doc.updatedAt).toISOString() : '',
          ]);

          callback(null, line);
        } catch (err) {
          callback(err as Error);
        }
      },
      flush(callback) {
        if (!headerWritten) {
          this.push('\uFEFF' + csvHeader);
          headerWritten = true;
        }
        callback();
      },
    });

    await pipeline(cursor, toCsvTransform, res);
  }

  async getApprovalsSummary() {
    // Aggregate strictly anonymized facts (no PII): { group, value } capped at 5000 items
    const facts = await this.approvalModel
      .aggregate<{ group: string; value: number }>([
        { $sort: { createdAt: -1 } },
        { $limit: MAX_ANONYMIZED_FACTS },
        {
          $lookup: {
            from: 'requests',
            localField: 'requestId',
            foreignField: '_id',
            as: 'req',
          },
        },
        { $unwind: { path: '$req', preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: 'categories',
            localField: 'req.categoryId',
            foreignField: '_id',
            as: 'cat',
          },
        },
        { $unwind: { path: '$cat', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 0,
            group: {
              $concat: [
                { $ifNull: ['$cat.code', 'UNCATEGORIZED'] },
                ' / Stage ',
                { $toString: '$stageNumber' },
                ' / ',
                '$status',
              ],
            },
            value: {
              $ifNull: ['$req.requisites.amount', 0],
            },
          },
        },
      ])
      .exec();

    const reportServiceUrl =
      this.configService.get<string>('REPORT_SERVICE_URL') || 'http://localhost:3002';
    const internalApiKey =
      this.configService.get<string>('INTERNAL_API_KEY') ||
      'approveflow-internal-secret-key';

    let response: globalThis.Response;
    try {
      response = await fetch(`${reportServiceUrl.replace(/\/$/, '')}/summary`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-key': internalApiKey,
        },
        body: JSON.stringify({ facts }),
        signal: AbortSignal.timeout(REPORT_SERVICE_TIMEOUT_MS),
      });
    } catch {
      throw new ServiceUnavailableException({
        code: 'REPORT_SERVICE_UNAVAILABLE',
        message:
          'Сервис аналитики (report-service) временно недоступен или не ответил за 3000ms',
        fields: {},
      });
    }

    if (!response.ok) {
      throw new ServiceUnavailableException({
        code: 'REPORT_SERVICE_ERROR',
        message: `Сервис аналитики вернул ошибку (HTTP ${response.status})`,
        fields: {},
      });
    }

    const summary = await response.json();
    return {
      sourceFactsCount: facts.length,
      maxFactsLimit: MAX_ANONYMIZED_FACTS,
      ...summary,
    };
  }
}
