import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  ChoreStatus,
  CircleRole,
  PoolType,
  formatVnd,
  suggestCategoryFromNote,
} from '@homepay/shared';
import { AuthService } from '../src/auth/auth.module';
import { PoolsService } from '../src/pools/pools.module';
import { TransactionsService } from '../src/transactions/transactions.service';
import { ChoresService } from '../src/chores/chores.service';
import { IousService } from '../src/ious/ious.service';
import { StatsService } from '../src/stats/stats.service';
import { RedisService } from '../src/redis/redis.module';

describe('Family Payment Circle API - Core Business & Security Rules', () => {
  it('formats VND currency and suggests Vietnamese categories from notes', () => {
    expect(formatVnd(150000)).toContain('150.000');
    expect(suggestCategoryFromNote('Đi siêu thị mua rau')).toBe('food');
    expect(suggestCategoryFromNote('Đóng tiền điện tháng 12')).toBe('bills');
    expect(suggestCategoryFromNote('Mua sách tiếng Anh cho con')).toBe('education');
  });

  it('rejects minor registration without parental consent (Law 91/2025/QH15)', async () => {
    const prismaMock = {
      user: { findUnique: jest.fn().mockResolvedValue(null) },
    } as any;
    const authService = new AuthService(
      prismaMock,
      { sign: jest.fn() } as any,
      { log: jest.fn() } as any,
      new RedisService(),
    );

    await expect(
      authService.register({
        email: 'kid@homepay.vn',
        password: 'password123',
        fullName: 'Bé An',
        age: 11,
        parentalConsent: false,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('enforces Vault Mode (Két sắt) for CHILD across Pools, Transactions, IOUs, and Stats', async () => {
    const prismaMock = {
      pool: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'pool-child',
            circleId: 'c1',
            name: 'Két sắt Bé Bi',
            type: PoolType.ALLOWANCE,
            balance: 200000,
            monthlyLimit: null,
            ownerMemberId: 'm-child',
          },
        ]),
        findFirst: jest.fn().mockResolvedValue({
          id: 'pool-parent',
          circleId: 'c1',
          name: 'Quỹ sinh hoạt',
          type: PoolType.LIVING,
          ownerMemberId: null,
        }),
      },
      transaction: {
        groupBy: jest.fn().mockResolvedValue([]),
        findMany: jest.fn().mockResolvedValue([]),
        aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 0 } }),
      },
      circleMember: {
        findMany: jest.fn().mockResolvedValue([{ id: 'm-child', displayName: 'Bé Bi', role: CircleRole.CHILD }]),
      },
    } as any;

    const poolsService = new PoolsService(prismaMock, { log: jest.fn() } as any);
    const childPools = await poolsService.listPools('c1', { id: 'm-child', role: CircleRole.CHILD });
    expect(prismaMock.pool.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { circleId: 'c1', ownerMemberId: 'm-child' },
      }),
    );
    expect(childPools).toHaveLength(1);

    const txService = new TransactionsService(prismaMock, { notifyParentsInCircle: jest.fn() } as any, new RedisService());
    await expect(
      txService.create(
        'c1',
        { id: 'm-child', role: CircleRole.CHILD, displayName: 'Bé Bi' },
        { poolId: 'pool-parent', amount: 50000 },
      ),
    ).rejects.toThrow(ForbiddenException);

    const iousService = new IousService(prismaMock, { log: jest.fn() } as any, { notifyUser: jest.fn() } as any);
    await expect(iousService.listAndSummarize('c1', CircleRole.CHILD)).rejects.toThrow(ForbiddenException);

    const statsService = new StatsService(prismaMock, new RedisService());
    const dashboard = await statsService.getFiveSecondDashboard('c1', { id: 'm-child', role: CircleRole.CHILD });
    expect(dashboard.vaultMode).toBe(true);
  });

  it('credits child wallet, notifies child, and logs audit when parent approves a chore', async () => {
    const txMock = {
      chore: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      pool: {
        update: jest.fn().mockResolvedValue({}),
      },
      transaction: {
        create: jest.fn().mockResolvedValue({}),
      },
    };
    const prismaMock = {
      chore: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'chore-1',
          circleId: 'c1',
          title: 'Rửa bát buổi tối',
          rewardAmount: 30000,
          assignedToMemberId: 'm-child',
          status: ChoreStatus.SUBMITTED,
          assignedToMember: { id: 'm-child', userId: 'u-child', displayName: 'Bé Bi' },
        }),
      },
      pool: {
        findFirst: jest.fn().mockResolvedValue({ id: 'pool-child', balance: 100000 }),
      },
      $transaction: jest.fn().mockImplementation(async (cb: any) => cb(txMock)),
    } as any;

    const auditMock = { log: jest.fn().mockResolvedValue({}) } as any;
    const notifMock = { notifyUser: jest.fn().mockResolvedValue({}) } as any;

    const choresService = new ChoresService(prismaMock, auditMock, notifMock);
    const result = await choresService.review('c1', 'chore-1', 'u-parent', 'm-parent', { approved: true });

    expect(result.status).toBe(ChoreStatus.APPROVED);
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(notifMock.notifyUser).toHaveBeenCalledWith(expect.objectContaining({ userId: 'u-child' }));
    expect(auditMock.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'APPROVE_CHORE', entityId: 'chore-1' }),
    );
  });

  it('nets pairwise IOU balances accurately (who owes whom)', async () => {
    const prismaMock = {
      iOU: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'iou-1',
            paidByMemberId: 'dad',
            paidByMember: { id: 'dad', displayName: 'Bố Minh' },
            splits: [
              { id: 's1', memberId: 'dad', shareAmount: 300000, settled: true, member: { id: 'dad', displayName: 'Bố Minh' } },
              { id: 's2', memberId: 'mom', shareAmount: 300000, settled: false, member: { id: 'mom', displayName: 'Mẹ Lan' } },
            ],
          },
          {
            id: 'iou-2',
            paidByMemberId: 'mom',
            paidByMember: { id: 'mom', displayName: 'Mẹ Lan' },
            splits: [
              { id: 's3', memberId: 'dad', shareAmount: 100000, settled: false, member: { id: 'dad', displayName: 'Bố Minh' } },
              { id: 's4', memberId: 'mom', shareAmount: 100000, settled: true, member: { id: 'mom', displayName: 'Mẹ Lan' } },
            ],
          },
        ]),
      },
    } as any;

    const iousService = new IousService(prismaMock, { log: jest.fn() } as any, { notifyUser: jest.fn() } as any);
    const { netBalances } = await iousService.listAndSummarize('c1', CircleRole.PARENT);

    expect(netBalances).toEqual([
      {
        fromMemberId: 'mom',
        fromMemberName: 'Mẹ Lan',
        toMemberId: 'dad',
        toMemberName: 'Bố Minh',
        amount: 200000,
      },
    ]);
  });
});
