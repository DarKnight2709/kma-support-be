import {
  BadRequestException,
  Controller,
  FileTypeValidator,
  MaxFileSizeValidator,
  ParseFilePipe,
  Post,
  Query,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentUser, CurrentUserType } from 'src/shared/decorators/current-user.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { Public } from 'src/shared/decorators/public.decorator';
import { JwtGuard } from 'src/shared/guards/jwt.guard';
import { FilesUploadQueryDto, MultipleFileUploadResponseDto } from './files.dto';
import { FilesService } from './files.service';

@ApiTags('Files')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('files')
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  @Public()
  @Post('upload-public')
  @ApiOperation({ summary: 'Upload file public cho link bổ sung thông tin giảng viên mời' })
  @UseInterceptors(
    FilesInterceptor('files', 10, {
      fileFilter: (req, file, callback) => {
        file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8').normalize('NFC');
        callback(null, true);
      },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        files: {
          type: 'array',
          items: {
            type: 'string',
            format: 'binary',
          },
          description: 'Danh sách files cần upload từ link bổ sung thông tin',
        },
      },
    },
  })
  async uploadPublicFiles(
    @UploadedFiles(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: 50 * 1024 * 1024 }),
          new FileTypeValidator({
            fileType: '.(jpg|jpeg|png|gif|webp|bmp|tiff|pdf|doc|docx|xls|xlsx|ppt|pptx)',
          }),
        ],
      }),
    )
    files: Express.Multer.File[],
  ): Promise<MultipleFileUploadResponseDto> {
    if (!files || files.length === 0) {
      throw new BadRequestException('Không có file nào được upload');
    }

    return this.filesService.uploadPublicSupplementFiles(files);
  }

  @Post('upload')
  @ApiOperation({ summary: PERMISSIONS.FILE.UPLOAD.description })
  @Permissions(PERMISSIONS.FILE.UPLOAD.value, {
    relations: [
      PERMISSIONS.USER.CREATE.value,
      PERMISSIONS.USER.UPDATE.value,
      PERMISSIONS.VISITING_LECTURER.CREATE.value,
      PERMISSIONS.VISITING_LECTURER.UPDATE.value,
      PERMISSIONS.SCIENTIFIC_RESEARCH.CREATE.value,
      PERMISSIONS.SCIENTIFIC_RESEARCH.UPDATE.value,
    ],
  })
  @UseInterceptors(
    FilesInterceptor('files', 10, {
      fileFilter: (req, file, callback) => {
        file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8').normalize('NFC');
        callback(null, true);
      },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        files: {
          type: 'array',
          items: {
            type: 'string',
            format: 'binary',
          },
          description: 'Danh sách files cần upload (ảnh hoặc document)',
        },
      },
    },
  })
  async uploadMultipleFiles(
    @UploadedFiles(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: 50 * 1024 * 1024 }), // 50MB
          new FileTypeValidator({
            fileType: '.(jpg|jpeg|png|gif|webp|bmp|tiff|pdf|doc|docx|xls|xlsx|ppt|pptx)',
          }),
        ],
      }),
    )
    files: Express.Multer.File[],
    @CurrentUser()
    currentUser: CurrentUserType,
    @Query() query: FilesUploadQueryDto,
  ): Promise<MultipleFileUploadResponseDto> {
    if (!files || files.length === 0) {
      throw new BadRequestException('Không có file nào được upload');
    }

    return this.filesService.uploadMultipleFiles(files, currentUser.id, query.insertTo);
  }
}
