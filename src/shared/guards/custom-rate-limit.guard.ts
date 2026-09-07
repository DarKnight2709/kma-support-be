import { CanActivate, ExecutionContext, HttpException, Inject, Injectable, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IRequest } from '../types';
import Redis from 'ioredis';
import { rateLimitConfig } from 'src/configs/rate-limit.config';
import { REDIS_CLIENT } from 'src/redis/redis.provider';

@Injectable()
export class CustomRateLimitGuard implements CanActivate {
  private readonly logger = new Logger(CustomRateLimitGuard.name);

  constructor(
    private readonly reflector: Reflector,
    @Inject(REDIS_CLIENT)
    private readonly redisClient: Redis,
  ) {}

  private readonly luaScript = `
      local key = KEYS[1]
      local capacity = tonumber(ARGV[1])
      local refillRate = tonumber(ARGV[2])
      local now = tonumber(ARGV[3])
      -- Fetch current tokens and last checked time from Redis Hash
      local bucket = redis.call("HMGET", key, "tokens", "last_update")
      local tokens = tonumber(bucket[1])
      local last_update = tonumber(bucket[2])
      -- 2. If bucket doesn't exist, create it
      if not tokens then
        tokens = capacity
        last_update = now
      else
        -- 3. Every request arrives: calculate refilled tokens (now and last_update are in milliseconds)
        local timeElapsed = math.max(0, (now - last_update) / 1000.0)
        local refilled = timeElapsed * refillRate
        tokens = math.min(capacity, tokens + refilled)
      end
      -- If we have enough tokens, allow the request
      if tokens >= 1 then
        tokens = tokens - 1
        
        -- Calculate how long until the bucket is completely full again (in milliseconds)
        local ttlMs = math.ceil((capacity / refillRate) * 1000)
        
        -- Save the updated state and set the TTL
        redis.call("HMSET", key, "tokens", tokens, "last_update", now)
        redis.call("PEXPIRE", key, ttlMs)
        
        -- Return 1 (true) for allowed, and remaining tokens
        return { 1, math.floor(tokens) }
      else
        -- Deny request. Don't update the last_update time so they don't lose their place.
        local missingTokens = 1 - tokens
        local retryAfter = math.ceil(missingTokens / refillRate)
        return { 0, math.floor(tokens), retryAfter }
      end
    `;

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // 1. Check @SkipThrottle() decorator from handler or class
    const skipThrottle =
      this.reflector.getAllAndOverride<boolean>('THROTTLER:SKIPdefault', [
        context.getHandler(),
        context.getClass(),
      ]) ??
      this.reflector.getAllAndOverride<boolean>('THROTTLER:SKIP', [
        context.getHandler(),
        context.getClass(),
      ]);

    if (skipThrottle) {
      return true;
    }

    const request = context.switchToHttp().getRequest<IRequest>();

    const normalizedPath = request.path
      .replace(/\/[0-9a-fA-F-]{36}/g, '/:id')
      .replace(/\/\d+/g, '/:id');

    const ip = request.ip;
    const user = request.user;

    let determineKey = '';

    if (user?.id) {
      // If we know who they are (public or private route), track by ID
      determineKey = `rate_limit:${normalizedPath}:user:${user.id}`;
    } else {
      // If they are anonymous, track by IP
      determineKey = `rate_limit:${normalizedPath}:ip:${ip}`;
    }

    const { capacity, refillRate } =
      rateLimitConfig.rules.find((rule) => rule.pattern.test(normalizedPath)) ||
      rateLimitConfig.default;
    // Millisecond precision ensures smooth sub-second token replenishment
    const nowMs = Date.now();
    let result: [number, number, number?];

    try {
      result = (await this.redisClient.eval(
        this.luaScript,
        1,
        determineKey,
        capacity,
        refillRate,
        nowMs,
      )) as [number, number, number?];
    } catch (error) {
      // If Redis is down, log it but let the request through (Fail Open)
      this.logger.error('Redis Rate Limiter failed, allowing request', error);
      return true;
    }

    const allowed = result[0] === 1;
    const remainingTokens = result[1];
    const retryAfter = result[2] || 1;

    // Set standard rate limit headers on the response object
    const response = context.switchToHttp().getResponse();
    response.header('X-RateLimit-Limit', capacity);
    response.header('X-RateLimit-Remaining', remainingTokens);
    if (!allowed) {
      // Throw a 429 Too Many Requests if the script returned 0
      response.header('Retry-After', retryAfter);
      throw new HttpException('Too Many Requests', 429);
    }
    return true;
  }
}
