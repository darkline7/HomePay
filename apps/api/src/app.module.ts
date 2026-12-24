import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { CommonModule } from './common/circle-member.guard';
import { AuditModule } from './audit/audit.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AuthModule } from './auth/auth.module';
import { CirclesModule } from './circles/circles.module';
import { PoolsModule } from './pools/pools.module';
import { TransactionsModule } from './transactions/transactions.module';
import { AllowancesModule } from './allowances/allowances.module';
import { ChoresModule } from './chores/chores.module';
import { IousModule } from './ious/ious.module';
import { GoalsModule } from './goals/goals.module';
import { StatsModule } from './stats/stats.module';

@Controller('health')
export class HealthController {
  @Get()
  check() {
    return {
      status: 'ok',
      service: 'family-payment-circle-api',
      timestamp: new Date().toISOString(),
    };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    RedisModule,
    CommonModule,
    AuditModule,
    NotificationsModule,
    AuthModule,
    CirclesModule,
    PoolsModule,
    TransactionsModule,
    AllowancesModule,
    ChoresModule,
    IousModule,
    GoalsModule,
    StatsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
