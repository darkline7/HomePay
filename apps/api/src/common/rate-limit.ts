import { HttpException, HttpStatus } from '@nestjs/common';
import { RedisService } from '../redis/redis.module';

export class TooManyRequestsException extends HttpException {
  constructor(message = 'Bạn thao tác quá nhanh, vui lòng thử lại sau.') {
    super(message, HttpStatus.TOO_MANY_REQUESTS);
  }
}

export async function enforceRateLimit(
  redis: RedisService,
  key: string,
  maxAttempts: number,
  windowSeconds: number,
): Promise<void> {
  const count = await redis.increment(key, windowSeconds);
  if (count > maxAttempts) {
    throw new TooManyRequestsException();
  }
}
