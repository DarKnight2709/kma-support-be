import { IsEnum, IsObject, IsOptional, IsString } from 'class-validator';
import { BackupStatus, BackupType } from 'src/shared/enums/backup.enum';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from '../../shared/dto/PaginationDto';

export class CreateBackupDto {
  // All fields are optional now
  @IsOptional()
  @Trim()
  @IsString()
  name?: string;

  @IsOptional()
  @Trim()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class QueryBackupDto extends PaginationDto {
  @IsOptional()
  @IsEnum(BackupStatus)
  status?: BackupStatus;

  @IsOptional()
  @IsEnum(BackupType)
  type?: BackupType;


  @IsOptional()
  @Trim()
  @IsString()
  search?: string;
}

export class BackupStatisticsDto {
  summary: {
    totalBackups: number;
    completedBackups: number;
    failedBackups: number;
    pendingBackups: number;
    restoredBackups: number;
    manualBackups: number;
    scheduledBackups: number;
    totalSize: number;
    averageSize: number;
  };
}

export class ForceCleanupResponseDto {
  message: string;
  errors: string[];
}
