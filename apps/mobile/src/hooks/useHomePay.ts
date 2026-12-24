import { useState } from 'react';
import { ChoreStatus, CircleRole, PoolType, TransactionType } from '@homepay/shared';
import { apiClient, setAuthToken } from '../services/api';
import { DemoState, createDemoState } from '../services/demoData';

export function useHomePay() {
  const [authenticated, setAuthenticated] = useState(false);
  const [isDemo, setIsDemo] = useState(false);
  const [state, setState] = useState<DemoState | null>(null);

  async function loadCircleData(circleId: string) {
    const circles = await apiClient.listCircles();
    const current = circles.find((c) => c.id === circleId) || circles[0];
    if (!current) return setState(null);

    const isChild = current.myRole === CircleRole.CHILD;
    const [dashboard, pools, transactions, chores, allowances, goals, iouRes] = await Promise.all([
      apiClient.getDashboard(current.id),
      apiClient.listPools(current.id),
      apiClient.listTransactions(current.id),
      apiClient.listChores(current.id),
      apiClient.listAllowances(current.id),
      apiClient.listGoals(current.id),
      isChild ? Promise.resolve({ ious: [], netBalances: [] }) : apiClient.listIous(current.id),
    ]);

    setState({
      circle: current,
      pools,
      transactions,
      chores,
      allowances,
      goals,
      ious: iouRes.ious,
      netBalances: iouRes.netBalances,
      dashboard,
    });
  }

  async function login(email: string, password: string) {
    const res = await apiClient.login({ email, password });
    setAuthToken(res.accessToken);
    setIsDemo(false);
    setAuthenticated(true);
    const circles = await apiClient.listCircles();
    if (circles.length > 0) await loadCircleData(circles[0].id);
  }

  async function register(p: {
    email: string;
    password: string;
    fullName: string;
    age?: number;
    parentalConsent?: boolean;
  }) {
    const res = await apiClient.register(p);
    setAuthToken(res.accessToken);
    setIsDemo(false);
    setAuthenticated(true);
  }

  function enterDemo(role: CircleRole) {
    setIsDemo(true);
    setAuthenticated(true);
    setState(createDemoState(role));
  }

  function logout() {
    setAuthToken(null);
    setAuthenticated(false);
    setState(null);
  }

  async function createPool(p: { name: string; type: PoolType; initialBalance: number; monthlyLimit?: number }) {
    if (!state) return;
    if (!isDemo) {
      await apiClient.createPool(state.circle.id, p);
      return loadCircleData(state.circle.id);
    }
    setState({
      ...state,
      pools: [
        ...state.pools,
        {
          id: `p-${Date.now()}`,
          circleId: state.circle.id,
          name: p.name,
          type: p.type,
          balance: p.initialBalance,
          monthlyLimit: p.monthlyLimit ?? null,
          ownerMemberId: null,
          spentThisMonth: 0,
          budgetUsagePercent: 0,
        },
      ],
    });
  }

  async function recordExpense(payload: {
    poolId: string;
    amount: number;
    category: string;
    paidByMemberId: string;
    note: string;
  }) {
    if (!state) return;
    if (!isDemo) {
      await apiClient.createTransaction(state.circle.id, payload);
      return loadCircleData(state.circle.id);
    }
    setState({
      ...state,
      pools: state.pools.map((p) => (p.id === payload.poolId ? { ...p, balance: p.balance - payload.amount } : p)),
      transactions: [
        {
          id: `tx-${Date.now()}`,
          circleId: state.circle.id,
          poolId: payload.poolId,
          paidByMemberId: payload.paidByMemberId,
          recordedByMemberId: state.circle.myMemberId,
          type: TransactionType.EXPENSE,
          amount: payload.amount,
          category: payload.category,
          note: payload.note,
          proofUrl: null,
          occurredAt: new Date().toISOString(),
        },
        ...state.transactions,
      ],
    });
  }

  return {
    authenticated,
    isDemo,
    state,
    setState,
    loadCircleData,
    login,
    register,
    enterDemo,
    logout,
    createPool,
    recordExpense,
    switchDemoRole: (role: CircleRole) => setState(createDemoState(role)),
    createChore: async (p: { title: string; rewardAmount: number; assignedToMemberId: string }) => {
      if (!state) return;
      if (!isDemo) { await apiClient.createChore(state.circle.id, p); return loadCircleData(state.circle.id); }
      setState({ ...state, chores: [{ id: `ch-${Date.now()}`, circleId: state.circle.id, title: p.title, description: null, rewardAmount: p.rewardAmount, assignedToMemberId: p.assignedToMemberId, createdByMemberId: state.circle.myMemberId, reviewedByMemberId: null, status: ChoreStatus.OPEN, proofNote: null, proofImageUrl: null, createdAt: new Date().toISOString(), reviewedAt: null }, ...state.chores] });
    },
    submitChore: async (id: string, note: string) => {
      if (!state) return;
      if (!isDemo) { await apiClient.submitChore(state.circle.id, id, note); return loadCircleData(state.circle.id); }
      setState({ ...state, chores: state.chores.map((c) => (c.id === id ? { ...c, status: ChoreStatus.SUBMITTED, proofNote: note } : c)) });
    },
    reviewChore: async (id: string, approved: boolean) => {
      if (!state) return;
      if (!isDemo) { await apiClient.reviewChore(state.circle.id, id, approved); return loadCircleData(state.circle.id); }
      setState({ ...state, chores: state.chores.map((c) => (c.id === id ? { ...c, status: approved ? ChoreStatus.APPROVED : ChoreStatus.REJECTED } : c)) });
    },
    payAllowance: async (id: string) => {
      if (!state || isDemo) return;
      await apiClient.payAllowance(state.circle.id, id);
      return loadCircleData(state.circle.id);
    },
    createIou: async (p: { title: string; totalAmount: number; participants: Array<{ memberId: string }> }) => {
      if (!state || isDemo) return;
      await apiClient.createIou(state.circle.id, p);
      return loadCircleData(state.circle.id);
    },
    settleSplit: async (splitId: string) => {
      if (!state) return;
      if (!isDemo) { await apiClient.settleIouSplit(state.circle.id, splitId); return loadCircleData(state.circle.id); }
      setState({ ...state, ious: state.ious.map((i) => ({ ...i, splits: i.splits.map((s) => (s.id === splitId ? { ...s, settled: true } : s)) })), netBalances: [] });
    },
    createGoal: async (p: { title: string; targetAmount: number; bonusRatePercent?: number }) => {
      if (!state) return;
      if (!isDemo) { await apiClient.createGoal(state.circle.id, p); return loadCircleData(state.circle.id); }
      setState({ ...state, goals: [{ id: `g-${Date.now()}`, circleId: state.circle.id, memberId: state.circle.myMemberId, title: p.title, targetAmount: p.targetAmount, currentAmount: 0, bonusRatePercent: p.bonusRatePercent ?? 0, completed: false, createdAt: new Date().toISOString() }, ...state.goals] });
    },
    depositGoal: async (id: string, amt: number) => {
      if (!state) return;
      if (!isDemo) { await apiClient.depositGoal(state.circle.id, id, amt); return loadCircleData(state.circle.id); }
      setState({ ...state, goals: state.goals.map((g) => (g.id === id ? { ...g, currentAmount: g.currentAmount + amt } : g)) });
    },
  };
}
