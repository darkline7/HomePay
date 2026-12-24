import { Body, Controller, Get, Module, Param, Post, Query, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { CircleMemberGuard } from '../common/circle-member.guard';
import { CreateTransactionDto, TransactionsService } from './transactions.service';

@Controller('circles/:circleId/transactions')
@UseGuards(AuthGuard('jwt'), CircleMemberGuard)
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Post()
  create(
    @Param('circleId') circleId: string,
    @Body() dto: CreateTransactionDto,
    @Request() req: { circleMember: { id: string; role: string; displayName: string } },
  ) {
    return this.transactionsService.create(circleId, req.circleMember, dto);
  }

  @Get()
  list(
    @Param('circleId') circleId: string,
    @Query('poolId') poolId: string | undefined,
    @Query('limit') limit: string | undefined,
    @Request() req: { circleMember: { id: string; role: string } },
  ) {
    return this.transactionsService.list(circleId, req.circleMember, {
      poolId,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('suggest-category')
  suggest(@Query('note') note?: string) {
    return this.transactionsService.suggestCategory(note);
  }
}

@Module({
  controllers: [TransactionsController],
  providers: [TransactionsService],
  exports: [TransactionsService],
})
export class TransactionsModule {}
