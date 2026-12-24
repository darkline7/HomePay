import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Global,
  Injectable,
  Module,
  NotFoundException,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CircleRole } from '@homepay/shared';
import { PrismaService } from '../prisma/prisma.module';

export const ROLES_KEY = 'circle_roles';
export const CircleRoles = (...roles: CircleRole[]) => SetMetadata(ROLES_KEY, roles);

@Injectable()
export class CircleMemberGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const userId = req.user?.userId as string | undefined;
    const circleId = req.params?.circleId || req.body?.circleId || req.query?.circleId;

    if (!userId || !circleId) {
      throw new ForbiddenException('Thiếu thông tin người dùng hoặc vòng tròn gia đình.');
    }

    const member = await this.prisma.circleMember.findUnique({
      where: {
        circleId_userId: { circleId, userId },
      },
    });

    if (!member) {
      throw new NotFoundException('Bạn không thuộc vòng tròn gia đình này.');
    }

    req.circleMember = member;

    const requiredRoles = this.reflector.getAllAndOverride<CircleRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (requiredRoles && requiredRoles.length > 0 && !requiredRoles.includes(member.role as CircleRole)) {
      throw new ForbiddenException('Vai trò của bạn không có quyền thực hiện thao tác này.');
    }

    return true;
  }
}

@Global()
@Module({
  providers: [CircleMemberGuard],
  exports: [CircleMemberGuard],
})
export class CommonModule {}
