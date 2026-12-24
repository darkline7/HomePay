import { Body, Controller, Get, Module, Param, Patch, Post, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { CircleRole } from '@homepay/shared';
import { CircleMemberGuard, CircleRoles } from '../common/circle-member.guard';
import {
  CirclesService,
  CreateCircleDto,
  JoinCircleDto,
  UpdateMemberRoleDto,
} from './circles.service';

@Controller('circles')
@UseGuards(AuthGuard('jwt'))
export class CirclesController {
  constructor(private readonly circlesService: CirclesService) {}

  @Post()
  create(@Request() req: { user: { userId: string } }, @Body() dto: CreateCircleDto) {
    return this.circlesService.createCircle(req.user.userId, dto);
  }

  @Get()
  list(@Request() req: { user: { userId: string } }) {
    return this.circlesService.listMyCircles(req.user.userId);
  }

  @Post('join')
  join(@Request() req: { user: { userId: string } }, @Body() dto: JoinCircleDto) {
    return this.circlesService.joinCircle(req.user.userId, dto);
  }

  @UseGuards(CircleMemberGuard)
  @Get(':circleId')
  getOne(
    @Param('circleId') circleId: string,
    @Request() req: { circleMember: { id: string; role: string } },
  ) {
    return this.circlesService.getCircleDetails(circleId, req.circleMember);
  }

  @UseGuards(CircleMemberGuard)
  @CircleRoles(CircleRole.OWNER, CircleRole.PARENT)
  @Patch(':circleId/members/:memberId/role')
  updateRole(
    @Param('circleId') circleId: string,
    @Param('memberId') memberId: string,
    @Body() dto: UpdateMemberRoleDto,
    @Request() req: { user: { userId: string } },
  ) {
    return this.circlesService.updateMemberRole(circleId, req.user.userId, memberId, dto);
  }
}

@Module({
  controllers: [CirclesController],
  providers: [CirclesService],
  exports: [CirclesService],
})
export class CirclesModule {}
