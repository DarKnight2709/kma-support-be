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
  DeleteTimetableByFiltersDto,
  TimetableQueryDto,
  TimetableUploadDto,
  TimetableUploadFormDto,
  UpdateTimetableDto,
  UpdateTimetableNotesDto,
  UpdateTimetablesBatchDto,
} from './timetable.dto';
import { TimetableService } from './timetable.service';

@ApiTags('Thời khóa biểu')
@Controller('timetables')
export class TimetableController {
  constructor(
    private readonly timetableService: TimetableService,
    private readonly excelParserService: ExcelParserService,
  ) {}

  @Get()
  @ApiOperation({ summary: PERMISSIONS.TIMETABLE.LIST.description })
  @Permissions(PERMISSIONS.TIMETABLE.LIST.value)
  async findAll(@Query() query: TimetableQueryDto) {
    return await this.timetableService.findAll(query);
  }

  @Post('upload-excel-ke-khai-vuot-gio')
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
    const excelData = await this.parseExcelFile(file);

    const uploadDto: TimetableUploadDto = {
      data: excelData,
      location: uploadFormDto.location,
      academicYearId: uploadFormDto.academicYearId,
      semesterId: uploadFormDto.semesterId,
    };

    return await this.timetableService.uploadFromExcel(uploadDto);
  }

  @Delete()
  @ApiOperation({ summary: PERMISSIONS.TIMETABLE.DELETE_BY_FILTERS.description })
  @Permissions(PERMISSIONS.TIMETABLE.DELETE_BY_FILTERS.value)
  @HttpCode(HttpStatus.OK)
  async deleteByFilters(@Query() query: DeleteTimetableByFiltersDto) {
    await this.timetableService.deleteByFilters(query);
    return { message: 'Xóa thời khóa biểu thành công' };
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
    return await this.timetableService.findOne(id);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.TIMETABLE.UPDATE.description })
  @Permissions(PERMISSIONS.TIMETABLE.UPDATE.value)
  @ApiParam({ name: 'id', description: 'ID thời khóa biểu' })
  @HttpCode(HttpStatus.OK)
  async update(@Param('id') id: string, @Body() updateTimetableDto: UpdateTimetableDto): Promise<StandardEntity> {
    return await this.timetableService.update(id, updateTimetableDto);
  }

  @Put(':id/notes')
  @ApiOperation({ summary: PERMISSIONS.TIMETABLE.UPDATE_NOTES.description })
  @Permissions(PERMISSIONS.TIMETABLE.UPDATE_NOTES.value)
  @ApiParam({ name: 'id', description: 'ID thời khóa biểu' })
  @HttpCode(HttpStatus.OK)
  async updateNotes(@Param('id') id: string, @Body() updateNotesDto: UpdateTimetableNotesDto): Promise<StandardEntity> {
    return await this.timetableService.updateNotes(id, updateNotesDto);
  }

  @Put('batch-update')
  @ApiOperation({ summary: PERMISSIONS.TIMETABLE.BATCH_UPDATE.description })
  @Permissions(PERMISSIONS.TIMETABLE.BATCH_UPDATE.value)
  @HttpCode(HttpStatus.OK)
  async batchUpdateTimetables(@Body() dto: UpdateTimetablesBatchDto) {
    return await this.timetableService.batchUpdateTimetables(dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.TIMETABLE.DELETE.description })
  @Permissions(PERMISSIONS.TIMETABLE.DELETE.value)
  @ApiParam({ name: 'id', description: 'ID thời khóa biểu' })
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string): Promise<{ message: string }> {
    await this.timetableService.remove(id);
    return { message: 'Xóa thời khóa biểu thành công' };
  }

  // Helper method to parse Excel file
  private async parseExcelFile(file: Express.Multer.File): Promise<any[]> {
    return await this.excelParserService.parseExcelFile(file.buffer);
  }
}
