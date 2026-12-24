import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { IsBoolean, IsNumber, IsOptional, IsString, Min, MinLength } from 'class-validator';
import {
  AuditAction,
  ChoreStatus,
  CircleRole,
  NotificationType,
  PoolType,
  TransactionType,
  formatVnd,
} from '@homepay/shared';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.module';
import { NotificationsService } from '../notifications/notifications.module';

export class CreateChoreDto {
  @IsString()
  @MinLength(2)
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsNumber()
  @Min(1000)
  rewardAmount: number;

  @IsString()
  assignedToMemberId: string;
}

export class SubmitChoreDto {
  @IsOptional()
  @IsString()
  proofNote?: string;

  @IsOptional()
  @IsString()
  proofImageUrl?: string;
}

export class ReviewChoreDto {
  @IsBoolean()
  approved: boolean;
}

@Injectable()
export class ChoresService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(circleId: string, actorMember: { id: string; role: string }) {
    return this.prisma.chore.findMany({
      where: {
        circleId,
        ...(actorMember.role === CircleRole.CHILD ? { assignedToMemberId: actorMember.id } : {}),
      },
      include: {
        assignedToMember: { select: { id: true, displayName: true } },
        createdByMember: { select: { id: true, displayName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(circleId: string, creatorMemberId: string, dto: CreateChoreDto) {
    const assignee = await this.prisma.circleMember.findFirst({
      where: { id: dto.assignedToMemberId, circleId },
    });
    if (!assignee) throw new NotFoundException('Không tìm thấy thành viên được giao việc.');

    return this.prisma.chore.create({
      data: {
        circleId,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        rewardAmount: dto.rewardAmount,
        assignedToMemberId: assignee.id,
        createdByMemberId: creatorMemberId,
        status: ChoreStatus.OPEN,
      },
    });
  }

  async submit(
    circleId: string,
    choreId: string,
    actorMember: { id: string; displayName: string },
    dto: SubmitChoreDto,
  ) {
    const chore = await this.prisma.chore.findFirst({ where: { id: choreId, circleId } });
    if (!chore) throw new NotFoundException('Không tìm thấy nhiệm vụ.');
    if (chore.assignedToMemberId !== actorMember.id) {
      throw new ForbiddenException('Chỉ người được giao nhiệm vụ mới có thể nộp minh chứng.');
    }
    if (chore.status !== ChoreStatus.OPEN && chore.status !== ChoreStatus.REJECTED) {
      throw new BadRequestException('Nhiệm vụ đã được nộp hoặc đã duyệt.');
    }

    const updated = await this.prisma.chore.update({
      where: { id: choreId },
      data: {
        status: ChoreStatus.SUBMITTED,
        proofNote: dto.proofNote?.trim() || null,
        proofImageUrl: dto.proofImageUrl ?? null,
      },
    });

    await this.notifications.notifyParentsInCircle({
      circleId,
      type: NotificationType.CHORE_SUBMITTED,
      title: `${actorMember.displayName} đã hoàn thành: ${chore.title}`,
      body: `Phần thưởng chờ duyệt: ${formatVnd(chore.rewardAmount)}`,
    });

    return updated;
  }

  async review(
    circleId: string,
    choreId: string,
    reviewerUserId: string,
    reviewerMemberId: string,
    dto: ReviewChoreDto,
  ) {
    const chore = await this.prisma.chore.findFirst({
      where: { id: choreId, circleId },
      include: { assignedToMember: true },
    });
    if (!chore) throw new NotFoundException('Không tìm thấy nhiệm vụ.');
    if (chore.status !== ChoreStatus.SUBMITTED) {
      throw new BadRequestException('Nhiệm vụ chưa ở trạng thái chờ duyệt.');
    }

    if (!dto.approved) {
      const rejected = await this.prisma.chore.update({
        where: { id: choreId },
        data: {
          status: ChoreStatus.REJECTED,
          reviewedByMemberId: reviewerMemberId,
          reviewedAt: new Date(),
        },
      });
      await this.notifications.notifyUser({
        circleId,
        userId: chore.assignedToMember.userId,
        type: NotificationType.CHORE_REJECTED,
        title: `Nhiệm vụ "${chore.title}" cần làm lại`,
        body: 'Phụ huynh chưa duyệt minh chứng, con kiểm tra lại nhé.',
      });
      await this.auditService.log({
        circleId,
        userId: reviewerUserId,
        action: AuditAction.REJECT_CHORE,
        entity: 'Chore',
        entityId: choreId,
      });
      return rejected;
    }

    let childPool = await this.prisma.pool.findFirst({
      where: { circleId, ownerMemberId: chore.assignedToMemberId, type: PoolType.ALLOWANCE },
    });
    if (!childPool) {
      childPool = await this.prisma.pool.create({
        data: {
          circleId,
          name: `Két sắt của ${chore.assignedToMember.displayName}`,
          type: PoolType.ALLOWANCE,
          balance: 0,
          ownerMemberId: chore.assignedToMemberId,
        },
      });
    }

    const [approvedChore] = await this.prisma.$transaction([
      this.prisma.chore.update({
        where: { id: choreId },
        data: {
          status: ChoreStatus.APPROVED,
          reviewedByMemberId: reviewerMemberId,
          reviewedAt: new Date(),
        },
      }),
      this.prisma.pool.update({
        where: { id: childPool.id },
        data: { balance: { increment: chore.rewardAmount } },
      }),
      this.prisma.transaction.create({
        data: {
          circleId,
          poolId: childPool.id,
          paidByMemberId: chore.assignedToMemberId,
          recordedByMemberId: reviewerMemberId,
          type: TransactionType.CHORE_REWARD,
          amount: chore.rewardAmount,
          category: 'savings',
          note: `Thưởng nhiệm vụ: ${chore.title}`,
        },
      }),
    ]);

    await this.notifications.notifyUser({
      circleId,
      userId: chore.assignedToMember.userId,
      type: NotificationType.CHORE_APPROVED,
      title: `Nhận thưởng ${formatVnd(chore.rewardAmount)}!`,
      body: `Nhiệm vụ "${chore.title}" đã được duyệt.`,
    });

    await this.auditService.log({
      circleId,
      userId: reviewerUserId,
      action: AuditAction.APPROVE_CHORE,
      entity: 'Chore',
      entityId: choreId,
      metadata: { rewardAmount: chore.rewardAmount, assigneeId: chore.assignedToMemberId },
    });

    return approvedChore;
  }
}
