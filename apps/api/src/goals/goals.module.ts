import { Body, Controller, Get, Module, Param, Post, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { CircleRole } from '@homepay/shared';
import { CircleMemberGuard, CircleRoles } from '../common/circle-member.guard';
import { CreateGoalDto, DepositGoalDto, GoalsService } from './goals.service';

@Controller('circles/:circleId/goals')
@UseGuards(AuthGuard('jwt'), CircleMemberGuard)
export class GoalsController {
  constructor(private readonly goalsService: GoalsService) {}

  @Get()
  list(
    @Param('circleId') circleId: string,
    @Request() req: { circleMember: { id: string; role: string } },
  ) {
    return this.goalsService.list(circleId, req.circleMember);
  }

  @Post()
  create(
    @Param('circleId') circleId: string,
    @Body() dto: CreateGoalDto,
    @Request() req: { circleMember: { id: string; role: string } },
  ) {
    return this.goalsService.create(circleId, req.circleMember, dto);
  }

  @Post(':goalId/deposit')
  deposit(
    @Param('circleId') circleId: string,
    @Param('goalId') goalId: string,
    @Body() dto: DepositGoalDto,
    @Request() req: { circleMember: { id: string; role: string; displayName: string } },
  ) {
    return this.goalsService.deposit(circleId, goalId, req.circleMember, dto);
  }

  @Post(':goalId/grant-bonus')
  @CircleRoles(CircleRole.OWNER, CircleRole.PARENT)
  grantBonus(
    @Param('circleId') circleId: string,
    @Param('goalId') goalId: string,
    @Request() req: { user: { userId: string } },
  ) {
    return this.goalsService.grantBonusInterest(circleId, goalId, req.user.userId);
  }
}

@Module({
  controllers: [GoalsController],
  providers: [GoalsService],
  exports: [GoalsService],
})
export class GoalsModule {}
