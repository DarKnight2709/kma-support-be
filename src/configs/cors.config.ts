import { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import { ConfigService } from 'src/shared/services/config.service';

function parseOrigins(rawOrigins: string | undefined): true | string[] {
  if (!rawOrigins || rawOrigins.trim() === '' || rawOrigins.trim() === '*') return true;
  return rawOrigins
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export const corsConfig = (configService: ConfigService): CorsOptions => {
  const whitelist = [
    configService.get('API_URL'),
    configService.get('CLIENT_URL'),
    'http://localhost:3000',
    'http://localhost',
    'http://localhost:3001',
    'http://localhost:5173',
    'http://localhost:5174',
    'http://localhost:4173',
    'http://192.168.1.111:40444',
    'https://office.vittapcode.id.vn',
  ];

  const origins = parseOrigins(whitelist.join(','));

  return {
    origin: origins === true ? true : origins,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'Origin'],
    exposedHeaders: ['Authorization', 'Content-Disposition'],
    credentials: true,
    optionsSuccessStatus: 204,
    maxAge: 3600,
  };
};
