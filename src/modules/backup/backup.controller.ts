import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiProduces, ApiQuery } from '@nestjs/swagger';
import { diskStorage } from 'multer';
import * as os from 'os';
import {
  BackupResponseDto,
  BackupV2StatisticsDto,
  CreateBackupDto,
  ForceCleanupResponseDto,
  RebuildMetadataResponseDto,
  RestoreBackupDto,
} from 'src/modules/backup/backup.dto';
import { BackupStorageType } from 'src/modules/backup/backup.store';
import { BackupService } from './backup.service';

@Controller('backup')
export class BackupController {
  constructor(private readonly backupV2Service: BackupService) {}

  /**
   * POST /backup-v2 — Tạo bản backup mới.
   * `contentType`: DATABASE_ONLY (chỉ PostgreSQL) hoặc DATABASE_AND_MINIO (DB + các bucket MinIO, trừ bucket backup).
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  createBackup(@Body() dto: CreateBackupDto): Promise<BackupResponseDto> {
    return this.backupV2Service.createBackup(dto);
  }

  /**
   * POST /backup-v2/upload — Upload file backup đã mã hóa (.enc).
   * Chỉ chấp nhận file có đuôi .enc (AES-256-CBC, KMABACK2 header).
   */
  @Post('upload')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Upload file backup đã mã hóa (.enc)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        storageType: { type: 'string', enum: Object.values(BackupStorageType) },
      },
      required: ['file'],
    },
  })
  @ApiQuery({ name: 'storageType', enum: BackupStorageType, required: false })
  @UseInterceptors(
    FileInterceptor('file', {
      fileFilter: (_req, file, callback) => {
        if (!file.originalname.endsWith('.enc')) {
          return callback(new Error('Chỉ chấp nhận file backup đã mã hóa có đuôi .enc'), false);
        }
        file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8').normalize('NFC');
        callback(null, true);
      },
      storage: diskStorage({
        destination: os.tmpdir(),
        filename: (_req, file, cb) => cb(null, `multer_upload_${Date.now()}_${file.originalname}`),
      }),
    }),
  )
  uploadBackup(
    @UploadedFile() file: Express.Multer.File,
    @Query('storageType') storageType?: BackupStorageType,
  ): Promise<BackupResponseDto> {
    return this.backupV2Service.uploadBackup(file.path, file.originalname, storageType);
  }

  /** GET /backup-v2 — Danh sách tất cả bản backup (mới nhất trước). */
  @Get()
  listBackups(): Promise<BackupResponseDto[]> {
    return this.backupV2Service.listBackups();
  }

  /** GET /backup-v2/statistics — Thống kê backup-v2. */
  @Get('statistics')
  getBackupStatistics(): Promise<BackupV2StatisticsDto> {
    return this.backupV2Service.getBackupStatistics();
  }

  /** POST /backup-v2/cleanup — Xóa toàn bộ backup-v2 (metadata + file local + object MinIO). */
  @Post('cleanup')
  @HttpCode(HttpStatus.OK)
  async forceCleanup(): Promise<ForceCleanupResponseDto> {
    const result = await this.backupV2Service.forceBackupCleanup();
    return {
      message: `Deleted ${result.deletedCount} backups`,
      deletedCount: result.deletedCount,
      errors: result.errors,
    };
  }

  /** POST /backup-v2/rebuild-metadata — Rebuild index từ file backup .enc hiện có ở local backup dir. */
  @Post('rebuild-metadata')
  @HttpCode(HttpStatus.OK)
  async rebuildMetadata(): Promise<RebuildMetadataResponseDto> {
    const result = await this.backupV2Service.rebuildBackupMetadata();
    return {
      message: `Rebuilt ${result.rebuiltCount} backup metadata entries`,
      rebuiltCount: result.rebuiltCount,
      discoveredCount: result.discoveredCount,
      removedCount: result.removedCount,
      errors: result.errors,
    };
  }

  /** GET /backup-v2/:id — Chi tiết một bản backup. */
  @Get(':id')
  getBackup(@Param('id', ParseUUIDPipe) id: string): Promise<BackupResponseDto> {
    return this.backupV2Service.getBackup(id);
  }

  /** GET /backup-v2/:id/download — Tải file backup đã mã hóa AES-256-CBC. */
  @Get(':id/download')
  @ApiOperation({ summary: 'Tải file backup đã mã hóa (AES-256-CBC)' })
  @ApiProduces('application/octet-stream')
  async downloadBackup(@Param('id', ParseUUIDPipe) id: string): Promise<StreamableFile> {
    const { stream, filename, size } = await this.backupV2Service.getBackupEncryptedDownloadStream(id);
    const safeName = filename.replace(/["\r\n]/g, '_');
    return new StreamableFile(stream, {
      type: 'application/octet-stream',
      disposition: `attachment; filename="${safeName}"`,
      ...(size > 0 ? { length: size } : {}),
    });
  }

  /** POST /backup-v2/:id/restore — Restore từ bản backup. Verify HMAC + schema trước. */
  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  restoreBackup(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: Omit<RestoreBackupDto, 'backupId'>,
  ): Promise<{ message: string }> {
    return this.backupV2Service.restoreBackup({ ...dto, backupId: id });
  }

  /** DELETE /backup-v2/:id — Xóa bản backup (MinIO + local). */
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  deleteBackup(@Param('id', ParseUUIDPipe) id: string): Promise<{ message: string }> {
    return this.backupV2Service.deleteBackup(id);
  }
}
