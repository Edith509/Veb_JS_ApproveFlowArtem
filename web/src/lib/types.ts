export type Role = 'author' | 'reviewer' | 'admin';

export type RequestStatus = 'draft' | 'in_review' | 'returned' | 'approved' | 'rejected';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'returned';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  reviewerStage?: number | null;
}

export interface Category {
  id: string;
  name: string;
  code: string;
  description: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Requisites {
  organization: string;
  inn: string;
  amount: number;
  currency: string;
  accountNumber: string;
  comment: string;
}

export interface RequestListItem {
  id: string;
  title: string;
  status: RequestStatus;
  categoryId: string;
  categoryName: string | null;
  categoryCode: string | null;
  authorId: string;
  authorName: string | null;
  authorEmail: string | null;
  requisites: Requisites;
  currentVersionNumber: number;
  currentStage: number | null;
  currentReviewerId: string | null;
  lastReturnReason: string | null;
  guardVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface RequestVersion {
  id: string;
  versionNumber: number;
  content: string;
  requisitesSnapshot: Requisites;
  isImmutable: boolean;
  createdBy: string;
  createdAt: string;
}

export interface ApprovalDecision {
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

export interface RequestDetail extends RequestListItem {
  versions: RequestVersion[];
  approvals: ApprovalDecision[];
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ApprovalQueueItem {
  id: string;
  requestId: string;
  versionNumber: number;
  stageNumber: number;
  status: ApprovalStatus;
  comment: string | null;
  reason: string | null;
  decidedAt: string | null;
  createdAt: string;
  request: {
    id: string;
    title: string;
    status: RequestStatus;
    currentStage: number | null;
    currentVersionNumber: number;
    guardVersion: number;
    categoryName: string | null;
    categoryCode: string | null;
    authorName: string | null;
    authorEmail: string | null;
    requisites: Requisites;
  } | null;
}

export interface ReportSummaryResponse {
  sourceFactsCount: number;
  maxFactsLimit: number;
  totalFacts: number;
  totalGroups: number;
  overallSum: number;
  overallAvg: number;
  generatedAt: string;
  groups: Array<{
    group: string;
    count: number;
    sum: number;
    avg: number;
    min: number;
    max: number;
  }>;
}
