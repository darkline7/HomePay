import { Controller, Get, Global, Injectable, Module, Param, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AuditAction, CircleRole } from '@homepay/shared';
import { PrismaService } from '../prisma/prisma.module';
import { CircleMemberGuard, CircleRoles } from '../common/circle-member.guard';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(params: {
    circleId?: string | null;
    userId?: string | null;
    action: AuditAction | string;
    entity: string;
    entityId?: string | null;
    metadata?: Record<string, unknown>;
  }) {
    return this.prisma.auditLog.create({
      data: {
        circleId: params.circleId ?? null,
        userId: params.userId ?? null,
        action: params.action,
        entity: params.entity,
        entityId: params.entityId ?? null,
        metadata: (params.metadata as object) ?? undefined,
      },
    });
  }

  async listByCircle(circleId: string, limit = 50) {
    return this.prisma.auditLog.findMany({
      where: { circleId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }
}

@Controller('circles/:circleId/audit-logs')
@UseGuards(AuthGuard('jwt'), CircleMemberGuard)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @CircleRoles(CircleRole.OWNER, CircleRole.PARENT)
  list(@Param('circleId') circleId: string, @Request() _req: unknown) {
    return this.auditService.listByCircle(circleId);
  }
}

@Global()
@Module({
  controllers: [AuditController],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
