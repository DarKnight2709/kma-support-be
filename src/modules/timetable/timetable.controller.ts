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
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { CheckAcademicYearStatus } from 'src/shared/decorators/check-academic-year.decorator';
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

@ApiTags('Timetable - Thời khóa biểu')
@Controller('timetables')
export class TimetableController {
  constructor(
    private readonly timetableService: TimetableService,
    private readonly excelParserService: ExcelParserService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Lấy thời khóa biểu (danh sách các lớp học phần trong thời khoá biểu)',
  })
  async findAll(@Query() query: TimetableQueryDto) {
    return await this.timetableService.findAll(query);
  }

  @Post('upload-excel')
  @ApiOperation({ summary: 'Upload thời khóa biểu từ file Excel' })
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
  @CheckAcademicYearStatus('academicYearId', 'query')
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
  @ApiOperation({ summary: 'Xóa thời khóa biểu theo các filter' })
  @HttpCode(HttpStatus.OK)
  async deleteByFilters(@Query() query: DeleteTimetableByFiltersDto) {
    await this.timetableService.deleteByFilters(query);
    return { message: 'Xóa thời khóa biểu thành công' };
  }

  @Post('add-to-standard')
  @ApiOperation({
    summary: 'Thêm các bản ghi thời khóa biểu vào bảng quy chuẩn dự kiến',
    description:
      'Lấy tất cả các bản ghi trong timetable có isStandard = false và thêm vào bảng standard, sau đó đánh dấu isStandard = true',
  })
  @HttpCode(HttpStatus.CREATED)
  async addToStandard(@Body() addToStandardDto: AddToStandardTimetableDto) {
    return await this.timetableService.addToStandard(addToStandardDto);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Lấy thông tin lớp học phần trong thời khóa biểu theo ID của lớp học phần',
  })
  @ApiParam({ name: 'id', description: 'ID thời khóa biểu' })
  @HttpCode(HttpStatus.OK)
  async findOne(@Param('id') id: string): Promise<StandardEntity> {
    return await this.timetableService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Cập nhật lớp học phần trong thời khóa biểu' })
  @ApiParam({ name: 'id', description: 'ID thời khóa biểu' })
  @HttpCode(HttpStatus.OK)
  @CheckAcademicYearStatus('academicYearId', 'body')
  async update(@Param('id') id: string, @Body() updateTimetableDto: UpdateTimetableDto): Promise<StandardEntity> {
    return await this.timetableService.update(id, updateTimetableDto);
  }

  @Patch(':id/notes')
  @ApiOperation({
    summary: 'Cập nhật ghi chú cho lớp học phần trong thời khóa biểu',
  })
  @ApiParam({ name: 'id', description: 'ID thời khóa biểu' })
  @HttpCode(HttpStatus.OK)
  async updateNotes(@Param('id') id: string, @Body() updateNotesDto: UpdateTimetableNotesDto): Promise<StandardEntity> {
    return await this.timetableService.updateNotes(id, updateNotesDto);
  }

  @Patch('batch-update')
  @ApiOperation({
    summary: 'Cập nhật hàng loạt thời khóa biểu',
    description:
      'Cập nhật ngày bắt đầu và/hoặc ngày kết thúc cho nhiều lớp học phần trong thời khóa biểu cùng lúc. ' +
      'Có thể lọc theo khoa/phòng ban, học phần, năm học, kỳ học. ' +
      'Nếu không truyền filter sẽ cập nhật tất cả thời khóa biểu.',
  })
  @HttpCode(HttpStatus.OK)
  async batchUpdateTimetables(@Body() dto: UpdateTimetablesBatchDto) {
    return await this.timetableService.batchUpdateTimetables(dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Xóa lớp học phần trong thời khóa biểu' })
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
