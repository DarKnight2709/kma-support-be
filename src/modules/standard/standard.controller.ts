import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  MaxFileSizeValidator,
  Param,
  ParseFilePipe,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { BatchApprovalActionDto } from 'src/shared/dto/ApprovalActionDto.dto';
import {
  DeleteStandardByFiltersDto,
  PublishOfficialStandardsDto,
  StandardInfoLecturersQueryDto,
  StandardQueryDto,
  StandardUploadDto,
  StandardUploadFormDto,
  UpdateExpectedStandardsBatchDto,
  UpdateOfficialStandardDto,
  UpdateStandardDto,
  UpdateStandardNotesDto,
} from './standard.dto';
import { StandardService } from './standard.service';
import { WordFileValidator } from './word-file.validator';
import { StandardWordParserService } from './word-parser.service';
import { StandardType } from 'src/shared/enums/standard-type';

@ApiTags('Standards - Quy chuẩn')
@Controller('standards')
export class StandardController {
  constructor(
    private readonly standardService: StandardService,
    private readonly wordParserService: StandardWordParserService,
  ) {}

  @Get()
  @ApiOperation({ summary: PERMISSIONS.STANDARD.LIST.description })
  @Permissions(PERMISSIONS.STANDARD.LIST.value)
  async findAll(@Query() query: StandardQueryDto) {
    return await this.standardService.findAll(query, null, StandardType.Standard);
  }

  @Get('info-lecturers')
  @ApiOperation({ summary: PERMISSIONS.STANDARD.INFO_LECTURERS.description })
  @Permissions(PERMISSIONS.STANDARD.INFO_LECTURERS.value)
  async findAllWithPermission(
    @Query() query: StandardInfoLecturersQueryDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.standardService.findAllWithPermission(query, permission, isAdmin);
  }

  @Delete()
  @ApiOperation({ summary: PERMISSIONS.STANDARD.DELETE_BY_FILTERS.description })
  @Permissions(PERMISSIONS.STANDARD.DELETE_BY_FILTERS.value)
  @HttpCode(HttpStatus.OK)
  async deleteByFilters(@Query() query: DeleteStandardByFiltersDto) {
    await this.standardService.deleteByFilters(query, StandardType.Standard);
    return { message: 'Xóa quy chuẩn thành công' };
  }

  @Post('upload-word')
  @ApiOperation({ summary: PERMISSIONS.STANDARD.UPLOAD_WORD.description })
  @Permissions(PERMISSIONS.STANDARD.UPLOAD_WORD.value)
  @HttpCode(HttpStatus.CREATED)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'File Word chứa dữ liệu quy chuẩn',
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
        location: {
          type: 'string',
          enum: ['Học viện Kỹ thuật mật mã', 'Phân hiệu học viện'],
          description: 'Địa điểm',
        },
        academicYearId: {
          type: 'string',
          format: 'uuid',
          description: 'ID năm học',
        },
        semester: {
          type: 'string',
          enum: ['Kỳ 1 đợt 1', 'Kỳ 1 đợt 2', 'Kỳ 2 đợt 1', 'Kỳ 2 đợt 2'],
          description: 'Kỳ học',
        },
      },
      required: ['file', 'location'],
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      fileFilter: (_, file, callback) => {
        file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8').normalize('NFC');
        callback(null, true);
      },
    }),
  )
  async uploadWord(
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: 100 * 1024 * 1024 }), // 10MB
          new WordFileValidator(),
        ],
      }),
    )
    file: Express.Multer.File,
    @Body() uploadFormDto: StandardUploadFormDto,
  ) {
    // Parse Word file and convert to DTO
    const wordData = await this.wordParserService.parseWordFile(file.buffer);
    const uploadDto: StandardUploadDto = {
      data: wordData,
      location: uploadFormDto.location,
      academicYearId: uploadFormDto.academicYearId,
      semesterId: uploadFormDto.semesterId,
    };

    return await this.standardService.uploadFromWord(uploadDto);
  }

  @Post('publish-official')
  @ApiOperation({ summary: PERMISSIONS.STANDARD.PUBLISH.description })
  @Permissions(PERMISSIONS.STANDARD.PUBLISH.value)
  @HttpCode(HttpStatus.OK)
  async publishOfficialStandards(@Body() dto: PublishOfficialStandardsDto) {
    return await this.standardService.publishOfficialStandards(dto, StandardType.Standard);
  }

  @Get(':id')
  @ApiOperation({ summary: PERMISSIONS.STANDARD.DETAIL.description })
  @Permissions(PERMISSIONS.STANDARD.DETAIL.value)
  @ApiParam({ name: 'id', description: 'ID quy chuẩn' })
  @HttpCode(HttpStatus.OK)
  async findOne(@Param('id') id: string): Promise<StandardEntity> {
    return await this.standardService.findOne(id, StandardType.Standard);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.STANDARD.UPDATE.description })
  @Permissions(PERMISSIONS.STANDARD.UPDATE.value)
  @ApiParam({ name: 'id', description: 'ID quy chuẩn' })
  @HttpCode(HttpStatus.OK)
  async update(@Param('id') id: string, @Body() updateStandardDto: UpdateStandardDto): Promise<StandardEntity> {
    return await this.standardService.update(id, updateStandardDto, StandardType.Standard);
  }

  @Put(':id/notes')
  @ApiOperation({ summary: PERMISSIONS.STANDARD.UPDATE_NOTES.description })
  @Permissions(PERMISSIONS.STANDARD.UPDATE_NOTES.value)
  @ApiParam({ name: 'id', description: 'ID quy chuẩn' })
  @HttpCode(HttpStatus.OK)
  async updateNotes(@Param('id') id: string, @Body() updateNotesDto: UpdateStandardNotesDto): Promise<StandardEntity> {
    return await this.standardService.updateNotes(id, updateNotesDto, StandardType.Standard);
  }

  @Put('expected/batch-update')
  @ApiOperation({ summary: PERMISSIONS.STANDARD.BATCH_UPDATE_EXPECTED.description })
  @Permissions(PERMISSIONS.STANDARD.BATCH_UPDATE_EXPECTED.value)
  @HttpCode(HttpStatus.OK)
  async batchUpdateExpectedStandards(@Body() dto: UpdateExpectedStandardsBatchDto) {
    return await this.standardService.batchUpdate(dto, StandardType.Standard);
  }

  @Put('official/:id')
  @ApiOperation({ summary: PERMISSIONS.STANDARD.UPDATE_OFFICIAL.description })
  @Permissions(PERMISSIONS.STANDARD.UPDATE_OFFICIAL.value)
  @ApiParam({ name: 'id', description: 'ID quy chuẩn chính thức' })
  @HttpCode(HttpStatus.OK)
  async updateOfficialStandard(
    @Param('id') id: string,
    @Body() updateDto: UpdateOfficialStandardDto,
  ): Promise<StandardEntity> {
    return await this.standardService.updateOfficialStandard(id, updateDto, StandardType.Standard);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.STANDARD.DELETE.description })
  @Permissions(PERMISSIONS.STANDARD.DELETE.value)
  @ApiParam({ name: 'id', description: 'ID quy chuẩn' })
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string): Promise<{ message: string }> {
    await this.standardService.remove(id, StandardType.Standard);
    return { message: 'Xóa quy chuẩn thành công' };
  }

  // ============ APPROVAL ENDPOINTS ============

  // Khoa duyệt các quy chuẩn chính thức được chọn
  @Post('official/batch-faculty-approve')
  @ApiOperation({ summary: PERMISSIONS.STANDARD.BATCH_FACULTY_APPROVE.description })
  @Permissions(PERMISSIONS.STANDARD.BATCH_FACULTY_APPROVE.value)
  @ApiBody({ type: BatchApprovalActionDto })
  @HttpCode(HttpStatus.OK)
  async batchFacultyApprove(
    @Body() dto: BatchApprovalActionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.standardService.batchFacultyApprove(dto, permission, isAdmin, StandardType.Standard);
  }

  @Post('official/batch-training-approve')
  @ApiOperation({ summary: PERMISSIONS.STANDARD.BATCH_TRAINING_APPROVE.description })
  @Permissions(PERMISSIONS.STANDARD.BATCH_TRAINING_APPROVE.value)
  @ApiBody({ type: BatchApprovalActionDto })
  @HttpCode(HttpStatus.OK)
  async batchTrainingApprove(
    @Body() dto: BatchApprovalActionDto,
    @Query() query: StandardInfoLecturersQueryDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.standardService.batchTrainingApprove(dto, query, permission, isAdmin, StandardType.Standard);
  }
}
