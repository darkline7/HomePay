import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomInt } from 'crypto';
import { IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { AuditAction, CircleRole, PoolType } from '@homepay/shared';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.module';
import { RedisService } from '../redis/redis.module';
import { enforceRateLimit } from '../common/rate-limit';

export class CreateCircleDto {
  @IsString()
  @MinLength(2)
  name: string;

  @IsOptional()
  @IsString()
  displayName?: string;
}

export class JoinCircleDto {
  @IsString()
  inviteCode: string;

  @IsOptional()
  @IsString()
  displayName?: string;
}

export class UpdateMemberRoleDto {
  @IsEnum(CircleRole)
  role: CircleRole;
}

function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'FPC-';
  for (let i = 0; i < 6; i++) {
    code += chars[randomInt(chars.length)];
  }
  return code;
}

@Injectable()
export class CirclesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly redis: RedisService,
  ) {}

  async createCircle(userId: string, dto: CreateCircleDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Không tìm thấy người dùng.');

    const circle = await this.prisma.circle.create({
      data: {
        name: dto.name.trim(),
        inviteCode: generateInviteCode(),
        currency: 'VND',
        members: {
          create: {
            userId,
            role: CircleRole.OWNER,
            displayName: dto.displayName?.trim() || user.fullName,
          },
        },
        pools: {
          create: [
            { name: 'Quỹ sinh hoạt chung', type: PoolType.LIVING, balance: 0, monthlyLimit: 12000000 },
            { name: 'Quỹ học tập & Con cái', type: PoolType.EDUCATION, balance: 0, monthlyLimit: 4000000 },
          ],
        },
      },
      include: { members: true, pools: true },
    });

    await this.auditService.log({
      circleId: circle.id,
      userId,
      action: AuditAction.CREATE_CIRCLE,
      entity: 'Circle',
      entityId: circle.id,
      metadata: { name: circle.name },
    });

    return { ...circle, myRole: CircleRole.OWNER };
  }

  async listMyCircles(userId: string) {
    const memberships = await this.prisma.circleMember.findMany({
      where: { userId },
      include: {
        circle: { include: { members: { orderBy: { joinedAt: 'asc' } } } },
      },
    });

    return memberships.map((m) => ({
      ...m.circle,
      myRole: m.role,
      myMemberId: m.id,
      members:
        m.role === CircleRole.CHILD
          ? m.circle.members.filter((mem) => mem.id === m.id || mem.role !== CircleRole.CHILD)
          : m.circle.members,
    }));
  }

  async joinCircle(userId: string, dto: JoinCircleDto) {
    await enforceRateLimit(this.redis, `rl:circles:join:${userId}`, 10, 3600);

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Không tìm thấy người dùng.');

    const circle = await this.prisma.circle.findUnique({
      where: { inviteCode: dto.inviteCode.trim().toUpperCase() },
    });
    if (!circle) throw new NotFoundException('Mã mời vòng tròn không tồn tại.');

    const existing = await this.prisma.circleMember.findUnique({
      where: { circleId_userId: { circleId: circle.id, userId } },
    });
    if (existing) throw new ConflictException('Bạn đã là thành viên của vòng tròn này.');

    const assignedRole =
      user.age !== null && user.age < 18 ? CircleRole.CHILD : CircleRole.MEMBER;

    const member = await this.prisma.circleMember.create({
      data: {
        circleId: circle.id,
        userId,
        role: assignedRole,
        displayName: dto.displayName?.trim() || user.fullName,
      },
    });

    if (assignedRole === CircleRole.CHILD) {
      await this.prisma.pool.create({
        data: {
          circleId: circle.id,
          name: `Két sắt của ${member.displayName}`,
          type: PoolType.ALLOWANCE,
          balance: 0,
          ownerMemberId: member.id,
        },
      });
    }

    await this.auditService.log({
      circleId: circle.id,
      userId,
      action: AuditAction.JOIN_CIRCLE,
      entity: 'CircleMember',
      entityId: member.id,
      metadata: { role: assignedRole },
    });

    return { circle, member };
  }

  async getCircleDetails(circleId: string, currentMember: { id: string; role: string }) {
    const circle = await this.prisma.circle.findUnique({
      where: { id: circleId },
      include: { members: { orderBy: { joinedAt: 'asc' } } },
    });
    if (!circle) throw new NotFoundException('Không tìm thấy vòng tròn.');

    return {
      ...circle,
      myRole: currentMember.role,
      myMemberId: currentMember.id,
      inviteQrPayload: `homepay://join?code=${circle.inviteCode}`,
    };
  }

  async updateMemberRole(
    circleId: string,
    actorUserId: string,
    targetMemberId: string,
    dto: UpdateMemberRoleDto,
  ) {
    const target = await this.prisma.circleMember.findFirst({
      where: { id: targetMemberId, circleId },
    });
    if (!target) throw new NotFoundException('Thành viên không tồn tại trong vòng tròn.');

    if (target.role === CircleRole.OWNER && dto.role !== CircleRole.OWNER) {
      throw new BadRequestException('Không thể hạ quyền Chủ vòng tròn duy nhất.');
    }
    if (dto.role === CircleRole.OWNER) {
      throw new ForbiddenException('Không thể tự cấp quyền Chủ vòng tròn.');
    }

    const updated = await this.prisma.circleMember.update({
      where: { id: targetMemberId },
      data: { role: dto.role },
    });

    if (dto.role === CircleRole.CHILD) {
      const existingWallet = await this.prisma.pool.findFirst({
        where: { circleId, ownerMemberId: targetMemberId, type: PoolType.ALLOWANCE },
      });
      if (!existingWallet) {
        await this.prisma.pool.create({
          data: {
            circleId,
            name: `Két sắt của ${target.displayName}`,
            type: PoolType.ALLOWANCE,
            balance: 0,
            ownerMemberId: targetMemberId,
          },
        });
      }
    }

    await this.auditService.log({
      circleId,
      userId: actorUserId,
      action: AuditAction.CHANGE_ROLE,
      entity: 'CircleMember',
      entityId: targetMemberId,
      metadata: { fromRole: target.role, toRole: dto.role },
    });

    return updated;
  }
}
