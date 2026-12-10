import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { RequestStatus } from '../../common/enums/request-status.enum';

@Schema({ _id: false })
export class Requisites {
  @Prop({ required: true, trim: true })
  organization: string;

  @Prop({ required: true, trim: true })
  inn: string;

  @Prop({ required: true, min: 0 })
  amount: number;

  @Prop({ required: true, uppercase: true, trim: true, default: 'RUB' })
  currency: string;

  @Prop({ type: String, trim: true, default: '' })
  accountNumber: string;

  @Prop({ type: String, trim: true, default: '' })
  comment: string;
}

export const RequisitesSchema = SchemaFactory.createForClass(Requisites);

export type RequestDocument = HydratedDocument<RequestEntity>;

@Schema({ collection: 'requests', timestamps: true })
export class RequestEntity {
  @Prop({ required: true, trim: true })
  title: string;

  @Prop({ type: Types.ObjectId, ref: 'Category', required: true, index: true })
  categoryId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  authorId: Types.ObjectId;

  @Prop({
    type: String,
    enum: RequestStatus,
    default: RequestStatus.Draft,
    index: true,
  })
  status: RequestStatus;

  @Prop({ type: RequisitesSchema, required: true })
  requisites: Requisites;

  @Prop({ type: Number, required: true, default: 1, min: 1 })
  currentVersionNumber: number;

  @Prop({ type: Number, enum: [1, 2], default: null })
  currentStage: number | null;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null, index: true })
  currentReviewerId: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  stage1ReviewerId: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  stage2ReviewerId: Types.ObjectId | null;

  @Prop({ type: String, default: null })
  lastReturnReason: string | null;

  @Prop({ type: Number, required: true, default: 1, min: 1 })
  guardVersion: number;

  createdAt?: Date;
  updatedAt?: Date;
}

export const RequestSchema = SchemaFactory.createForClass(RequestEntity);
RequestSchema.index({ authorId: 1, status: 1, createdAt: -1 });
