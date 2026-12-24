import { PrismaClient, CircleRole, PoolType, AllowanceFrequency, ChoreStatus, TransactionType } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('123456', 10);

  const dad = await prisma.user.upsert({
    where: { email: 'bo@homepay.vn' },
    update: {},
    create: {
      email: 'bo@homepay.vn',
      passwordHash,
      fullName: 'Nguyễn Văn Minh (Bố)',
      age: 36,
      parentalConsent: true,
    },
  });

  const mom = await prisma.user.upsert({
    where: { email: 'me@homepay.vn' },
    update: {},
    create: {
      email: 'me@homepay.vn',
      passwordHash,
      fullName: 'Trần Thị Lan (Mẹ)',
      age: 34,
      parentalConsent: true,
    },
  });

  const kid = await prisma.user.upsert({
    where: { email: 'bi@homepay.vn' },
    update: {},
    create: {
      email: 'bi@homepay.vn',
      passwordHash,
      fullName: 'Bé Bi (10 tuổi)',
      age: 10,
      parentalConsent: true,
    },
  });

  const existingCircle = await prisma.circle.findUnique({ where: { inviteCode: 'FPC-DEMO01' } });
  if (existingCircle) {
    console.log('Demo seed already exists.');
    return;
  }

  const circle = await prisma.circle.create({
    data: {
      name: 'Gia đình Minh & Lan',
      inviteCode: 'FPC-DEMO01',
      currency: 'VND',
    },
  });

  const dadMember = await prisma.circleMember.create({
    data: { circleId: circle.id, userId: dad.id, role: CircleRole.OWNER, displayName: 'Bố Minh' },
  });
  const momMember = await prisma.circleMember.create({
    data: { circleId: circle.id, userId: mom.id, role: CircleRole.PARENT, displayName: 'Mẹ Lan' },
  });
  const kidMember = await prisma.circleMember.create({
    data: { circleId: circle.id, userId: kid.id, role: CircleRole.CHILD, displayName: 'Bé Bi' },
  });

  const livingPool = await prisma.pool.create({
    data: {
      circleId: circle.id,
      name: 'Quỹ sinh hoạt chung',
      type: PoolType.LIVING,
      balance: 14500000,
      monthlyLimit: 15000000,
    },
  });

  const kidPool = await prisma.pool.create({
    data: {
      circleId: circle.id,
      name: 'Két sắt của Bé Bi',
      type: PoolType.ALLOWANCE,
      balance: 250000,
      ownerMemberId: kidMember.id,
    },
  });

  await prisma.transaction.createMany({
    data: [
      {
        circleId: circle.id,
        poolId: livingPool.id,
        paidByMemberId: momMember.id,
        recordedByMemberId: momMember.id,
        type: TransactionType.EXPENSE,
        amount: 650000,
        category: 'food',
        note: 'Đi siêu thị cuối tuần',
      },
      {
        circleId: circle.id,
        poolId: livingPool.id,
        paidByMemberId: dadMember.id,
        recordedByMemberId: dadMember.id,
        type: TransactionType.EXPENSE,
        amount: 1200000,
        category: 'bills',
        note: 'Tiền điện nước tháng này',
      },
      {
        circleId: circle.id,
        poolId: kidPool.id,
        paidByMemberId: kidMember.id,
        recordedByMemberId: kidMember.id,
        type: TransactionType.EXPENSE,
        amount: 35000,
        category: 'education',
        note: 'Mua truyện tranh Doraemon',
      },
    ],
  });

  await prisma.allowance.create({
    data: {
      circleId: circle.id,
      sourcePoolId: livingPool.id,
      targetPoolId: kidPool.id,
      childMemberId: kidMember.id,
      amount: 100000,
      frequency: AllowanceFrequency.WEEKLY,
      nextPayAt: new Date(Date.now() + 7 * 86400000),
    },
  });

  await prisma.chore.create({
    data: {
      circleId: circle.id,
      title: 'Dọn phòng và gấp quần áo',
      description: 'Xếp gọn bàn học và tủ quần áo trước 20h',
      rewardAmount: 30000,
      assignedToMemberId: kidMember.id,
      createdByMemberId: momMember.id,
      status: ChoreStatus.OPEN,
    },
  });

  await prisma.goal.create({
    data: {
      circleId: circle.id,
      memberId: kidMember.id,
      title: 'Mua xe đạp thể thao',
      targetAmount: 2000000,
      currentAmount: 550000,
      bonusRatePercent: 10,
    },
  });

  await prisma.iOU.create({
    data: {
      circleId: circle.id,
      title: 'Ăn tối gia đình cuối tuần',
      totalAmount: 900000,
      paidByMemberId: dadMember.id,
      splits: {
        create: [
          { memberId: dadMember.id, ratioPercent: 50, shareAmount: 450000, settled: true, settledAt: new Date() },
          { memberId: momMember.id, ratioPercent: 50, shareAmount: 450000, settled: false },
        ],
      },
    },
  });

  console.log('Seeded demo Family Payment Circle: Gia đình Minh & Lan (FPC-DEMO01)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
