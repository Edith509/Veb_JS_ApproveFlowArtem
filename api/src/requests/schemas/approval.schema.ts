import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { ApprovalStatus } from '../../common/enums/approval-status.enum';

export type ApprovalDocument = HydratedDocument<Approval>;

@Schema({ collection: 'approvals', timestamps: true })
export class Approval {
  @Prop({ type: Types.ObjectId, ref: 'RequestEntity', required: true, index: true })
  requestId: Types.ObjectId;

  @Prop({ type: Number, required: true, min: 1 })
  versionNumber: number;

  @Prop({ type: Number, required: true, enum: [1, 2] })
  stageNumber: number;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  reviewerId: Types.ObjectId;

  @Prop({
    type: String,
    enum: ApprovalStatus,
    required: true,
    default: ApprovalStatus.Pending,
    index: true,
  })
  status: ApprovalStatus;

  @Prop({ type: String, default: null })
  comment: string | null;

  @Prop({ type: String, default: null })
  reason: string | null;

  @Prop({ type: Date, default: null })
  decidedAt: Date | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const ApprovalSchema = SchemaFactory.createForClass(Approval);
ApprovalSchema.index(
  { requestId: 1, versionNumber: 1, stageNumber: 1 },
  { unique: true },
);
ApprovalSchema.index({ reviewerId: 1, status: 1, createdAt: -1 });
