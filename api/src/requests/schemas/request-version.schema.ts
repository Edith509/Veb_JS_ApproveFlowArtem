import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { Requisites, RequisitesSchema } from './request.schema';

export type RequestVersionDocument = HydratedDocument<RequestVersion>;

@Schema({ collection: 'request_versions', timestamps: true })
export class RequestVersion {
  @Prop({ type: Types.ObjectId, ref: 'RequestEntity', required: true, index: true })
  requestId: Types.ObjectId;

  @Prop({ type: Number, required: true, min: 1 })
  versionNumber: number;

  @Prop({ type: String, required: true })
  content: string;

  @Prop({ type: RequisitesSchema, required: true })
  requisitesSnapshot: Requisites;

  @Prop({ type: Boolean, required: true, default: false })
  isImmutable: boolean;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  createdBy: Types.ObjectId;

  createdAt?: Date;
  updatedAt?: Date;
}

export const RequestVersionSchema = SchemaFactory.createForClass(RequestVersion);
RequestVersionSchema.index({ requestId: 1, versionNumber: 1 }, { unique: true });
