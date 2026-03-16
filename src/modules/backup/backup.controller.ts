import {
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  HttpStatus,
  Param,
  ParseFilePipe,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Response } from 'express';
import {
  BackupStatisticsDto,
  CreateBackupDto,
  ForceCleanupResponseDto,
  QueryBackupDto,
} from './backup.dto';
import { BackupService } from './backup.service';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { Permissions } from 'src/shared/decorators/permissions.decorator';

@ApiTags('Backup')
@Controller('backup')
export class BackupController {
  constructor(private readonly backupService: BackupService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.BACKUP.CREATE.description })
  @Permissions(PERMISSIONS.BACKUP.CREATE.value)
  async createBackup(@Body() createBackupDto: CreateBackupDto) {
    return this.backupService.createBackup(createBackupDto);
  }

  @Get()
    @ApiOperation({ summary: PERMISSIONS.BACKUP.LIST.description })
  @Permissions(PERMISSIONS.BACKUP.LIST.value)
  async getBackups(@Query() query: QueryBackupDto) {
    return this.backupService.getBackups(query);
  }

  @Get('statistics')
  @ApiOperation({ summary: PERMISSIONS.BACKUP.STATS.description })
  @Permissions(PERMISSIONS.BACKUP.STATS.value)
  async getBackupStatistics() {
    return this.backupService.getBackupStatistics();
  }

  @Get(':id')
  @ApiOperation({ summary: PERMISSIONS.BACKUP.DETAIL.description })
  @Permissions(PERMISSIONS.BACKUP.DETAIL.value)
  @ApiParam({ name: 'id', type: String })
  async getBackup(@Param('id') id: string) {
    return this.backupService.getBackupById(id);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.BACKUP.DELETE.description })
  @Permissions(PERMISSIONS.BACKUP.DELETE.value)
  @ApiParam({ name: 'id', type: String })
  async deleteBackup(@Param('id') id: string) {
    await this.backupService.deleteBackup(id);
    return { message: 'Backup deleted successfully' };
  }

  @Get(':id/download')
  @ApiOperation({ summary: PERMISSIONS.BACKUP.DOWNLOAD.description })
  @Permissions(PERMISSIONS.BACKUP.DOWNLOAD.value)
  @ApiParam({ name: 'id', type: String })
  async downloadBackup(@Param('id') id: string, @Res() res: Response) {
    try {
      const { stream, filename } = await this.backupService.downloadBackup(id);

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${encodeURIComponent(filename)}"`,
      );

      stream.pipe(res);
    } catch (error) {
      throw new HttpException(error.message, HttpStatus.BAD_REQUEST);
    }
  }

  @Post(':id/restore')
  @ApiOperation({ summary: PERMISSIONS.BACKUP.RESTORE.description })
  @Permissions(PERMISSIONS.BACKUP.RESTORE.value)
  @ApiParam({ name: 'id', type: String })
  async restoreBackup(@Param('id') id: string) {
    await this.backupService.restoreBackup(id);
    return { message: 'Backup restored successfully' };
  }

  @Post('cleanup')
  @ApiOperation({ summary: PERMISSIONS.BACKUP.CLEANUP.description })
  @Permissions(PERMISSIONS.BACKUP.CLEANUP.value)
  @ApiResponse({ status: 200, type: ForceCleanupResponseDto })
  async forceCleanup() {
    const result = await this.backupService.forceBackupCleanup();
    return {
      message: `Deleted ${result.deletedCount} backups`,
      deletedCount: result.deletedCount,
      errors: result.errors,
    };
  }

  @Post('rebuild-metadata')
  @ApiOperation({ summary: PERMISSIONS.BACKUP.REBUILD_METADATA.description })
  @Permissions(PERMISSIONS.BACKUP.REBUILD_METADATA.value)
  async rebuildMetadata() {
    const result = await this.backupService.rebuildBackupMetadata();
    return {
      message: `Rebuilt ${result.rebuiltCount} backup metadata entries`,
      rebuiltCount: result.rebuiltCount,
      errors: result.errors,
    };
  }

  @Post('restore-from-upload')
  @UseInterceptors(
    FileInterceptor('backupFile', {
      fileFilter: (req, file, callback) => {
        file.originalname = Buffer.from(file.originalname, 'latin1')
          .toString('utf8')
          .normalize('NFC');
        callback(null, true);
      },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: PERMISSIONS.BACKUP.RESTORE_FROM_UPLOAD.description })
  @Permissions(PERMISSIONS.BACKUP.RESTORE_FROM_UPLOAD.value)
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        backupFile: {
          type: 'string',
          format: 'binary',
          description: 'File backup định dạng zip',
        },
      },
      required: ['backupFile'],
    },
  })
  async restoreFromUpload(
    @UploadedFile(
      new ParseFilePipe({
        fileIsRequired: true,
      }),
    )
    backupFile: Express.Multer.File,
  ) {
    try {
      await this.backupService.restoreFromUploadedFile(backupFile);
      return { message: 'Khôi phục từ file backup thành công' };
    } catch (error) {
      throw new HttpException(
        error.message || 'Khôi phục từ file backup thất bại',
        HttpStatus.BAD_REQUEST,
      );
    }
  }
}
