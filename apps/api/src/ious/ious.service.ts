import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { AuditAction, CircleRole, NetDebtSummary, NotificationType, formatVnd } from '@homepay/shared';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.module';
import { NotificationsService } from '../notifications/notifications.module';

export class SplitParticipantDto {
  @IsString()
  memberId: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  ratioPercent?: number;
}

export class CreateIouDto {
  @IsString()
  @MinLength(2)
  title: string;

  @IsNumber()
  @Min(1000)
  totalAmount: number;

  @IsOptional()
  @IsString()
  paidByMemberId?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SplitParticipantDto)
  participants: SplitParticipantDto[];
}

@Injectable()
export class IousService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async listAndSummarize(circleId: string, role: string) {
    if (role === CircleRole.CHILD) {
      throw new ForbiddenException('Chế độ Két sắt: trẻ em không tham gia chia chi nợ nội bộ.');
    }

    const ious = await this.prisma.iOU.findMany({
      where: { circleId },
      include: {
        paidByMember: { select: { id: true, displayName: true } },
        splits: { include: { member: { select: { id: true, displayName: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const pairMap = new Map<
      string,
      { fromId: string; fromName: string; toId: string; toName: string; amount: number }
    >();

    for (const iou of ious) {
      for (const split of iou.splits) {
        if (split.settled || split.memberId === iou.paidByMemberId) continue;
        const a = split.memberId;
        const b = iou.paidByMemberId;
        const forwardKey = `${a}->${b}`;
        const reverseKey = `${b}->${a}`;

        if (pairMap.has(reverseKey)) {
          const rev = pairMap.get(reverseKey)!;
          if (rev.amount > split.shareAmount) {
            rev.amount -= split.shareAmount;
          } else if (rev.amount < split.shareAmount) {
            const diff = split.shareAmount - rev.amount;
            pairMap.delete(reverseKey);
            pairMap.set(forwardKey, {
              fromId: a,
              fromName: split.member.displayName,
              toId: b,
              toName: iou.paidByMember.displayName,
              amount: diff,
            });
          } else {
            pairMap.delete(reverseKey);
          }
        } else {
          const existing = pairMap.get(forwardKey);
          if (existing) {
            existing.amount += split.shareAmount;
          } else {
            pairMap.set(forwardKey, {
              fromId: a,
              fromName: split.member.displayName,
              toId: b,
              toName: iou.paidByMember.displayName,
              amount: split.shareAmount,
            });
          }
        }
      }
    }

    const netBalances: NetDebtSummary[] = Array.from(pairMap.values())
      .filter((x) => x.amount > 0)
      .map((x) => ({
        fromMemberId: x.fromId,
        fromMemberName: x.fromName,
        toMemberId: x.toId,
        toMemberName: x.toName,
        amount: Math.round(x.amount),
      }));

    return { ious, netBalances };
  }

  async create(circleId: string, actorMember: { id: string; role: string }, dto: CreateIouDto) {
    if (actorMember.role === CircleRole.CHILD) {
      throw new ForbiddenException('Chế độ Két sắt: trẻ em không tạo khoản chia chi.');
    }

    const paidByMemberId = dto.paidByMemberId || actorMember.id;

    const participantIds = dto.participants.map((p) => p.memberId);
    if (new Set(participantIds).size !== participantIds.length) {
      throw new BadRequestException('Không được trùng người tham gia chia chi.');
    }

    const requiredMemberIds = [...new Set([paidByMemberId, ...participantIds])];
    const circleMembers = await this.prisma.circleMember.findMany({
      where: { circleId, id: { in: requiredMemberIds } },
      select: { id: true },
    });
    const validIds = new Set(circleMembers.map((m) => m.id));
    for (const id of requiredMemberIds) {
      if (!validIds.has(id)) {
        throw new BadRequestException('Có thành viên không thuộc vòng tròn này.');
      }
    }

    const hasCustomRatios = dto.participants.some((p) => p.ratioPercent !== undefined);

    let splitsData: Array<{ memberId: string; ratioPercent: number; shareAmount: number }>;

    if (hasCustomRatios) {
      const totalRatio = dto.participants.reduce((acc, p) => acc + (p.ratioPercent ?? 0), 0);
      if (Math.abs(totalRatio - 100) > 0.1) {
        throw new BadRequestException('Tổng tỷ lệ chia phải bằng 100%.');
      }
      splitsData = dto.participants.map((p) => {
        const ratio = p.ratioPercent ?? 0;
        return {
          memberId: p.memberId,
          ratioPercent: ratio,
          shareAmount: Math.round((dto.totalAmount * ratio) / 100),
        };
      });
      const diff = dto.totalAmount - splitsData.reduce((acc, s) => acc + s.shareAmount, 0);
      splitsData[splitsData.length - 1].shareAmount += diff;
    } else {
      const equalRatio = Math.round((100 / dto.participants.length) * 100) / 100;
      const baseAmount = Math.floor(dto.totalAmount / dto.participants.length);
      const remainder = dto.totalAmount - baseAmount * dto.participants.length;
      splitsData = dto.participants.map((p, index) => ({
        memberId: p.memberId,
        ratioPercent: equalRatio,
        shareAmount: baseAmount + (index < remainder ? 1 : 0),
      }));
    }

    return this.prisma.iOU.create({
      data: {
        circleId,
        title: dto.title.trim(),
        totalAmount: dto.totalAmount,
        paidByMemberId,
        splits: {
          create: splitsData.map((s) => ({
            memberId: s.memberId,
            ratioPercent: s.ratioPercent,
            shareAmount: s.shareAmount,
            settled: s.memberId === paidByMemberId,
            settledAt: s.memberId === paidByMemberId ? new Date() : null,
          })),
        },
      },
      include: { splits: true },
    });
  }

  async settleSplit(
    circleId: string,
    splitId: string,
    actorUserId: string,
    actorMember: { id: string; role: string },
  ) {
    if (actorMember.role === CircleRole.CHILD) {
      throw new ForbiddenException('Chế độ Két sắt: trẻ em không được tất toán nợ nội bộ.');
    }

    const split = await this.prisma.iOUSplit.findUnique({
      where: { id: splitId },
      include: {
        iou: { include: { paidByMember: true } },
        member: true,
      },
    });
    if (!split || split.iou.circleId !== circleId) {
      throw new NotFoundException('Không tìm thấy khoản nợ nội bộ.');
    }

    const isPayer = split.iou.paidByMemberId === actorMember.id;
    const isDebtor = split.memberId === actorMember.id;
    if (!isPayer && !isDebtor) {
      throw new ForbiddenException('Chỉ người trả hộ hoặc người nợ mới được tất toán khoản này.');
    }

    if (split.settled) {
      return split;
    }

    const settleOp = await this.prisma.iOUSplit.updateMany({
      where: { id: splitId, settled: false },
      data: { settled: true, settledAt: new Date() },
    });
    if (settleOp.count === 0) {
      const latest = await this.prisma.iOUSplit.findUnique({ where: { id: splitId } });
      return latest ?? split;
    }

    const updated = await this.prisma.iOUSplit.findUnique({ where: { id: splitId } });

    await this.notifications.notifyUser({
      circleId,
      userId: split.iou.paidByMember.userId,
      type: NotificationType.IOU_SETTLED,
      title: `${split.member.displayName} đã tất toán ${formatVnd(split.shareAmount)}`,
      body: `Khoản chia chi: ${split.iou.title}`,
    });

    await this.auditService.log({
      circleId,
      userId: actorUserId,
      action: AuditAction.SETTLE_IOU,
      entity: 'IOUSplit',
      entityId: splitId,
      metadata: { iouId: split.iouId, shareAmount: split.shareAmount },
    });

    return updated;
  }
}
