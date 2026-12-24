import {
  AllowanceFrequency,
  ChoreDto,
  ChoreStatus,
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

export interface DemoState {
  circle: CircleDto & { myRole: CircleRole; myMemberId: string };
  pools: PoolDto[];
  transactions: TransactionDto[];
  chores: ChoreDto[];
  goals: GoalDto[];
  ious: IOUDto[];
  netBalances: NetDebtSummary[];
  allowances: Array<{
    id: string;
    amount: number;
    frequency: AllowanceFrequency;
    childMember: { id: string; displayName: string };
  }>;
  dashboard: FiveSecondDashboard;
}

export function createDemoState(role: CircleRole): DemoState {
  const isChild = role === CircleRole.CHILD;
  const myMemberId = isChild ? 'm-bi' : 'm-minh';
  const nowIso = new Date().toISOString();

  const members = [
    { id: 'm-minh', circleId: 'c-demo', userId: 'u-minh', role: CircleRole.OWNER, displayName: 'Bố Minh', joinedAt: nowIso },
    { id: 'm-lan', circleId: 'c-demo', userId: 'u-lan', role: CircleRole.PARENT, displayName: 'Mẹ Lan', joinedAt: nowIso },
    { id: 'm-bi', circleId: 'c-demo', userId: 'u-bi', role: CircleRole.CHILD, displayName: 'Bé Bi', joinedAt: nowIso },
  ];

  const allPools: PoolDto[] = [
    { id: 'p-living', circleId: 'c-demo', name: 'Quỹ sinh hoạt chung', type: PoolType.LIVING, balance: 11250000, monthlyLimit: 15000000, ownerMemberId: null, spentThisMonth: 3750000, budgetUsagePercent: 25 },
    { id: 'p-edu', circleId: 'c-demo', name: 'Quỹ học tập & Con cái', type: PoolType.EDUCATION, balance: 3200000, monthlyLimit: 4000000, ownerMemberId: null, spentThisMonth: 800000, budgetUsagePercent: 20 },
    { id: 'p-bi', circleId: 'c-demo', name: 'Két sắt của Bé Bi', type: PoolType.ALLOWANCE, balance: 250000, monthlyLimit: null, ownerMemberId: 'm-bi', spentThisMonth: 35000, budgetUsagePercent: null },
  ];

  const allTx: TransactionDto[] = [
    { id: 'tx-1', circleId: 'c-demo', poolId: 'p-living', paidByMemberId: 'm-lan', recordedByMemberId: 'm-lan', type: TransactionType.EXPENSE, amount: 650000, category: 'food', note: 'Đi siêu thị cuối tuần', proofUrl: null, occurredAt: nowIso },
    { id: 'tx-2', circleId: 'c-demo', poolId: 'p-living', paidByMemberId: 'm-minh', recordedByMemberId: 'm-minh', type: TransactionType.EXPENSE, amount: 1200000, category: 'bills', note: 'Tiền điện nước tháng 12', proofUrl: null, occurredAt: nowIso },
    { id: 'tx-3', circleId: 'c-demo', poolId: 'p-bi', paidByMemberId: 'm-bi', recordedByMemberId: 'm-bi', type: TransactionType.EXPENSE, amount: 35000, category: 'education', note: 'Mua truyện tranh Doraemon', proofUrl: null, occurredAt: nowIso },
  ];

  return {
    circle: { id: 'c-demo', name: 'Gia đình Minh & Lan', inviteCode: 'FPC-DEMO01', currency: 'VND', createdAt: nowIso, myRole: role, myMemberId, members },
    pools: isChild ? allPools.filter((p) => p.ownerMemberId === 'm-bi') : allPools,
    transactions: isChild ? allTx.filter((t) => t.paidByMemberId === 'm-bi') : allTx,
    chores: [
      { id: 'ch-1', circleId: 'c-demo', title: 'Dọn phòng và gấp quần áo', description: 'Gọn gàng trước 20h tối', rewardAmount: 30000, assignedToMemberId: 'm-bi', createdByMemberId: 'm-lan', reviewedByMemberId: null, status: ChoreStatus.OPEN, proofNote: null, proofImageUrl: null, createdAt: nowIso, reviewedAt: null },
      { id: 'ch-2', circleId: 'c-demo', title: 'Rửa bát sau bữa tối', description: null, rewardAmount: 25000, assignedToMemberId: 'm-bi', createdByMemberId: 'm-minh', reviewedByMemberId: null, status: ChoreStatus.SUBMITTED, proofNote: 'Con đã rửa sạch và úp gọn rồi ạ!', proofImageUrl: null, createdAt: nowIso, reviewedAt: null },
    ],
    goals: [
      { id: 'g-1', circleId: 'c-demo', memberId: 'm-bi', title: 'Mua xe đạp thể thao', targetAmount: 2000000, currentAmount: 550000, bonusRatePercent: 10, completed: false, createdAt: nowIso },
    ],
    ious: isChild ? [] : [
      {
        id: 'iou-1',
        circleId: 'c-demo',
        title: 'Ăn tối gia đình cuối tuần',
        totalAmount: 900000,
        paidByMemberId: 'm-minh',
        createdAt: nowIso,
        splits: [
          { id: 'sp-1', iouId: 'iou-1', memberId: 'm-minh', shareAmount: 450000, ratioPercent: 50, settled: true, settledAt: nowIso },
          { id: 'sp-2', iouId: 'iou-1', memberId: 'm-lan', shareAmount: 450000, ratioPercent: 50, settled: false, settledAt: null },
        ],
      },
    ],
    netBalances: isChild ? [] : [{ fromMemberId: 'm-lan', fromMemberName: 'Mẹ Lan', toMemberId: 'm-minh', toMemberName: 'Bố Minh', amount: 450000 }],
    allowances: [{ id: 'al-1', amount: 100000, frequency: AllowanceFrequency.WEEKLY, childMember: { id: 'm-bi', displayName: 'Bé Bi' } }],
    dashboard: {
      month: '2026-12',
      totalSpentThisMonth: isChild ? 35000 : 1885000,
      totalBudgetThisMonth: isChild ? 0 : 19000000,
      previousMonthSpent: isChild ? 50000 : 2100000,
      monthOverMonthDeltaPercent: isChild ? -30 : -10.2,
      topCategories: isChild
        ? [{ category: 'education', label: 'Học tập & Học phí', amount: 35000, percent: 100 }]
        : [
            { category: 'bills', label: 'Hóa đơn & Nhà cửa', amount: 1200000, percent: 63.7 },
            { category: 'food', label: 'Ăn uống & Chợ', amount: 650000, percent: 34.5 },
            { category: 'education', label: 'Học tập & Học phí', amount: 35000, percent: 1.8 },
          ],
      spendingByMember: isChild
        ? [{ memberId: 'm-bi', displayName: 'Bé Bi', role: CircleRole.CHILD, amount: 35000, percent: 100 }]
        : [
            { memberId: 'm-minh', displayName: 'Bố Minh', role: CircleRole.OWNER, amount: 1200000, percent: 63.7 },
            { memberId: 'm-lan', displayName: 'Mẹ Lan', role: CircleRole.PARENT, amount: 650000, percent: 34.5 },
            { memberId: 'm-bi', displayName: 'Bé Bi', role: CircleRole.CHILD, amount: 35000, percent: 1.8 },
          ],
      vaultMode: isChild,
    },
  };
}
