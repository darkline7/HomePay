import {
  BadRequestException,
  ConflictException,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  Post,
  Body,
  Request,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import * as bcrypt from 'bcryptjs';
import { AuditAction } from '@homepay/shared';
import { PrismaService } from '../prisma/prisma.module';
import { AuditService } from '../audit/audit.module';
import { LoginDto, RegisterDto } from './dto/auth.dto';
import { JwtStrategy } from './jwt.strategy';
import { getJwtSecret } from './jwt-secret';
import { RedisService } from '../redis/redis.module';
import { enforceRateLimit } from '../common/rate-limit';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly auditService: AuditService,
    private readonly redis: RedisService,
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.toLowerCase();
    await enforceRateLimit(this.redis, `rl:auth:register:${email}`, 5, 3600);

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('Email đã được đăng ký.');
    }

    if (dto.age !== undefined && dto.age < 18 && !dto.parentalConsent) {
      throw new BadRequestException(
        'Người dùng dưới 18 tuổi cần xác nhận đồng ý của cha mẹ/người đại diện theo Luật 91/2025/QH15.',
      );
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: {
        email,
        passwordHash,
        fullName: dto.fullName.trim(),
        age: dto.age ?? null,
        parentalConsent: dto.parentalConsent ?? (dto.age === undefined || dto.age >= 18),
      },
    });

    return this.buildAuthResponse(user);
  }

  async login(dto: LoginDto) {
    const email = dto.email.toLowerCase();
    await enforceRateLimit(this.redis, `rl:auth:login:${email}`, 5, 900);

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng.');
    }

    const isValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isValid) {
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng.');
    }

    return this.buildAuthResponse(user);
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        age: true,
        parentalConsent: true,
        createdAt: true,
      },
    });
    if (!user) {
      throw new UnauthorizedException('Tài khoản không tồn tại.');
    }
    return user;
  }

  async deleteAccount(userId: string) {
    await this.auditService.log({
      userId,
      action: AuditAction.DELETE_ACCOUNT,
      entity: 'User',
      entityId: userId,
    });
    await this.prisma.user.delete({ where: { id: userId } });
    return { deleted: true, message: 'Tài khoản và dữ liệu cá nhân đã được xóa hoàn toàn.' };
  }

  private buildAuthResponse(user: {
    id: string;
    email: string;
    fullName: string;
    age: number | null;
    parentalConsent: boolean;
  }) {
    const accessToken = this.jwtService.sign({ sub: user.id, email: user.email });
    return {
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        age: user.age,
        parentalConsent: user.parentalConsent,
      },
    };
  }
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @UseGuards(AuthGuard('jwt'))
  @Get('me')
  me(@Request() req: { user: { userId: string } }) {
    return this.authService.getProfile(req.user.userId);
  }

  @UseGuards(AuthGuard('jwt'))
  @Delete('me')
  deleteAccount(@Request() req: { user: { userId: string } }) {
    return this.authService.deleteAccount(req.user.userId);
  }
}

@Module({
  imports: [
    PassportModule,
    JwtModule.register({
      secret: getJwtSecret(),
      signOptions: { expiresIn: process.env.JWT_EXPIRES_IN || '7d' },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy],
  exports: [AuthService, JwtModule],
})
export class AuthModule {}
