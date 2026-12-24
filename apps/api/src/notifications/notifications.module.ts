import { Controller, Get, Global, Injectable, Module, Param, Patch, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { CircleRole, NotificationType } from '@homepay/shared';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async notifyUser(params: {
    circleId: string;
    userId: string;
    type: NotificationType | string;
    title: string;
    body: string;
  }) {
    return this.prisma.notification.create({ data: params });
  }

  async notifyParentsInCircle(params: {
    circleId: string;
    type: NotificationType | string;
    title: string;
    body: string;
  }) {
    const parents = await this.prisma.circleMember.findMany({
      where: {
        circleId: params.circleId,
        role: { in: [CircleRole.OWNER, CircleRole.PARENT] },
      },
      select: { userId: true },
    });

    if (parents.length === 0) return [];

    return Promise.all(
      parents.map((p) =>
        this.prisma.notification.create({
          data: {
            circleId: params.circleId,
            userId: p.userId,
            type: params.type,
            title: params.title,
            body: params.body,
          },
        }),
      ),
    );
  }

  async listForUser(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async markAsRead(userId: string, notificationId: string) {
    return this.prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { read: true },
    });
  }
}

@Controller('notifications')
@UseGuards(AuthGuard('jwt'))
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  list(@Request() req: { user: { userId: string } }) {
    return this.notificationsService.listForUser(req.user.userId);
  }

  @Patch(':id/read')
  markRead(@Request() req: { user: { userId: string } }, @Param('id') id: string) {
    return this.notificationsService.markAsRead(req.user.userId, id);
  }
}

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
