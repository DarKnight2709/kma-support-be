import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  MaxFileSizeValidator,
  ParseFilePipe,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { StandardService } from 'src/modules/standard/services/standard.service';
import { BatchDeleteStandardsDto, StandardQueryDto, UpdateStandardsDto } from 'src/modules/standard/standard.dto';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { StandardType } from 'src/shared/enums/standard-type';
import { ExcelFileValidator } from './excel-file.validator';
import { ExcelParserService } from './excel-parser.service';
import {
  AddToStandardTimetableDto,
  CreateTimeTableDto,
  TimetableUploadDto,
  TimetableUploadFormDto,
} from './timetable.dto';
import { TimetableService } from './timetable.service';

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

  @Put()
  @ApiOperation({ summary: PERMISSIONS.TIMETABLE.UPDATE.description })
  @Permissions(PERMISSIONS.TIMETABLE.UPDATE.value)
  @HttpCode(HttpStatus.OK)
  async batchUpdateTimetables(@Body() dto: UpdateStandardsDto) {
    return await this.standardService.batchUpdate(dto, StandardType.Timetable);
  }

  @Delete()
  @ApiOperation({ summary: PERMISSIONS.TIMETABLE.DELETE.description })
  @Permissions(PERMISSIONS.TIMETABLE.DELETE.value)
  @HttpCode(HttpStatus.OK)
  async deleteByFilters(@Query() query: BatchDeleteStandardsDto) {
    return await this.standardService.batchDelete(query, StandardType.Timetable);
  }

  @Post('upload-excel')
  @ApiOperation({ summary: PERMISSIONS.TIMETABLE.UPLOAD_EXCEL.description })
  @Permissions(PERMISSIONS.TIMETABLE.UPLOAD_EXCEL.value)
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
}
