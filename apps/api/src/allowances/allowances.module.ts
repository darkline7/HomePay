import { Body, Controller, Get, Module, Param, Post, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { CircleRole } from '@homepay/shared';
import { CircleMemberGuard, CircleRoles } from '../common/circle-member.guard';
import { AllowancesService, CreateAllowanceDto } from './allowances.service';

@Controller('circles/:circleId/allowances')
@UseGuards(AuthGuard('jwt'), CircleMemberGuard)
export class AllowancesController {
  constructor(private readonly allowancesService: AllowancesService) {}

  @Get()
  list(
    @Param('circleId') circleId: string,
    @Request() req: { circleMember: { id: string; role: string } },
  ) {
    return this.allowancesService.list(circleId, req.circleMember);
  }

  @Post()
  @CircleRoles(CircleRole.OWNER, CircleRole.PARENT)
  create(@Param('circleId') circleId: string, @Body() dto: CreateAllowanceDto) {
    return this.allowancesService.create(circleId, dto);
  }

  @Post(':allowanceId/pay')
  @CircleRoles(CircleRole.OWNER, CircleRole.PARENT)
  payNow(
    @Param('circleId') circleId: string,
    @Param('allowanceId') allowanceId: string,
    @Request() req: { user: { userId: string }; circleMember: { id: string } },
  ) {
    return this.allowancesService.payNow(circleId, allowanceId, req.user.userId, req.circleMember.id);
  }
}

@Module({
  controllers: [AllowancesController],
  providers: [AllowancesService],
  exports: [AllowancesService],
})
export class AllowancesModule {}
