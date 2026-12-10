import { Field, Float, ID, Int, ObjectType, registerEnumType } from '@nestjs/graphql';
import { ApprovalStatus } from '../../common/enums/approval-status.enum';
import { RequestStatus } from '../../common/enums/request-status.enum';

registerEnumType(RequestStatus, {
  name: 'RequestStatus',
});

registerEnumType(ApprovalStatus, {
  name: 'ApprovalStatus',
});

@ObjectType()
export class RequisitesGql {
  @Field()
  organization: string;

  @Field()
  inn: string;

  @Field(() => Float)
  amount: number;

  @Field()
  currency: string;

  @Field()
  accountNumber: string;

  @Field()
  comment: string;
}

@ObjectType()
export class RequestVersionGql {
  @Field(() => ID)
  id: string;

  @Field(() => Int)
  versionNumber: number;

  @Field()
  content: string;

  @Field(() => RequisitesGql)
  requisitesSnapshot: RequisitesGql;

  @Field()
  isImmutable: boolean;

  @Field()
  createdBy: string;

  @Field()
  createdAt: string;
}

@ObjectType()
export class ApprovalDecisionGql {
  @Field(() => ID)
  id: string;

  @Field(() => ID)
  requestId: string;

  @Field(() => Int)
  versionNumber: number;

  @Field(() => Int)
  stageNumber: number;

  @Field(() => ID)
  reviewerId: string;

  @Field(() => String, { nullable: true })
  reviewerName: string | null;

  @Field(() => String, { nullable: true })
  reviewerEmail: string | null;

  @Field(() => ApprovalStatus)
  status: ApprovalStatus;

  @Field(() => String, { nullable: true })
  comment: string | null;

  @Field(() => String, { nullable: true })
  reason: string | null;

  @Field(() => String, { nullable: true })
  decidedAt: string | null;

  @Field()
  createdAt: string;
}

@ObjectType()
export class RequestItemGql {
  @Field(() => ID)
  id: string;

  @Field()
  title: string;

  @Field(() => RequestStatus)
  status: RequestStatus;

  @Field(() => ID)
  categoryId: string;

  @Field(() => String, { nullable: true })
  categoryName: string | null;

  @Field(() => String, { nullable: true })
  categoryCode: string | null;

  @Field(() => ID)
  authorId: string;

  @Field(() => String, { nullable: true })
  authorName: string | null;

  @Field(() => RequisitesGql)
  requisites: RequisitesGql;

  @Field(() => Int)
  currentVersionNumber: number;

  @Field(() => Int, { nullable: true })
  currentStage: number | null;

  @Field(() => String, { nullable: true })
  lastReturnReason: string | null;

  @Field(() => Int)
  guardVersion: number;

  @Field()
  createdAt: string;

  @Field()
  updatedAt: string;
}

@ObjectType()
export class RequestDetailGql extends RequestItemGql {
  @Field(() => [RequestVersionGql])
  versions: RequestVersionGql[];

  @Field(() => [ApprovalDecisionGql])
  approvals: ApprovalDecisionGql[];
}

@ObjectType()
export class PaginatedRequestsGql {
  @Field(() => [RequestItemGql])
  items: RequestItemGql[];

  @Field(() => Int)
  total: number;

  @Field(() => Int)
  page: number;

  @Field(() => Int)
  limit: number;

  @Field(() => Int)
  totalPages: number;
}
