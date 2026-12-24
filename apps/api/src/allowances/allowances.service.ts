import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { IsEnum, IsNumber, IsString, Min } from 'class-validator';
import {
  AllowanceFrequency,
  AuditAction,
  CircleRole,
  NotificationType,
  PoolType,
  TransactionType,
  formatVnd,
} from '@homepay/shared';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.module';
import { NotificationsService } from '../notifications/notifications.module';

export class CreateAllowanceDto {
  @IsString()
  childMemberId: string;

  @IsString()
  sourcePoolId: string;

  @IsNumber()
  @Min(1000)
  amount: number;

  @IsEnum(AllowanceFrequency)
  frequency: AllowanceFrequency;
}

function addFrequencyDate(from: Date, frequency: AllowanceFrequency): Date {
  const next = new Date(from);
  if (frequency === AllowanceFrequency.WEEKLY) {
    next.setDate(next.getDate() + 7);
  } else {
    next.setMonth(next.getMonth() + 1);
  }
  return next;
}

@Injectable()
export class AllowancesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(circleId: string, actorMember: { id: string; role: string }) {
    return this.prisma.allowance.findMany({
      where: {
        circleId,
        ...(actorMember.role === CircleRole.CHILD ? { childMemberId: actorMember.id } : {}),
      },
      include: {
        childMember: { select: { id: true, displayName: true } },
        sourcePool: { select: { id: true, name: true } },
        targetPool: { select: { id: true, name: true, balance: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(circleId: string, dto: CreateAllowanceDto) {
    const child = await this.prisma.circleMember.findFirst({
      where: { id: dto.childMemberId, circleId },
    });
    if (!child || child.role !== CircleRole.CHILD) {
      throw new BadRequestException('Chỉ thiết lập tiêu vặt định kỳ cho thành viên Trẻ em.');
    }

    const sourcePool = await this.prisma.pool.findFirst({
      where: { id: dto.sourcePoolId, circleId },
    });
    if (!sourcePool) throw new NotFoundException('Không tìm thấy quỹ nguồn.');

    let targetPool = await this.prisma.pool.findFirst({
      where: { circleId, ownerMemberId: child.id, type: PoolType.ALLOWANCE },
    });
    if (!targetPool) {
      targetPool = await this.prisma.pool.create({
        data: {
          circleId,
          name: `Két sắt của ${child.displayName}`,
          type: PoolType.ALLOWANCE,
          balance: 0,
          ownerMemberId: child.id,
        },
      });
    }

    return this.prisma.allowance.create({
      data: {
        circleId,
        sourcePoolId: sourcePool.id,
        targetPoolId: targetPool.id,
        childMemberId: child.id,
        amount: dto.amount,
        frequency: dto.frequency,
        nextPayAt: addFrequencyDate(new Date(), dto.frequency),
      },
    });
  }

  async payNow(circleId: string, allowanceId: string, actorUserId: string, actorMemberId: string) {
    const allowance = await this.prisma.allowance.findFirst({
      where: { id: allowanceId, circleId },
      include: { childMember: true },
    });
    if (!allowance) throw new NotFoundException('Không tìm thấy lịch tiêu vặt.');

    const now = new Date();
    const nextPayAt = addFrequencyDate(now, allowance.frequency as AllowanceFrequency);

    await this.prisma.$transaction(async (tx) => {
      const sourceOp = await tx.pool.updateMany({
        where: { id: allowance.sourcePoolId, balance: { gte: allowance.amount } },
        data: { balance: { decrement: allowance.amount } },
      });
      if (sourceOp.count === 0) {
        throw new BadRequestException('Số dư quỹ nguồn không đủ để trả tiêu vặt.');
      }

      const allowanceOp = await tx.allowance.updateMany({
        where: {
          id: allowance.id,
          OR: [{ lastPaidAt: null }, { nextPayAt: { lte: now } }],
        },
        data: { lastPaidAt: now, nextPayAt },
      });
      if (allowanceOp.count === 0) {
        throw new ConflictException('Tiêu vặt đã được trả trong kỳ hiện tại.');
      }

      await tx.pool.update({
        where: { id: allowance.targetPoolId },
        data: { balance: { increment: allowance.amount } },
      });
      await tx.transaction.create({
        data: {
          circleId,
          poolId: allowance.targetPoolId,
          paidByMemberId: allowance.childMemberId,
          recordedByMemberId: actorMemberId,
          type: TransactionType.ALLOWANCE_CREDIT,
          amount: allowance.amount,
          category: 'savings',
          note: `Tiêu vặt định kỳ (${allowance.frequency})`,
          occurredAt: now,
        },
      });
    });

    await this.notifications.notifyUser({
      circleId,
      userId: allowance.childMember.userId,
      type: NotificationType.ALLOWANCE_PAID,
      title: `Nhận tiêu vặt ${formatVnd(allowance.amount)}`,
      body: 'Tiền tiêu vặt đã được cộng vào két sắt của con.',
    });

    await this.auditService.log({
      circleId,
      userId: actorUserId,
      action: AuditAction.PAY_ALLOWANCE,
      entity: 'Allowance',
      entityId: allowance.id,
      metadata: { amount: allowance.amount, childMemberId: allowance.childMemberId },
    });

    return { paid: true, amount: allowance.amount, nextPayAt };
  }
}
