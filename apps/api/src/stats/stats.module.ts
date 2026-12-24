import { Controller, Get, Header, Module, Param, Query, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { CircleMemberGuard } from '../common/circle-member.guard';
import { StatsService } from './stats.service';

@Controller('circles/:circleId/stats')
@UseGuards(AuthGuard('jwt'), CircleMemberGuard)
export class StatsController {
  constructor(private readonly statsService: StatsService) {}

  @Get('dashboard')
  getDashboard(
    @Param('circleId') circleId: string,
    @Query('month') month: string | undefined,
    @Request() req: { circleMember: { id: string; role: string } },
  ) {
    return this.statsService.getFiveSecondDashboard(circleId, req.circleMember, month);
  }

  @Get('export.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  exportCsv(
    @Param('circleId') circleId: string,
    @Query('month') month: string | undefined,
    @Request() req: { circleMember: { id: string; role: string } },
  ) {
    return this.statsService.exportMonthlyCsv(circleId, req.circleMember, month);
  }
}

@Module({
  controllers: [StatsController],
  providers: [StatsService],
  exports: [StatsService],
})
export class StatsModule {}
