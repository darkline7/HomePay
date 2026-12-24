import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { TooManyRequestsException } from '../src/common/rate-limit';
import { ChoreStatus, CircleRole, PoolType, TransactionType } from '@homepay/shared';
import { CirclesService } from '../src/circles/circles.service';
import { TransactionsService } from '../src/transactions/transactions.service';
import { GoalsService } from '../src/goals/goals.service';
import { IousService } from '../src/ious/ious.service';
import { ChoresService } from '../src/chores/chores.service';
import { AllowancesService } from '../src/allowances/allowances.service';
import { AuthService } from '../src/auth/auth.module';
import { RedisService } from '../src/redis/redis.module';
import { getJwtSecret } from '../src/auth/jwt-secret';

const auditMock = { log: jest.fn().mockResolvedValue({}) } as any;
const notifMock = {
  notifyParentsInCircle: jest.fn().mockResolvedValue({}),
  notifyUser: jest.fn().mockResolvedValue({}),
} as any;

describe('P1.1 joinCircle: role do server gán, không nhận từ client', () => {
  const buildService = (age: number | null) => {
    const prismaMock = {
      user: { findUnique: jest.fn().mockResolvedValue({ id: 'u1', fullName: 'A', age }) },
      circle: { findUnique: jest.fn().mockResolvedValue({ id: 'c1', inviteCode: 'FPC-AAAAAA' }) },
      circleMember: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(({ data }: any) => Promise.resolve({ id: 'm-new', ...data })),
      },
      pool: { create: jest.fn().mockResolvedValue({}) },
    } as any;
    return { service: new CirclesService(prismaMock, auditMock, new RedisService()), prismaMock };
  };

  it('gán MEMBER cho người lớn dù client có gửi role=PARENT', async () => {
    const { service, prismaMock } = buildService(30);
    const dto: any = { inviteCode: 'fpc-aaaaaa', role: CircleRole.PARENT };
    const { member } = await service.joinCircle('u1', dto);
    expect(member.role).toBe(CircleRole.MEMBER);
    expect(prismaMock.circleMember.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ role: CircleRole.MEMBER }) }),
    );
  });

  it('gán CHILD cho người dưới 18 và tạo két sắt riêng', async () => {
    const { service, prismaMock } = buildService(10);
    const { member } = await service.joinCircle('u1', { inviteCode: 'FPC-AAAAAA' });
    expect(member.role).toBe(CircleRole.CHILD);
    expect(prismaMock.pool.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: PoolType.ALLOWANCE, ownerMemberId: 'm-new' }),
      }),
    );
  });
});

describe('P1.2 transactions: CHILD chỉ được tạo EXPENSE, server-only types bị chặn', () => {
  const buildService = () => {
    const prismaMock = {
      pool: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'pool-child',
          circleId: 'c1',
          ownerMemberId: 'm-child',
          monthlyLimit: null,
        }),
      },
      circleMember: {
        findFirst: jest.fn().mockResolvedValue({ id: 'm-child', role: CircleRole.CHILD, displayName: 'Bé Bi' }),
      },
      transaction: {
        create: jest.fn().mockResolvedValue({ id: 'tx1' }),
        aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 0 } }),
      },
      poolUpdate: undefined,
      $transaction: jest.fn().mockResolvedValue([{ id: 'tx1' }, { id: 'pool-child', monthlyLimit: null }]),
    } as any;
    prismaMock.pool.update = jest.fn().mockResolvedValue({ id: 'pool-child', monthlyLimit: null });
    const service = new TransactionsService(prismaMock, notifMock, new RedisService());
    return { service, prismaMock };
  };

  it.each([TransactionType.INCOME, TransactionType.CHORE_REWARD, TransactionType.ALLOWANCE_CREDIT, TransactionType.GOAL_DEPOSIT])(
    'CHILD tạo type %s bị chặn',
    async (type) => {
      const { service } = buildService();
      await expect(
        service.create('c1', { id: 'm-child', role: CircleRole.CHILD, displayName: 'Bé Bi' }, {
          poolId: 'pool-child',
          amount: 50000,
          type,
        }),
      ).rejects.toThrow(ForbiddenException);
    },
  );

  it.each([TransactionType.CHORE_REWARD, TransactionType.ALLOWANCE_CREDIT, TransactionType.GOAL_DEPOSIT])(
    'kể cả PARENT tạo server-only type %s cũng bị chặn',
    async (type) => {
      const { service } = buildService();
      await expect(
        service.create('c1', { id: 'm-child', role: CircleRole.PARENT, displayName: 'Bố' }, {
          poolId: 'pool-child',
          amount: 50000,
          type,
        }),
      ).rejects.toThrow(ForbiddenException);
    },
  );

  it('CHILD vẫn tạo được EXPENSE trong ví của mình', async () => {
    const { service } = buildService();
    const tx = await service.create('c1', { id: 'm-child', role: CircleRole.CHILD, displayName: 'Bé Bi' }, {
      poolId: 'pool-child',
      amount: 20000,
    });
    expect(tx.id).toBe('tx1');
  });
});

describe('P1.3 goals.deposit: CHILD không được dùng quỹ chung làm nguồn', () => {
  it('CHILD truyền poolId quỹ chung bị chặn', async () => {
    const prismaMock = {
      goal: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'g1',
          circleId: 'c1',
          memberId: 'm-child',
          currentAmount: 0,
          targetAmount: 1000000,
          completed: false,
          title: 'Mua xe đạp',
          member: { id: 'm-child', userId: 'u-child', displayName: 'Bé Bi' },
        }),
      },
      pool: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'pool-living',
          circleId: 'c1',
          ownerMemberId: null,
          balance: 99999999,
        }),
      },
    } as any;
    const service = new GoalsService(prismaMock, auditMock, notifMock);
    await expect(
      service.deposit('c1', 'g1', { id: 'm-child', role: CircleRole.CHILD, displayName: 'Bé Bi' }, {
        amount: 50000,
        poolId: 'pool-living',
      }),
    ).rejects.toThrow(ForbiddenException);
  });
});

describe('P1.4 ious.settleSplit: chỉ người trả hộ hoặc người nợ, chặn CHILD', () => {
  const buildSplit = () => ({
    id: 'split-1',
    iouId: 'iou-1',
    memberId: 'm-debtor',
    shareAmount: 100000,
    settled: false,
    iou: {
      circleId: 'c1',
      title: 'Ăn tối',
      paidByMemberId: 'm-payer',
      paidByMember: { userId: 'u-payer', displayName: 'Bố' },
    },
    member: { id: 'm-debtor', userId: 'u-debtor', displayName: 'Mẹ' },
  });

  const buildService = (updateCount: number) => {
    const prismaMock = {
      iOUSplit: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce(buildSplit())
          .mockResolvedValueOnce({ ...buildSplit(), settled: true, settledAt: new Date() }),
        updateMany: jest.fn().mockResolvedValue({ count: updateCount }),
      },
    } as any;
    return new IousService(prismaMock, auditMock, notifMock);
  };

  it('CHILD không được tất toán', async () => {
    const service = buildService(1);
    await expect(
      service.settleSplit('c1', 'split-1', 'u-child', { id: 'm-child', role: CircleRole.CHILD }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('thành viên thứ ba không được tất toán', async () => {
    const service = buildService(1);
    await expect(
      service.settleSplit('c1', 'split-1', 'u-third', { id: 'm-third', role: CircleRole.MEMBER }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('người nợ được tất toán và chỉ một lần (updateMany có điều kiện)', async () => {
    const service = buildService(1);
    const result = await service.settleSplit('c1', 'split-1', 'u-debtor', {
      id: 'm-debtor',
      role: CircleRole.PARENT,
    });
    expect(result?.settled).toBe(true);
  });

  it('người trả hộ được tất toán', async () => {
    const service = buildService(1);
    const result = await service.settleSplit('c1', 'split-1', 'u-payer', {
      id: 'm-payer',
      role: CircleRole.PARENT,
    });
    expect(result?.settled).toBe(true);
  });
});

describe('P1.5 JWT_SECRET: không có giá trị mặc định', () => {
  it('getJwtSecret ném lỗi khi thiếu JWT_SECRET', () => {
    const saved = process.env.JWT_SECRET;
    delete process.env.JWT_SECRET;
    try {
      expect(() => getJwtSecret()).toThrow(/JWT_SECRET/);
    } finally {
      process.env.JWT_SECRET = saved;
    }
  });

  it('getJwtSecret trả về giá trị khi biến môi trường hợp lệ', () => {
    const saved = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'a-real-secret';
    try {
      expect(getJwtSecret()).toBe('a-real-secret');
    } finally {
      process.env.JWT_SECRET = saved;
    }
  });
});

describe('P2.6 duyệt việc nhà không bị xử lý trùng khi gọi đồng thời', () => {
  const buildChore = () => ({
    id: 'chore-1',
    circleId: 'c1',
    title: 'Rửa bát',
    rewardAmount: 30000,
    assignedToMemberId: 'm-child',
    status: ChoreStatus.SUBMITTED,
    assignedToMember: { id: 'm-child', userId: 'u-child', displayName: 'Bé Bi' },
  });

  it('lần duyệt thứ hai (count=0) bị ConflictException và không cộng tiền', async () => {
    const txMock = {
      chore: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      pool: { update: jest.fn() },
      transaction: { create: jest.fn() },
    };
    const prismaMock = {
      chore: { findFirst: jest.fn().mockResolvedValue(buildChore()) },
      pool: { findFirst: jest.fn().mockResolvedValue({ id: 'pool-child', balance: 0 }) },
      $transaction: jest.fn().mockImplementation(async (cb: any) => cb(txMock)),
    } as any;
    const service = new ChoresService(prismaMock, auditMock, notifMock);
    await expect(service.review('c1', 'chore-1', 'u-p', 'm-p', { approved: true })).rejects.toThrow(
      ConflictException,
    );
    expect(txMock.pool.update).not.toHaveBeenCalled();
    expect(txMock.transaction.create).not.toHaveBeenCalled();
  });
});

describe('P2.6+P2.7 trả tiêu vặt: không âm quỹ nguồn, không trả 2 lần trong một kỳ', () => {
  const buildAllowance = () => ({
    id: 'alw-1',
    circleId: 'c1',
    sourcePoolId: 'pool-src',
    targetPoolId: 'pool-child',
    childMemberId: 'm-child',
    amount: 50000,
    frequency: 'WEEKLY',
    childMember: { userId: 'u-child', displayName: 'Bé Bi' },
  });

  const buildService = (poolCount: number, allowanceCount: number) => {
    const txMock = {
      pool: {
        updateMany: jest.fn().mockResolvedValue({ count: poolCount }),
        update: jest.fn().mockResolvedValue({}),
      },
      allowance: { updateMany: jest.fn().mockResolvedValue({ count: allowanceCount }) },
      transaction: { create: jest.fn().mockResolvedValue({}) },
    };
    const prismaMock = {
      allowance: { findFirst: jest.fn().mockResolvedValue(buildAllowance()) },
      $transaction: jest.fn().mockImplementation(async (cb: any) => cb(txMock)),
    } as any;
    return { service: new AllowancesService(prismaMock, auditMock, notifMock), txMock };
  };

  it('quỹ nguồn không đủ (count=0) bị chặn, không bị âm', async () => {
    const { service, txMock } = buildService(0, 1);
    await expect(service.payNow('c1', 'alw-1', 'u-p', 'm-p')).rejects.toThrow(BadRequestException);
    expect(txMock.allowance.updateMany).not.toHaveBeenCalled();
    expect(txMock.transaction.create).not.toHaveBeenCalled();
  });

  it('trả lần hai trong cùng kỳ (allowance count=0) bị ConflictException', async () => {
    const { service, txMock } = buildService(1, 0);
    await expect(service.payNow('c1', 'alw-1', 'u-p', 'm-p')).rejects.toThrow(ConflictException);
    expect(txMock.transaction.create).not.toHaveBeenCalled();
  });

  it('trả hợp lệ một lần thành công', async () => {
    const { service, txMock } = buildService(1, 1);
    const result = await service.payNow('c1', 'alw-1', 'u-p', 'm-p');
    expect(result.paid).toBe(true);
    expect(txMock.transaction.create).toHaveBeenCalledTimes(1);
  });
});

describe('P2.6+P2.7 nạp mục tiêu: không âm ví nguồn khi gọi đồng thời', () => {
  const buildGoal = () => ({
    id: 'g1',
    circleId: 'c1',
    memberId: 'm-parent',
    currentAmount: 0,
    targetAmount: 1000000,
    completed: false,
    title: 'Mua xe',
    member: { id: 'm-parent', userId: 'u-p', displayName: 'Bố' },
  });

  it('pool balance điều kiện không thỏa (count=0) bị chặn bằng BadRequest', async () => {
    const txMock = {
      pool: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      goal: { updateMany: jest.fn() },
      transaction: { create: jest.fn() },
    };
    const prismaMock = {
      goal: { findFirst: jest.fn().mockResolvedValue(buildGoal()) },
      pool: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: 'pool-src', circleId: 'c1', ownerMemberId: null, balance: 40000 }),
      },
      $transaction: jest.fn().mockImplementation(async (cb: any) => cb(txMock)),
    } as any;
    const service = new GoalsService(prismaMock, auditMock, notifMock);
    await expect(
      service.deposit('c1', 'g1', { id: 'm-parent', role: CircleRole.PARENT, displayName: 'Bố' }, {
        amount: 50000,
        poolId: 'pool-src',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(txMock.goal.updateMany).not.toHaveBeenCalled();
  });

  it('goal bị cập nhật đồng thời (count=0) bị ConflictException', async () => {
    const txMock = {
      pool: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      goal: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      transaction: { create: jest.fn() },
    };
    const prismaMock = {
      goal: { findFirst: jest.fn().mockResolvedValue(buildGoal()) },
      pool: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: 'pool-src', circleId: 'c1', ownerMemberId: null, balance: 1000000 }),
      },
      $transaction: jest.fn().mockImplementation(async (cb: any) => cb(txMock)),
    } as any;
    const service = new GoalsService(prismaMock, auditMock, notifMock);
    await expect(
      service.deposit('c1', 'g1', { id: 'm-parent', role: CircleRole.PARENT, displayName: 'Bố' }, {
        amount: 50000,
        poolId: 'pool-src',
      }),
    ).rejects.toThrow(ConflictException);
    expect(txMock.transaction.create).not.toHaveBeenCalled();
  });
});

describe('P2.8 tạo IOU/goal: memberId phải thuộc circle, không trùng người tham gia', () => {
  it('IOU với memberId ngoài circle bị chặn', async () => {
    const prismaMock = {
      circleMember: {
        findMany: jest.fn().mockResolvedValue([{ id: 'm1' }, { id: 'm2' }]),
      },
    } as any;
    const service = new IousService(prismaMock, auditMock, notifMock);
    await expect(
      service.create('c1', { id: 'm1', role: CircleRole.PARENT }, {
        title: 'Ăn tối',
        totalAmount: 100000,
        participants: [{ memberId: 'm2' }, { memberId: 'm-outsider' }],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('IOU với người tham gia trùng bị chặn', async () => {
    const prismaMock = {
      circleMember: { findMany: jest.fn().mockResolvedValue([{ id: 'm1' }, { id: 'm2' }]) },
    } as any;
    const service = new IousService(prismaMock, auditMock, notifMock);
    await expect(
      service.create('c1', { id: 'm1', role: CircleRole.PARENT }, {
        title: 'Ăn tối',
        totalAmount: 100000,
        participants: [{ memberId: 'm2' }, { memberId: 'm2' }],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('goal với memberId ngoài circle bị chặn', async () => {
    const prismaMock = {
      circleMember: { findFirst: jest.fn().mockResolvedValue(null) },
    } as any;
    const service = new GoalsService(prismaMock, auditMock, notifMock);
    await expect(
      service.create('c1', { id: 'm1', role: CircleRole.PARENT }, {
        title: 'Tiết kiệm',
        targetAmount: 1000000,
        memberId: 'm-outsider',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('P2.9 chia tiền: tổng các phần bằng đúng totalAmount', () => {
  const buildService = () => {
    const prismaMock = {
      circleMember: {
        findMany: jest.fn().mockResolvedValue([{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }]),
      },
      iOU: {
        create: jest
          .fn()
          .mockImplementation(({ data }: any) =>
            Promise.resolve({ id: 'iou-1', ...data, splits: data.splits.create }),
          ),
      },
    } as any;
    return { service: new IousService(prismaMock, auditMock, notifMock), prismaMock };
  };

  it('chia đều 100000 cho 3 người: tổng phần bằng đúng 100000', async () => {
    const { service, prismaMock } = buildService();
    const result = await service.create('c1', { id: 'm1', role: CircleRole.PARENT }, {
      title: 'Ăn tối',
      totalAmount: 100000,
      participants: [{ memberId: 'm1' }, { memberId: 'm2' }, { memberId: 'm3' }],
    });
    const shares = result.splits.map((s: any) => s.shareAmount);
    expect(shares.reduce((a: number, b: number) => a + b, 0)).toBe(100000);
    expect(shares).toEqual([33334, 33333, 33333]);
  });

  it('chia theo tỷ lệ 50/50 cho 101: phần dư lẻ được phân bổ để đủ tổng', async () => {
    const { service, prismaMock } = buildService();
    const result = await service.create('c1', { id: 'm1', role: CircleRole.PARENT }, {
      title: 'Nước ngọt',
      totalAmount: 101,
      participants: [
        { memberId: 'm1', ratioPercent: 50 },
        { memberId: 'm2', ratioPercent: 50 },
      ],
    });
    const shares = result.splits.map((s: any) => s.shareAmount);
    expect(shares.reduce((a: number, b: number) => a + b, 0)).toBe(101);
  });
});

describe('P2.10 rate limit cho login/register/join', () => {
  it('login quá 5 lần trong 15 phút bị chặn 429', async () => {
    const prismaMock = { user: { findUnique: jest.fn().mockResolvedValue(null) } } as any;
    const service = new AuthService(prismaMock, { sign: jest.fn() } as any, auditMock, new RedisService());
    for (let i = 0; i < 5; i++) {
      await expect(service.login({ email: 'a@b.c', password: 'x' })).rejects.toThrow();
    }
    await expect(service.login({ email: 'a@b.c', password: 'x' })).rejects.toThrow(TooManyRequestsException);
  });

  it('join quá 10 lần trong 1 giờ bị chặn 429', async () => {
    const prismaMock = {
      user: { findUnique: jest.fn().mockResolvedValue({ id: 'u1', fullName: 'A', age: 30 }) },
      circle: { findUnique: jest.fn().mockResolvedValue(null) },
      circleMember: { findUnique: jest.fn().mockResolvedValue(null) },
    } as any;
    const service = new CirclesService(prismaMock, auditMock, new RedisService());
    for (let i = 0; i < 10; i++) {
      await expect(service.joinCircle('u1', { inviteCode: 'FPC-AAAAAA' })).rejects.toThrow();
    }
    await expect(service.joinCircle('u1', { inviteCode: 'FPC-AAAAAA' })).rejects.toThrow(
      TooManyRequestsException,
    );
  });
});

describe('P2.10 mã mời dùng ký tự an toàn (định dạng FPC-XXXXXX)', () => {
  it('mã mời đúng định dạng và chỉ chứa ký tự không gây nhầm lẫn', async () => {
    const prismaMock = {
      user: { findUnique: jest.fn().mockResolvedValue({ id: 'u1', fullName: 'A', age: 30 }) },
      circle: {
        create: jest.fn().mockImplementation(({ data }: any) =>
          Promise.resolve({ id: 'c1', ...data, members: [], pools: [] }),
        ),
      },
    } as any;
    const service = new CirclesService(prismaMock, auditMock, new RedisService());
    const circle = await service.createCircle('u1', { name: 'Gia đình' });
    expect(circle.inviteCode).toMatch(/^FPC-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  });
});
