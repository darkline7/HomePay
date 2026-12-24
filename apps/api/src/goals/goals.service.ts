import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { IsNumber, IsOptional, IsString, Max, Min, MinLength } from 'class-validator';
import {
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

export class CreateGoalDto {
  @IsString()
  @MinLength(2)
  title: string;

  @IsNumber()
  @Min(10000)
  targetAmount: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(50)
  bonusRatePercent?: number;

  @IsOptional()
  @IsString()
  memberId?: string;
}

export class DepositGoalDto {
  @IsNumber()
  @Min(1000)
  amount: number;

  @IsOptional()
  @IsString()
  poolId?: string;
}

@Injectable()
export class GoalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(circleId: string, actorMember: { id: string; role: string }) {
    return this.prisma.goal.findMany({
      where: {
        circleId,
        ...(actorMember.role === CircleRole.CHILD ? { memberId: actorMember.id } : {}),
      },
      include: {
        member: { select: { id: true, displayName: true, role: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(circleId: string, actorMember: { id: string; role: string }, dto: CreateGoalDto) {
    const memberId =
      actorMember.role === CircleRole.CHILD ? actorMember.id : (dto.memberId ?? actorMember.id);
    const bonusRate = actorMember.role === CircleRole.CHILD ? 0 : (dto.bonusRatePercent ?? 0);

    return this.prisma.goal.create({
      data: {
        circleId,
        memberId,
        title: dto.title.trim(),
        targetAmount: dto.targetAmount,
        bonusRatePercent: bonusRate,
      },
    });
  }

  async deposit(
    circleId: string,
    goalId: string,
    actorMember: { id: string; role: string; displayName: string },
    dto: DepositGoalDto,
  ) {
    const goal = await this.prisma.goal.findFirst({
      where: { id: goalId, circleId },
      include: { member: true },
    });
    if (!goal) throw new NotFoundException('Không tìm thấy mục tiêu tiết kiệm.');

    if (actorMember.role === CircleRole.CHILD && goal.memberId !== actorMember.id) {
      throw new ForbiddenException('Chế độ Két sắt: con chỉ nạp vào mục tiêu của mình.');
    }

    const sourcePool = dto.poolId
      ? await this.prisma.pool.findFirst({ where: { id: dto.poolId, circleId } })
      : await this.prisma.pool.findFirst({
          where: { circleId, ownerMemberId: goal.memberId, type: PoolType.ALLOWANCE },
        });

    if (!sourcePool) throw new NotFoundException('Không tìm thấy ví/quỹ nguồn để nạp mục tiêu.');
    if (sourcePool.balance < dto.amount) {
      throw new BadRequestException('Số dư ví không đủ để nạp vào mục tiêu.');
    }

    const nextAmount = goal.currentAmount + dto.amount;
    const completed = nextAmount >= goal.targetAmount;

    const [updatedGoal] = await this.prisma.$transaction([
      this.prisma.goal.update({
        where: { id: goal.id },
        data: { currentAmount: nextAmount, completed },
      }),
      this.prisma.pool.update({
        where: { id: sourcePool.id },
        data: { balance: { decrement: dto.amount } },
      }),
      this.prisma.transaction.create({
        data: {
          circleId,
          poolId: sourcePool.id,
          paidByMemberId: goal.memberId,
          recordedByMemberId: actorMember.id,
          type: TransactionType.GOAL_DEPOSIT,
          amount: dto.amount,
          category: 'savings',
          note: `Tiết kiệm cho mục tiêu: ${goal.title}`,
        },
      }),
    ]);

    if (completed && !goal.completed) {
      await this.notifications.notifyParentsInCircle({
        circleId,
        type: NotificationType.GOAL_ACHIEVED,
        title: `${goal.member.displayName} đã hoàn thành mục tiêu "${goal.title}"!`,
        body: `Đã tiết kiệm đủ ${formatVnd(goal.targetAmount)}.`,
      });
    }

    return updatedGoal;
  }

  async grantBonusInterest(circleId: string, goalId: string, actorUserId: string) {
    const goal = await this.prisma.goal.findFirst({
      where: { id: goalId, circleId },
      include: { member: true },
    });
    if (!goal) throw new NotFoundException('Không tìm thấy mục tiêu.');
    if (goal.bonusRatePercent <= 0 || goal.currentAmount <= 0) {
      throw new BadRequestException('Mục tiêu chưa có lãi suất thưởng hoặc số dư bằng 0.');
    }

    const bonusAmount = Math.round((goal.currentAmount * goal.bonusRatePercent) / 100);
    const nextAmount = goal.currentAmount + bonusAmount;
    const completed = nextAmount >= goal.targetAmount;

    const updated = await this.prisma.goal.update({
      where: { id: goal.id },
      data: { currentAmount: nextAmount, completed },
    });

    await this.notifications.notifyUser({
      circleId,
      userId: goal.member.userId,
      type: NotificationType.GOAL_ACHIEVED,
      title: `Nhận lãi thưởng ${formatVnd(bonusAmount)}!`,
      body: `Phụ huynh thưởng ${goal.bonusRatePercent}% cho mục tiêu "${goal.title}".`,
    });

    await this.auditService.log({
      circleId,
      userId: actorUserId,
      action: AuditAction.GRANT_GOAL_BONUS,
      entity: 'Goal',
      entityId: goal.id,
      metadata: { bonusAmount, bonusRatePercent: goal.bonusRatePercent },
    });

    return { goal: updated, bonusAmount };
  }
}
