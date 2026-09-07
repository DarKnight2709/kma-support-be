import { plainToClass, Transform } from 'class-transformer';
import { IsBooleanString, IsEnum, IsNumber, IsString, Matches, validateSync } from 'class-validator';

export const NodeEnv = {
  DEVELOPMENT: 'development',
  PRODUCTION: 'production',
  TEST: 'test',
} as const;

export type NodeEnv = (typeof NodeEnv)[keyof typeof NodeEnv];

export class EnvironmentValidation {
  // Application
  @IsEnum(NodeEnv)
  @Transform(({ value }) => value || NodeEnv.DEVELOPMENT)
  NODE_ENV: NodeEnv = NodeEnv.DEVELOPMENT;

  @IsNumber()
  @Transform(({ value }) => (value ? parseInt(value, 10) : 4000))
  PORT: number = 4000;

  @IsString()
  @Transform(({ value }) => value.trim().replace(/^\/+|\/+$/g, '') || 'api')
  API_PREFIX: string;

  @IsNumber()
  @Transform(({ value }) => (value ? parseInt(value, 10) : 1))
  API_DEFAULT_VERSION: number;

  @IsString()
  API_URL: string;

  @IsString()
  CLIENT_URL: string;

  @IsString()
  BACKUP_FOLDER_PATH: string;

  // Database
  @IsString()
  DB_HOST: string;

  @IsNumber()
  @Transform(({ value }) => (value ? parseInt(value, 10) : 3306))
  DB_PORT: number = 3306;

  @IsString()
  DB_USERNAME: string;

  @IsString()
  DB_PASSWORD: string;

  @IsString()
  DB_NAME: string;

  // Redis
  @IsString()
  @Transform(({ value }) => value || 'localhost')
  REDIS_HOST: string = 'localhost';

  @IsNumber()
  @Transform(({ value }) => (value ? parseInt(value, 10) : 6380))
  REDIS_PORT: number = 6380;

  // Minio
  @IsString()
  MINIO_HOST: string;

  @IsNumber()
  @Transform(({ value }) => (value ? parseInt(value, 10) : 9000))
  MINIO_PORT: number = 9000;

  @IsBooleanString()
  MINIO_USE_SSL: string;

  @IsString()
  MINIO_ACCESSKEY: string;

  @IsString()
  MINIO_SECRETKEY: string;

  @IsString()
  MINIO_BUCKET_NAME: string;

  @IsString()
  MINIO_BACKUP_BUCKET_NAME: string;

  @IsString()
  MINIO_CONTRACT_FORM_BUCKET_NAME: string;

  @IsString()
  MINIO_SCIENTIFIC_RESEARCH_BUCKET_NAME: string;

  // Swagger
  @IsString()
  SWAGGER_TITLE: string;

  @IsString()
  SWAGGER_DESCRIPTION: string;

  @IsString()
  SWAGGER_VERSION: string;

  @IsString()
  @Transform(({ value }) => value.trim().replace(/^\/+|\/+$/g, '') || 'docs')
  SWAGGER_UI_PATH: string;

  // JWT (Tính theo giây)
  @IsNumber()
  @Transform(({ value }) => (value ? parseInt(value, 10) : 300))
  ACCESS_TOKEN_EXPIRES_IN: number;

  @IsNumber()
  @Transform(({ value }) => (value ? parseInt(value, 10) : 3600))
  REFRESH_TOKEN_EXPIRES_IN: number;

  // RSA Key
  @IsString()
  JWT_KEY_DIRECTORY: string;

  @IsString()
  JWT_PRIVATE_ACCESS: string;

  @IsString()
  JWT_PUBLIC_ACCESS: string;

  @IsString()
  JWT_PRIVATE_REFRESH: string;

  @IsString()
  JWT_PUBLIC_REFRESH: string;

  // Onlyoffice
  @IsString()
  ONLYOFFICE_JWT_SECRET: string;

  @IsString()
  ONLYOFFICE_CALLBACK_URL: string;

  @IsString()
  ONLYOFFICE_URL: string;

  // Backups
  @IsString()
  BACKUP_HMAC_SECRET: string;

  @IsString()
  BACKUP_LOCAL_DIR: string;

  @IsString()
  BACKUP_BUCKET_NAME: string;

  /** Khóa AES-256 (32 byte) dạng hex 64 ký tự — dùng mã hóa file backup .tar.gz (AES-256-CBC) */
  @IsString()
  @Matches(/^[0-9a-fA-F]{64}$/, {
    message: 'BACKUP_AES256_KEY phải là chuỗi hex đúng 64 ký tự (32 byte) cho AES-256',
  })
  BACKUP_AES256_KEY: string;
}

export function validateConfig(config: Record<string, unknown>) {
  const validatedConfig = plainToClass(EnvironmentValidation, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    errors.map((error) =>
      console.error('❌ Biến môi trường không hợp lệ:', Object.values(error.constraints ?? {}).join(', ')),
    );
    throw new Error('Biến môi trường không hợp lệ');
  }

  return validatedConfig;
}

export type EnvironmentVariables = EnvironmentValidation;

export default () => {
  try {
    return validateConfig(process.env);
  } catch (error) {
    console.error('❌ Biến môi trường không hợp lệ:', error);
    throw new Error('Biến môi trường không hợp lệ');
  }
};
