import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { IsEnum, IsNumber, IsOptional, IsString, Min, MinLength } from 'class-validator';
import { AuditAction, CircleRole, PoolType, TransactionType } from '@homepay/shared';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.module';
import { CircleMemberGuard, CircleRoles } from '../common/circle-member.guard';

export class CreatePoolDto {
  @IsString()
  @MinLength(2)
  name: string;

  @IsEnum(PoolType)
  type: PoolType;

  @IsOptional()
  @IsNumber()
  @Min(0)
  initialBalance?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyLimit?: number;

  @IsOptional()
  @IsString()
  ownerMemberId?: string;
}

export class UpsertCategoryBudgetDto {
  @IsString()
  category: string;

  @IsNumber()
  @Min(0)
  monthlyLimit: number;

  @IsOptional()
  @IsString()
  monthKey?: string;
}

function getMonthKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

@Injectable()
export class PoolsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listPools(circleId: string, currentMember: { id: string; role: string }) {
    // Vault Mode (Chế độ Két sắt): CHILD only sees their own allowance pool
    const whereClause =
      currentMember.role === CircleRole.CHILD
        ? { circleId, ownerMemberId: currentMember.id }
        : { circleId };

    const pools = await this.prisma.pool.findMany({
      where: whereClause,
      orderBy: { createdAt: 'asc' },
    });

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);

    const expenses = await this.prisma.transaction.groupBy({
      by: ['poolId'],
      where: {
        circleId,
        type: TransactionType.EXPENSE,
        occurredAt: { gte: monthStart, lt: monthEnd },
        ...(currentMember.role === CircleRole.CHILD ? { paidByMemberId: currentMember.id } : {}),
      },
      _sum: { amount: true },
    });

    const spentMap = new Map(expenses.map((e) => [e.poolId, e._sum.amount ?? 0]));

    return pools.map((pool) => {
      const spentThisMonth = spentMap.get(pool.id) ?? 0;
      const budgetUsagePercent =
        pool.monthlyLimit && pool.monthlyLimit > 0
          ? Math.round((spentThisMonth / pool.monthlyLimit) * 1000) / 10
          : null;
      return { ...pool, spentThisMonth, budgetUsagePercent };
    });
  }

  async createPool(circleId: string, actorUserId: string, dto: CreatePoolDto) {
    if (dto.ownerMemberId) {
      const member = await this.prisma.circleMember.findFirst({
        where: { id: dto.ownerMemberId, circleId },
      });
      if (!member) throw new NotFoundException('Thành viên sở hữu quỹ không tồn tại.');
    }

    const pool = await this.prisma.pool.create({
      data: {
        circleId,
        name: dto.name.trim(),
        type: dto.type,
        balance: dto.initialBalance ?? 0,
        monthlyLimit: dto.monthlyLimit ?? null,
        ownerMemberId: dto.ownerMemberId ?? null,
      },
    });

    await this.auditService.log({
      circleId,
      userId: actorUserId,
      action: AuditAction.CREATE_POOL,
      entity: 'Pool',
      entityId: pool.id,
      metadata: { name: pool.name, type: pool.type, monthlyLimit: pool.monthlyLimit },
    });

    return pool;
  }

  async upsertCategoryBudget(circleId: string, dto: UpsertCategoryBudgetDto) {
    const monthKey = dto.monthKey || getMonthKey();
    return this.prisma.categoryBudget.upsert({
      where: {
        circleId_category_monthKey: {
          circleId,
          category: dto.category,
          monthKey,
        },
      },
      update: { monthlyLimit: dto.monthlyLimit },
      create: {
        circleId,
        category: dto.category,
        monthlyLimit: dto.monthlyLimit,
        monthKey,
      },
    });
  }

  async listCategoryBudgets(circleId: string, role: string, monthKey?: string) {
    if (role === CircleRole.CHILD) {
      throw new ForbiddenException('Chế độ Két sắt: trẻ em không xem ngân sách chung của gia đình.');
    }
    const targetMonth = monthKey || getMonthKey();
    return this.prisma.categoryBudget.findMany({
      where: { circleId, monthKey: targetMonth },
      orderBy: { category: 'asc' },
    });
  }
}

@Controller('circles/:circleId')
@UseGuards(AuthGuard('jwt'), CircleMemberGuard)
export class PoolsController {
  constructor(private readonly poolsService: PoolsService) {}

  @Get('pools')
  listPools(
    @Param('circleId') circleId: string,
    @Request() req: { circleMember: { id: string; role: string } },
  ) {
    return this.poolsService.listPools(circleId, req.circleMember);
  }

  @Post('pools')
  @CircleRoles(CircleRole.OWNER, CircleRole.PARENT)
  createPool(
    @Param('circleId') circleId: string,
    @Body() dto: CreatePoolDto,
    @Request() req: { user: { userId: string } },
  ) {
    return this.poolsService.createPool(circleId, req.user.userId, dto);
  }

  @Get('budgets')
  listBudgets(
    @Param('circleId') circleId: string,
    @Query('monthKey') monthKey: string | undefined,
    @Request() req: { circleMember: { role: string } },
  ) {
    return this.poolsService.listCategoryBudgets(circleId, req.circleMember.role, monthKey);
  }

  @Put('budgets')
  @CircleRoles(CircleRole.OWNER, CircleRole.PARENT)
  upsertBudget(@Param('circleId') circleId: string, @Body() dto: UpsertCategoryBudgetDto) {
    return this.poolsService.upsertCategoryBudget(circleId, dto);
  }
}

@Module({
  controllers: [PoolsController],
  providers: [PoolsService],
  exports: [PoolsService],
})
export class PoolsModule {}
