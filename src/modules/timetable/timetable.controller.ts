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
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { ExcelFileValidator } from './excel-file.validator';
import { ExcelParserService } from './excel-parser.service';
import {
  AddToStandardTimetableDto,
  CreateTimeTableDto,
  TimetableUploadDto,
  TimetableUploadFormDto,
} from './timetable.dto';
import { TimetableService } from './timetable.service';
import {
  DeleteStandardByFiltersDto,
  StandardQueryDto,
  UpdateExpectedStandardsBatchDto,
  UpdateStandardDto,
  UpdateStandardNotesDto,
} from 'src/modules/standard/standard.dto';
import { StandardService } from 'src/modules/standard/standard.service';
import { StandardType } from 'src/shared/enums/standard-type';

@ApiTags('Thời khóa biểu')
@Controller('timetables')
export class TimetableController {
  constructor(
    private readonly timetableService: TimetableService,
    private readonly standardService: StandardService,
    private readonly excelParserService: ExcelParserService,
  ) {}

  @Get()
  @ApiOperation({ summary: PERMISSIONS.TIMETABLE.LIST.description })
  @Permissions(PERMISSIONS.TIMETABLE.LIST.value)
  async findAll(@Query() query: StandardQueryDto) {
    return await this.standardService.findAll(query, null, StandardType.Timetable);
  }

  @Delete()
  @ApiOperation({ summary: PERMISSIONS.TIMETABLE.DELETE_BY_FILTERS.description })
  @Permissions(PERMISSIONS.TIMETABLE.DELETE_BY_FILTERS.value)
  @HttpCode(HttpStatus.OK)
  async deleteByFilters(@Query() query: DeleteStandardByFiltersDto) {
    return await this.standardService.deleteByFilters(query, StandardType.Timetable);
  }

  @Put(':id/notes')
  @ApiOperation({ summary: PERMISSIONS.TIMETABLE.UPDATE_NOTES.description })
  @Permissions(PERMISSIONS.TIMETABLE.UPDATE_NOTES.value)
  @ApiParam({ name: 'id', description: 'ID thời khóa biểu' })
  @HttpCode(HttpStatus.OK)
  async updateNotes(@Param('id') id: string, @Body() updateNotesDto: UpdateStandardNotesDto): Promise<StandardEntity> {
    return await this.standardService.updateNotes(id, updateNotesDto, StandardType.Timetable);
  }

  @Post('upload-excel')
  @ApiOperation({ summary: PERMISSIONS.TIMETABLE.UPLOAD_EXCEL.description })
  @Permissions(PERMISSIONS.TIMETABLE.UPLOAD_EXCEL.value)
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

    return await this.timetableService.uploadFromExcel(uploadDto, StandardType.Timetable);
  }

  @Post('create')
  @ApiOperation({ summary: PERMISSIONS.TIMETABLE.CREATE.description })
  @Permissions(PERMISSIONS.TIMETABLE.CREATE.value)
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateTimeTableDto) {
    return await this.timetableService.createOne(dto, StandardType.Timetable);
  }

  @Post('add-to-standard')
  @ApiOperation({ summary: PERMISSIONS.TIMETABLE.ADD_TO_STANDARD.description })
  @Permissions(PERMISSIONS.TIMETABLE.ADD_TO_STANDARD.value)
  @HttpCode(HttpStatus.CREATED)
  async addToStandard(@Body() addToStandardDto: AddToStandardTimetableDto) {
    return await this.timetableService.addToStandard(addToStandardDto);
  }

  @Get(':id')
  @ApiOperation({ summary: PERMISSIONS.TIMETABLE.DETAIL.description })
  @Permissions(PERMISSIONS.TIMETABLE.DETAIL.value)
  @ApiParam({ name: 'id', description: 'ID thời khóa biểu' })
  @HttpCode(HttpStatus.OK)
  async findOne(@Param('id') id: string): Promise<StandardEntity> {
    return await this.standardService.findOne(id, StandardType.Timetable);
  }

  @Put('batch-update')
  @ApiOperation({ summary: PERMISSIONS.TIMETABLE.BATCH_UPDATE.description })
  @Permissions(PERMISSIONS.TIMETABLE.BATCH_UPDATE.value)
  @HttpCode(HttpStatus.OK)
  async batchUpdateTimetables(@Body() dto: UpdateExpectedStandardsBatchDto) {
    return await this.standardService.batchUpdate(dto, StandardType.Timetable);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.TIMETABLE.UPDATE.description })
  @Permissions(PERMISSIONS.TIMETABLE.UPDATE.value)
  @ApiParam({ name: 'id', description: 'ID thời khóa biểu' })
  @HttpCode(HttpStatus.OK)
  async update(@Param('id') id: string, @Body() updateTimetableDto: UpdateStandardDto): Promise<StandardEntity> {
    return await this.standardService.update(id, updateTimetableDto, StandardType.Timetable);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.TIMETABLE.DELETE.description })
  @Permissions(PERMISSIONS.TIMETABLE.DELETE.value)
  @ApiParam({ name: 'id', description: 'ID thời khóa biểu' })
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string) {
    return await this.standardService.remove(id, StandardType.Timetable);
  }
}
