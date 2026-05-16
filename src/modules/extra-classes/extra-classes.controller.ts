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
import { StandardType } from 'src/shared/enums/standard-type';
import { StandardApprovalService } from '../standard/services/standard-approval.service';
import { StandardService } from '../standard/services/standard.service';
import {
  BatchDeleteStandardsDto,
  PublishOfficialStandardsDto,
  StandardInfoLecturersQueryDto,
  StandardQueryDto,
  UpdateExpectedStandardsBatchDto,
  UpdateOfficialStandardDto,
  UpdateStandardDto,
  UpdateStandardNotesDto,
} from '../standard/standard.dto';
import { ExcelFileValidator } from '../timetable/excel-file.validator';
import { ExcelParserService } from '../timetable/excel-parser.service';
import { CreateTimeTableDto, TimetableUploadDto, TimetableUploadFormDto } from '../timetable/timetable.dto';
import { TimetableService } from '../timetable/timetable.service';

@ApiTags('Extras - Ngoài quy chuẩn')
@Controller('extra-classes')
export class ExtraClassesController {
  constructor(
    private readonly timetableService: TimetableService,
    private readonly standardService: StandardService,
    private readonly excelParserService: ExcelParserService,
    private readonly standardApprovalService: StandardApprovalService,
  ) {}

  @Get()
  @ApiOperation({ summary: PERMISSIONS.EXTRA.LIST.description })
  @Permissions(PERMISSIONS.EXTRA.LIST.value)
  async findAll(@Query() query: StandardQueryDto) {
    return await this.standardService.findAll(query, null, StandardType.Extra);
  }

  @Delete()
  @ApiOperation({ summary: PERMISSIONS.EXTRA.BATCH_DELETE.description })
  @Permissions(PERMISSIONS.EXTRA.BATCH_DELETE.value)
  @HttpCode(HttpStatus.OK)
  async deleteByFilters(@Query() query: BatchDeleteStandardsDto) {
    return await this.standardService.batchDelete(query, StandardType.Extra);
  }

  @Put(':id/notes')
  @ApiOperation({ summary: PERMISSIONS.EXTRA.UPDATE_NOTES.description })
  @Permissions(PERMISSIONS.EXTRA.UPDATE_NOTES.value)
  @ApiParam({ name: 'id', description: 'ID ngoài quy chuẩn' })
  @HttpCode(HttpStatus.OK)
  async updateNotes(@Param('id') id: string, @Body() updateNotesDto: UpdateStandardNotesDto): Promise<StandardEntity> {
    return await this.standardService.updateNotes(id, updateNotesDto, StandardType.Extra);
  }

  @Post('upload-excel')
  @ApiOperation({ summary: PERMISSIONS.EXTRA.UPLOAD_EXCEL.description })
  @Permissions(PERMISSIONS.EXTRA.UPLOAD_EXCEL.value)
  @HttpCode(HttpStatus.CREATED)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'File Excel chứa thời khóa biểu',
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
        semesterId: {
          type: 'string',
          format: 'uuid',
          description: 'ID kì học',
        },
      },
      required: ['file', 'location', 'academicYearId', 'semesterId'],
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      fileFilter: (_req, file, callback) => {
        file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8').normalize('NFC');
        callback(null, true);
      },
    }),
  )
  async uploadExcel(
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 }), // 10MB
          new ExcelFileValidator(),
        ],
      }),
    )
    file: Express.Multer.File,
    @Query() uploadFormDto: TimetableUploadFormDto,
  ) {
    // Parse Excel file and convert to DTO
    const excelData = await this.excelParserService.parseExcelFile(file.buffer);

    const uploadDto: TimetableUploadDto = {
      data: excelData,
      location: uploadFormDto.location,
      academicYearId: uploadFormDto.academicYearId,
      semesterId: uploadFormDto.semesterId,
    };

    return await this.timetableService.uploadFromExcel(uploadDto, StandardType.Extra);
  }

  @Post('create')
  @ApiOperation({ summary: PERMISSIONS.EXTRA.CREATE.description })
  @Permissions(PERMISSIONS.EXTRA.CREATE.value)
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateTimeTableDto) {
    return await this.timetableService.createOne(dto, StandardType.Extra);
  }

  @Get(':id')
  @ApiOperation({ summary: PERMISSIONS.EXTRA.DETAIL.description })
  @Permissions(PERMISSIONS.EXTRA.DETAIL.value)
  @ApiParam({ name: 'id', description: 'ID ngoài quy chuẩn' })
  @HttpCode(HttpStatus.OK)
  async findOne(@Param('id') id: string): Promise<StandardEntity> {
    return await this.standardService.findOne(id, StandardType.Extra);
  }

  @Put('batch-update')
  @ApiOperation({ summary: PERMISSIONS.EXTRA.BATCH_UPDATE.description })
  @Permissions(PERMISSIONS.EXTRA.BATCH_UPDATE.value)
  @HttpCode(HttpStatus.OK)
  async batchUpdateExpectedExtraClasses(@Body() dto: UpdateExpectedStandardsBatchDto) {
    return await this.standardService.batchUpdate(dto, StandardType.Extra);
  }

  @Post('publish-official')
  @ApiOperation({ summary: PERMISSIONS.EXTRA.PUBLISH.description })
  @Permissions(PERMISSIONS.EXTRA.PUBLISH.value)
  @HttpCode(HttpStatus.OK)
  async publishOfficialStandards(@Body() dto: PublishOfficialStandardsDto) {
    return await this.standardService.publishOfficialStandards(dto, StandardType.Extra);
  }

  @Put('official/:id')
  @ApiOperation({ summary: PERMISSIONS.EXTRA.UPDATE_OFFICIAL.description })
  @Permissions(PERMISSIONS.EXTRA.UPDATE_OFFICIAL.value)
  @ApiParam({ name: 'id', description: 'ID ngoài quy chuẩn chính thức' })
  @HttpCode(HttpStatus.OK)
  async updateOfficialExtraClasses(
    @Param('id') id: string,
    @Body() updateDto: UpdateOfficialStandardDto,
  ): Promise<StandardEntity> {
    return await this.standardService.updateOfficialStandard(id, updateDto, StandardType.Extra);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.EXTRA.UPDATE.description })
  @Permissions(PERMISSIONS.EXTRA.UPDATE.value)
  @ApiParam({ name: 'id', description: 'ID ngoài quy chuẩn' })
  @HttpCode(HttpStatus.OK)
  async update(@Param('id') id: string, @Body() updateTimetableDto: UpdateStandardDto): Promise<StandardEntity> {
    return await this.standardService.update(id, updateTimetableDto, StandardType.Extra);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.EXTRA.DELETE.description })
  @Permissions(PERMISSIONS.EXTRA.DELETE.value)
  @ApiParam({ name: 'id', description: 'ID ngoài quy chuẩn' })
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string) {
    return await this.standardService.remove(id, StandardType.Extra);
  }

  // ============ APPROVAL ENDPOINTS ============

  @Post('official/batch-faculty-approve')
  @ApiOperation({ summary: PERMISSIONS.EXTRA.BATCH_FACULTY_APPROVE.description })
  @Permissions(PERMISSIONS.EXTRA.BATCH_FACULTY_APPROVE.value)
  @ApiBody({ type: BatchApprovalActionDto })
  @HttpCode(HttpStatus.OK)
  async batchFacultyApprove(
    @Body() dto: BatchApprovalActionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.standardApprovalService.batchFacultyApprove(dto, permission, isAdmin, StandardType.Extra);
  }

  @Post('official/batch-training-approve')
  @ApiOperation({ summary: PERMISSIONS.EXTRA.BATCH_TRAINING_APPROVE.description })
  @Permissions(PERMISSIONS.EXTRA.BATCH_TRAINING_APPROVE.value)
  @ApiBody({ type: BatchApprovalActionDto })
  @HttpCode(HttpStatus.OK)
  async batchTrainingApprove(
    @Body() dto: BatchApprovalActionDto,
    @Query() query: StandardInfoLecturersQueryDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.standardApprovalService.batchTrainingApprove(dto, query, permission, isAdmin, StandardType.Extra);
  }
}
