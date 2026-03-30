import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
import { BackupContentType, BackupStatus, BackupStorageType } from 'src/modules/backup/backup.store';

export class CreateBackupDto {
  @IsEnum(BackupStorageType)
  @IsOptional()
  storageType?: BackupStorageType = BackupStorageType.BOTH;

  /**
   * DATABASE_ONLY: chỉ pg_dump.
   * DATABASE_AND_MINIO: pg_dump + toàn bộ object các bucket MinIO (trừ bucket lưu file backup).
   */
  @IsEnum(BackupContentType)
  @IsOptional()
  contentType?: BackupContentType = BackupContentType.DATABASE_ONLY;
}

export class RestoreBackupDto {
  backupId: string;

  /**
   * Nếu true: bỏ qua kiểm tra schema version (nguy hiểm).
   */
  @IsBoolean()
  @IsOptional()
  forceSchemaOverride?: boolean = false;
}

export class BackupResponseDto {
  id: string;
  schemaHash: string;
  fileHmac: string;
  fileSize: string;
  storageType: BackupStorageType;
  contentType: BackupContentType;
  status: BackupStatus;
  minioPath: string | null;
  localPath: string | null;
  minioBuckets: string[];
  errorMessage?: string;
  createdAt: string;
}

export class BackupV2StatisticsDto {
  summary: {
    totalBackups: number;
    completedBackups: number;
    failedBackups: number;
    pendingBackups: number;
    localBackups: number;
    minioBackups: number;
    bothBackups: number;
    databaseOnlyBackups: number;
    databaseAndMinioBackups: number;
    totalSize: number;
    averageSize: number;
  };
  latestBackup: {
    id: string;
    createdAt: string;
    fileSize: string;
    status: BackupStatus;
    storageType: BackupStorageType;
    contentType: BackupContentType;
  } | null;
}

export class ForceCleanupResponseDto {
  message: string;
  deletedCount: number;
  errors: string[];
}

export class RebuildMetadataResponseDto {
  message: string;
  rebuiltCount: number;
  discoveredCount: number;
  removedCount: number;
  errors: string[];
}
