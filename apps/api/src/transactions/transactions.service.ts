import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { IsDateString, IsEnum, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import {
  CircleRole,
  NotificationType,
  TransactionType,
  formatVnd,
  suggestCategoryFromNote,
} from '@homepay/shared';
import { PrismaService } from '../prisma/prisma.module';
import { NotificationsService } from '../notifications/notifications.module';
import { RedisService } from '../redis/redis.module';

export class CreateTransactionDto {
  @IsString()
  poolId: string;

  @IsNumber()
  @Min(1)
  amount: number;

  @IsOptional()
  @IsEnum(TransactionType)
  type?: TransactionType;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  paidByMemberId?: string;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsString()
  proofUrl?: string;

  @IsOptional()
  @IsDateString()
  occurredAt?: string;
}

@Injectable()
export class TransactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly redis: RedisService,
  ) {}

  async create(
    circleId: string,
    actorMember: { id: string; role: string; displayName: string },
    dto: CreateTransactionDto,
  ) {
    const pool = await this.prisma.pool.findFirst({ where: { id: dto.poolId, circleId } });
    if (!pool) throw new NotFoundException('Không tìm thấy quỹ trong vòng tròn.');

    if (actorMember.role === CircleRole.CHILD && pool.ownerMemberId !== actorMember.id) {
      throw new ForbiddenException('Chế độ Két sắt: con chỉ được ghi chi tiêu trong ví của mình.');
    }

    const txType = dto.type ?? TransactionType.EXPENSE;

    const serverOnlyTypes: TransactionType[] = [
      TransactionType.CHORE_REWARD,
      TransactionType.ALLOWANCE_CREDIT,
      TransactionType.GOAL_DEPOSIT,
    ];
    if (serverOnlyTypes.includes(txType)) {
      throw new ForbiddenException('Loại giao dịch này chỉ do hệ thống tạo.');
    }
    if (actorMember.role === CircleRole.CHILD && txType !== TransactionType.EXPENSE) {
      throw new ForbiddenException('Chế độ Két sắt: trẻ em chỉ được tạo giao dịch chi tiêu.');
    }

    const paidByMemberId =
      actorMember.role === CircleRole.CHILD ? actorMember.id : (dto.paidByMemberId ?? actorMember.id);

    const payer = await this.prisma.circleMember.findFirst({
      where: { id: paidByMemberId, circleId },
    });
    if (!payer) throw new BadRequestException('Thành viên chi tiền không hợp lệ.');

    const category = dto.category?.trim() || suggestCategoryFromNote(dto.note);
    const occurredAt = dto.occurredAt ? new Date(dto.occurredAt) : new Date();

    const balanceDelta =
      txType === TransactionType.INCOME ||
      txType === TransactionType.ALLOWANCE_CREDIT ||
      txType === TransactionType.CHORE_REWARD
        ? dto.amount
        : -dto.amount;

    const [tx, updatedPool] = await this.prisma.$transaction([
      this.prisma.transaction.create({
        data: {
          circleId,
          poolId: pool.id,
          paidByMemberId: payer.id,
          recordedByMemberId: actorMember.id,
          type: txType,
          amount: dto.amount,
          category,
          note: dto.note?.trim() || null,
          proofUrl: dto.proofUrl ?? null,
          occurredAt,
        },
        include: {
          pool: { select: { id: true, name: true, type: true } },
          paidByMember: { select: { id: true, displayName: true, role: true } },
        },
      }),
      this.prisma.pool.update({
        where: { id: pool.id },
        data: { balance: { increment: balanceDelta } },
      }),
    ]);

    await this.redis.delByPrefix(`stats:${circleId}:`);

    if (txType === TransactionType.EXPENSE && payer.role === CircleRole.CHILD) {
      await this.notifications.notifyParentsInCircle({
        circleId,
        type: NotificationType.CHILD_EXPENSE,
        title: `${payer.displayName} vừa chi ${formatVnd(dto.amount)}`,
        body: dto.note ? `Nội dung: ${dto.note} (${category})` : `Danh mục: ${category}`,
      });
    }

    if (txType === TransactionType.EXPENSE && updatedPool.monthlyLimit && updatedPool.monthlyLimit > 0) {
      const monthStart = new Date(occurredAt.getFullYear(), occurredAt.getMonth(), 1);
      const monthEnd = new Date(occurredAt.getFullYear(), occurredAt.getMonth() + 1, 1);
      const agg = await this.prisma.transaction.aggregate({
        where: {
          poolId: pool.id,
          type: TransactionType.EXPENSE,
          occurredAt: { gte: monthStart, lt: monthEnd },
        },
        _sum: { amount: true },
      });
      const spent = agg._sum.amount ?? 0;
      const ratio = spent / updatedPool.monthlyLimit;
      if (ratio >= 1) {
        await this.notifications.notifyParentsInCircle({
          circleId,
          type: NotificationType.BUDGET_EXCEEDED,
          title: `Vượt hạn mức quỹ ${pool.name}`,
          body: `Đã chi ${formatVnd(spent)} / ${formatVnd(updatedPool.monthlyLimit)} trong tháng.`,
        });
      } else if (ratio >= 0.8) {
        await this.notifications.notifyParentsInCircle({
          circleId,
          type: NotificationType.BUDGET_WARNING,
          title: `Quỹ ${pool.name} đạt ${Math.round(ratio * 100)}% hạn mức`,
          body: `Đã chi ${formatVnd(spent)} / ${formatVnd(updatedPool.monthlyLimit)} trong tháng.`,
        });
      }
    }

    return tx;
  }

  async list(
    circleId: string,
    actorMember: { id: string; role: string },
    query: { poolId?: string; limit?: number },
  ) {
    const limit = Math.min(query.limit ?? 50, 200);
    return this.prisma.transaction.findMany({
      where: {
        circleId,
        ...(query.poolId ? { poolId: query.poolId } : {}),
        ...(actorMember.role === CircleRole.CHILD ? { paidByMemberId: actorMember.id } : {}),
      },
      include: {
        pool: { select: { id: true, name: true, type: true } },
        paidByMember: { select: { id: true, displayName: true, role: true } },
      },
      orderBy: { occurredAt: 'desc' },
      take: limit,
    });
  }

  suggestCategory(note?: string) {
    return { category: suggestCategoryFromNote(note) };
  }
}
