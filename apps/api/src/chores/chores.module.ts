import { Body, Controller, Get, Module, Param, Post, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { CircleRole } from '@homepay/shared';
import { CircleMemberGuard, CircleRoles } from '../common/circle-member.guard';
import { ChoresService, CreateChoreDto, ReviewChoreDto, SubmitChoreDto } from './chores.service';

@Controller('circles/:circleId/chores')
@UseGuards(AuthGuard('jwt'), CircleMemberGuard)
export class ChoresController {
  constructor(private readonly choresService: ChoresService) {}

  @Get()
  list(
    @Param('circleId') circleId: string,
    @Request() req: { circleMember: { id: string; role: string } },
  ) {
    return this.choresService.list(circleId, req.circleMember);
  }

  @Post()
  @CircleRoles(CircleRole.OWNER, CircleRole.PARENT)
  create(
    @Param('circleId') circleId: string,
    @Body() dto: CreateChoreDto,
    @Request() req: { circleMember: { id: string } },
  ) {
    return this.choresService.create(circleId, req.circleMember.id, dto);
  }

  @Post(':choreId/submit')
  submit(
    @Param('circleId') circleId: string,
    @Param('choreId') choreId: string,
    @Body() dto: SubmitChoreDto,
    @Request() req: { circleMember: { id: string; displayName: string } },
  ) {
    return this.choresService.submit(circleId, choreId, req.circleMember, dto);
  }

  @Post(':choreId/review')
  @CircleRoles(CircleRole.OWNER, CircleRole.PARENT)
  review(
    @Param('circleId') circleId: string,
    @Param('choreId') choreId: string,
    @Body() dto: ReviewChoreDto,
    @Request() req: { user: { userId: string }; circleMember: { id: string } },
  ) {
    return this.choresService.review(
      circleId,
      choreId,
      req.user.userId,
      req.circleMember.id,
      dto,
    );
  }
}

@Module({
  controllers: [ChoresController],
  providers: [ChoresService],
  exports: [ChoresService],
})
export class ChoresModule {}
