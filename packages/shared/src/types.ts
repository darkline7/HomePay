export enum CircleRole {
  OWNER = 'OWNER',
  PARENT = 'PARENT',
  MEMBER = 'MEMBER',
  CHILD = 'CHILD',
}

export enum PoolType {
  LIVING = 'LIVING',
  EDUCATION = 'EDUCATION',
  TRAVEL = 'TRAVEL',
  ALLOWANCE = 'ALLOWANCE',
  CUSTOM = 'CUSTOM',
}

export enum TransactionType {
  EXPENSE = 'EXPENSE',
  INCOME = 'INCOME',
  ALLOWANCE_CREDIT = 'ALLOWANCE_CREDIT',
  CHORE_REWARD = 'CHORE_REWARD',
  GOAL_DEPOSIT = 'GOAL_DEPOSIT',
}

export enum AllowanceFrequency {
  WEEKLY = 'WEEKLY',
  MONTHLY = 'MONTHLY',
}

export enum ChoreStatus {
  OPEN = 'OPEN',
  SUBMITTED = 'SUBMITTED',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

export enum NotificationType {
  CHILD_EXPENSE = 'CHILD_EXPENSE',
  BUDGET_WARNING = 'BUDGET_WARNING',
  BUDGET_EXCEEDED = 'BUDGET_EXCEEDED',
  CHORE_SUBMITTED = 'CHORE_SUBMITTED',
  CHORE_APPROVED = 'CHORE_APPROVED',
  CHORE_REJECTED = 'CHORE_REJECTED',
  ALLOWANCE_PAID = 'ALLOWANCE_PAID',
  IOU_CREATED = 'IOU_CREATED',
  IOU_SETTLED = 'IOU_SETTLED',
  GOAL_ACHIEVED = 'GOAL_ACHIEVED',
}

export enum AuditAction {
  CREATE_CIRCLE = 'CREATE_CIRCLE',
  JOIN_CIRCLE = 'JOIN_CIRCLE',
  CHANGE_ROLE = 'CHANGE_ROLE',
  CREATE_POOL = 'CREATE_POOL',
  APPROVE_CHORE = 'APPROVE_CHORE',
  REJECT_CHORE = 'REJECT_CHORE',
  SETTLE_IOU = 'SETTLE_IOU',
  PAY_ALLOWANCE = 'PAY_ALLOWANCE',
  GRANT_GOAL_BONUS = 'GRANT_GOAL_BONUS',
  DELETE_ACCOUNT = 'DELETE_ACCOUNT',
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  age?: number | null;
  parentalConsent: boolean;
}

export interface CircleMemberDto {
  id: string;
  circleId: string;
  userId: string;
  role: CircleRole;
  displayName: string;
  joinedAt: string;
}

export interface CircleDto {
  id: string;
  name: string;
  inviteCode: string;
  currency: string;
  createdAt: string;
  myRole?: CircleRole;
  members?: CircleMemberDto[];
}

export interface PoolDto {
  id: string;
  circleId: string;
  name: string;
  type: PoolType;
  balance: number;
  monthlyLimit: number | null;
  ownerMemberId: string | null;
  spentThisMonth?: number;
  budgetUsagePercent?: number | null;
}

export interface TransactionDto {
  id: string;
  circleId: string;
  poolId: string;
  paidByMemberId: string;
  recordedByMemberId: string;
  type: TransactionType;
  amount: number;
  category: string;
  note: string | null;
  proofUrl: string | null;
  occurredAt: string;
}

export interface AllowanceDto {
  id: string;
  circleId: string;
  sourcePoolId: string;
  targetPoolId: string;
  childMemberId: string;
  amount: number;
  frequency: AllowanceFrequency;
  active: boolean;
  lastPaidAt: string | null;
  nextPayAt: string;
}

export interface ChoreDto {
  id: string;
  circleId: string;
  title: string;
  description: string | null;
  rewardAmount: number;
  assignedToMemberId: string;
  createdByMemberId: string;
  reviewedByMemberId: string | null;
  status: ChoreStatus;
  proofNote: string | null;
  proofImageUrl: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface IOUSplitDto {
  id: string;
  iouId: string;
  memberId: string;
  shareAmount: number;
  ratioPercent: number;
  settled: boolean;
  settledAt: string | null;
}

export interface IOUDto {
  id: string;
  circleId: string;
  title: string;
  totalAmount: number;
  paidByMemberId: string;
  createdAt: string;
  splits: IOUSplitDto[];
}

export interface NetDebtSummary {
  fromMemberId: string;
  fromMemberName: string;
  toMemberId: string;
  toMemberName: string;
  amount: number;
}

export interface GoalDto {
  id: string;
  circleId: string;
  memberId: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  bonusRatePercent: number;
  completed: boolean;
  createdAt: string;
}

export interface FiveSecondDashboard {
  month: string;
  totalSpentThisMonth: number;
  totalBudgetThisMonth: number;
  previousMonthSpent: number;
  monthOverMonthDeltaPercent: number | null;
  topCategories: Array<{
    category: string;
    label: string;
    amount: number;
    percent: number;
  }>;
  spendingByMember: Array<{
    memberId: string;
    displayName: string;
    role: CircleRole;
    amount: number;
    percent: number;
  }>;
  vaultMode: boolean;
}
