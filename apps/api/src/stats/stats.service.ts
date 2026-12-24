import { Injectable } from '@nestjs/common';
import {
  CircleRole,
  FiveSecondDashboard,
  TransactionType,
  calculatePercent,
  getCategoryLabel,
} from '@homepay/shared';
import { PrismaService } from '../prisma/prisma.module';
import { RedisService } from '../redis/redis.module';

@Injectable()
export class StatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async getFiveSecondDashboard(
    circleId: string,
    actorMember: { id: string; role: string },
    monthParam?: string,
  ): Promise<FiveSecondDashboard> {
    const now = new Date();
    const targetMonth =
      monthParam || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const cacheKey = `stats:${circleId}:${actorMember.role}:${actorMember.id}:${targetMonth}`;

    const cached = await this.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached) as FiveSecondDashboard;
    }

    const [yearStr, monthStr] = targetMonth.split('-');
    const year = Number(yearStr);
    const monthIdx = Number(monthStr) - 1;
    const monthStart = new Date(year, monthIdx, 1);
    const monthEnd = new Date(year, monthIdx + 1, 1);
    const prevStart = new Date(year, monthIdx - 1, 1);

    const vaultMode = actorMember.role === CircleRole.CHILD;
    const memberFilter = vaultMode ? { paidByMemberId: actorMember.id } : {};

    const [currentExpenses, prevAgg, pools, members] = await Promise.all([
      this.prisma.transaction.findMany({
        where: {
          circleId,
          type: TransactionType.EXPENSE,
          occurredAt: { gte: monthStart, lt: monthEnd },
          ...memberFilter,
        },
        select: { amount: true, category: true, paidByMemberId: true },
      }),
      this.prisma.transaction.aggregate({
        where: {
          circleId,
          type: TransactionType.EXPENSE,
          occurredAt: { gte: prevStart, lt: monthStart },
          ...memberFilter,
        },
        _sum: { amount: true },
      }),
      this.prisma.pool.findMany({
        where: vaultMode ? { circleId, ownerMemberId: actorMember.id } : { circleId },
        select: { monthlyLimit: true },
      }),
      this.prisma.circleMember.findMany({
        where: vaultMode ? { id: actorMember.id } : { circleId },
        select: { id: true, displayName: true, role: true },
      }),
    ]);

    const totalSpentThisMonth = currentExpenses.reduce((acc, tx) => acc + tx.amount, 0);
    const previousMonthSpent = prevAgg._sum.amount ?? 0;
    const totalBudgetThisMonth = pools.reduce((acc, p) => acc + (p.monthlyLimit ?? 0), 0);

    const monthOverMonthDeltaPercent =
      previousMonthSpent > 0
        ? Math.round(((totalSpentThisMonth - previousMonthSpent) / previousMonthSpent) * 1000) / 10
        : null;

    const categoryTotals = new Map<string, number>();
    const memberTotals = new Map<string, number>();

    for (const tx of currentExpenses) {
      categoryTotals.set(tx.category, (categoryTotals.get(tx.category) ?? 0) + tx.amount);
      memberTotals.set(tx.paidByMemberId, (memberTotals.get(tx.paidByMemberId) ?? 0) + tx.amount);
    }

    const topCategories = Array.from(categoryTotals.entries())
      .map(([category, amount]) => ({
        category,
        label: getCategoryLabel(category),
        amount,
        percent: calculatePercent(amount, totalSpentThisMonth),
      }))
      .sort((a, b) => b.amount - a.amount);

    const memberMap = new Map(members.map((m) => [m.id, m]));
    const spendingByMember = Array.from(memberTotals.entries())
      .map(([memberId, amount]) => {
        const mem = memberMap.get(memberId);
        return {
          memberId,
          displayName: mem?.displayName ?? 'Thành viên',
          role: (mem?.role as CircleRole) ?? CircleRole.MEMBER,
          amount,
          percent: calculatePercent(amount, totalSpentThisMonth),
        };
      })
      .sort((a, b) => b.amount - a.amount);

    const dashboard: FiveSecondDashboard = {
      month: targetMonth,
      totalSpentThisMonth,
      totalBudgetThisMonth,
      previousMonthSpent,
      monthOverMonthDeltaPercent,
      topCategories,
      spendingByMember,
      vaultMode,
    };

    await this.redis.set(cacheKey, JSON.stringify(dashboard), 60);
    return dashboard;
  }

  async exportMonthlyCsv(circleId: string, actorMember: { id: string; role: string }, monthParam?: string) {
    const now = new Date();
    const targetMonth =
      monthParam || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const [yearStr, monthStr] = targetMonth.split('-');
    const monthStart = new Date(Number(yearStr), Number(monthStr) - 1, 1);
    const monthEnd = new Date(Number(yearStr), Number(monthStr), 1);

    const txs = await this.prisma.transaction.findMany({
      where: {
        circleId,
        occurredAt: { gte: monthStart, lt: monthEnd },
        ...(actorMember.role === CircleRole.CHILD ? { paidByMemberId: actorMember.id } : {}),
      },
      include: {
        pool: { select: { name: true } },
        paidByMember: { select: { displayName: true } },
      },
      orderBy: { occurredAt: 'asc' },
    });

    const header = 'Ngay,Quy,NguoiChi,Loai,DanhMuc,SoTien,GhiChu';
    const rows = txs.map((t) =>
      [
        t.occurredAt.toISOString().slice(0, 10),
        `"${t.pool.name.replace(/"/g, '""')}"`,
        `"${t.paidByMember.displayName.replace(/"/g, '""')}"`,
        t.type,
        t.category,
        t.amount,
        `"${(t.note || '').replace(/"/g, '""')}"`,
      ].join(','),
    );
    return [header, ...rows].join('\n');
  }
}
