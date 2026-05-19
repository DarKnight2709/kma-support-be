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
import { ApiBody, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { BatchApprovalTransitionDto } from 'src/shared/dto/approval-workflow-transition.dto';
import { StandardType } from 'src/shared/enums/standard-type';
import { StandardApprovalService } from '../standard/services/standard-approval.service';
import { StandardService } from '../standard/services/standard.service';
import {
  BatchDeleteStandardsDto,
  BatchUpdateStandardNotesDto,
  PublishOfficialStandardsDto,
  StandardInfoLecturersQueryDto,
  StandardQueryDto,
  UpdateStandardsDto,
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

  @Put('notes')
  @ApiOperation({ summary: PERMISSIONS.EXTRA.UPDATE_NOTES.description })
  @Permissions(PERMISSIONS.EXTRA.UPDATE_NOTES.value)
  @HttpCode(HttpStatus.OK)
  async batchUpdateNotes(@Body() dto: BatchUpdateStandardNotesDto) {
    return await this.standardService.batchUpdateNotes(dto, StandardType.Extra);
  }

  @Post('upload-excel')
  @ApiOperation({ summary: PERMISSIONS.EXTRA.UPLOAD_EXCEL.description })
  @Permissions(PERMISSIONS.EXTRA.UPLOAD_EXCEL.value)
  @HttpCode(HttpStatus.CREATED)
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
  async batchUpdateExpectedExtraClasses(@Body() dto: UpdateStandardsDto) {
    return await this.standardService.batchUpdate(dto, StandardType.Extra);
  }

  @Post('publish-official')
  @ApiOperation({ summary: PERMISSIONS.EXTRA.PUBLISH.description })
  @Permissions(PERMISSIONS.EXTRA.PUBLISH.value)
  @HttpCode(HttpStatus.OK)
  async publishOfficialStandards(@Body() dto: PublishOfficialStandardsDto) {
    return await this.standardService.publishOfficialStandards(dto, StandardType.Extra);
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
  @ApiBody({ type: BatchApprovalTransitionDto })
  @HttpCode(HttpStatus.OK)
  async batchFacultyApprove(
    @Body() dto: BatchApprovalTransitionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.standardApprovalService.batchFacultyApprove(dto, permission, isAdmin, StandardType.Extra);
  }

  @Post('official/batch-training-approve')
  @ApiOperation({ summary: PERMISSIONS.EXTRA.BATCH_TRAINING_APPROVE.description })
  @Permissions(PERMISSIONS.EXTRA.BATCH_TRAINING_APPROVE.value)
  @ApiBody({ type: BatchApprovalTransitionDto })
  @HttpCode(HttpStatus.OK)
  async batchTrainingApprove(
    @Body() dto: BatchApprovalTransitionDto,
    @Query() query: StandardInfoLecturersQueryDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.standardApprovalService.batchTrainingApprove(dto, query, permission, isAdmin, StandardType.Extra);
  }
}
