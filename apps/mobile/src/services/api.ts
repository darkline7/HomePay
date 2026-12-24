import {
  AllowanceFrequency,
  AuthUser,
  ChoreDto,
  CircleDto,
  CircleRole,
  FiveSecondDashboard,
  GoalDto,
  IOUDto,
  NetDebtSummary,
  PoolDto,
  PoolType,
  TransactionDto,
  TransactionType,
} from '@homepay/shared';

const BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000/api';

let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
  };

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: { ...headers, ...(options.headers as Record<string, string>) },
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.message || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const apiClient = {
  register(payload: {
    email: string;
    password: string;
    fullName: string;
    age?: number;
    parentalConsent?: boolean;
  }) {
    return request<{ accessToken: string; user: AuthUser }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { email: string; password: string }) {
    return request<{ accessToken: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteAccount() {
    return request<{ deleted: boolean }>('/auth/me', { method: 'DELETE' });
  },

  listCircles() {
    return request<Array<CircleDto & { myRole: CircleRole; myMemberId: string }>>('/circles');
  },

  createCircle(name: string, displayName?: string) {
    return request<CircleDto>('/circles', {
      method: 'POST',
      body: JSON.stringify({ name, displayName }),
    });
  },

  joinCircle(inviteCode: string, displayName?: string) {
    return request<{ circle: CircleDto }>('/circles/join', {
      method: 'POST',
      body: JSON.stringify({ inviteCode, displayName }),
    });
  },

  getDashboard(circleId: string) {
    return request<FiveSecondDashboard>(`/circles/${circleId}/stats/dashboard`);
  },

  listPools(circleId: string) {
    return request<PoolDto[]>(`/circles/${circleId}/pools`);
  },

  createPool(
    circleId: string,
    payload: { name: string; type: PoolType; initialBalance?: number; monthlyLimit?: number },
  ) {
    return request<PoolDto>(`/circles/${circleId}/pools`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listTransactions(circleId: string) {
    return request<TransactionDto[]>(`/circles/${circleId}/transactions`);
  },

  createTransaction(
    circleId: string,
    payload: {
      poolId: string;
      amount: number;
      type?: TransactionType;
      category?: string;
      paidByMemberId?: string;
      note?: string;
    },
  ) {
    return request<TransactionDto>(`/circles/${circleId}/transactions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listChores(circleId: string) {
    return request<ChoreDto[]>(`/circles/${circleId}/chores`);
  },

  createChore(
    circleId: string,
    payload: { title: string; rewardAmount: number; assignedToMemberId: string; description?: string },
  ) {
    return request<ChoreDto>(`/circles/${circleId}/chores`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  submitChore(circleId: string, choreId: string, proofNote?: string) {
    return request<ChoreDto>(`/circles/${circleId}/chores/${choreId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ proofNote }),
    });
  },

  reviewChore(circleId: string, choreId: string, approved: boolean) {
    return request<ChoreDto>(`/circles/${circleId}/chores/${choreId}/review`, {
      method: 'POST',
      body: JSON.stringify({ approved }),
    });
  },

  listAllowances(circleId: string) {
    return request<
      Array<{
        id: string;
        amount: number;
        frequency: AllowanceFrequency;
        childMember: { id: string; displayName: string };
      }>
    >(`/circles/${circleId}/allowances`);
  },

  payAllowance(circleId: string, allowanceId: string) {
    return request<{ paid: boolean }>(`/circles/${circleId}/allowances/${allowanceId}/pay`, {
      method: 'POST',
    });
  },

  listIous(circleId: string) {
    return request<{ ious: IOUDto[]; netBalances: NetDebtSummary[] }>(`/circles/${circleId}/ious`);
  },

  createIou(
    circleId: string,
    payload: { title: string; totalAmount: number; participants: Array<{ memberId: string }> },
  ) {
    return request<IOUDto>(`/circles/${circleId}/ious`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  settleIouSplit(circleId: string, splitId: string) {
    return request(`/circles/${circleId}/ious/splits/${splitId}/settle`, { method: 'POST' });
  },

  listGoals(circleId: string) {
    return request<GoalDto[]>(`/circles/${circleId}/goals`);
  },

  createGoal(circleId: string, payload: { title: string; targetAmount: number; bonusRatePercent?: number }) {
    return request<GoalDto>(`/circles/${circleId}/goals`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  depositGoal(circleId: string, goalId: string, amount: number, poolId?: string) {
    return request<GoalDto>(`/circles/${circleId}/goals/${goalId}/deposit`, {
      method: 'POST',
      body: JSON.stringify({ amount, poolId }),
    });
  },
};
