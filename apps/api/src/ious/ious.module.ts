import { Body, Controller, Get, Module, Param, Post, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { CircleMemberGuard } from '../common/circle-member.guard';
import { CreateIouDto, IousService } from './ious.service';

@Controller('circles/:circleId/ious')
@UseGuards(AuthGuard('jwt'), CircleMemberGuard)
export class IousController {
  constructor(private readonly iousService: IousService) {}

  @Get()
  list(@Param('circleId') circleId: string, @Request() req: { circleMember: { role: string } }) {
    return this.iousService.listAndSummarize(circleId, req.circleMember.role);
  }

  @Post()
  create(
    @Param('circleId') circleId: string,
    @Body() dto: CreateIouDto,
    @Request() req: { circleMember: { id: string; role: string } },
  ) {
    return this.iousService.create(circleId, req.circleMember, dto);
  }

  @Post('splits/:splitId/settle')
  settle(
    @Param('circleId') circleId: string,
    @Param('splitId') splitId: string,
    @Request() req: { user: { userId: string }; circleMember: { id: string; role: string } },
  ) {
    return this.iousService.settleSplit(circleId, splitId, req.user.userId, req.circleMember);
  }
}

@Module({
  controllers: [IousController],
  providers: [IousService],
  exports: [IousService],
})
export class IousModule {}
