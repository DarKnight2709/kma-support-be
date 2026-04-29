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
import { ExcelFileValidator } from 'src/modules/timetable/excel-file.validator';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import {
  CreateRaDeCoiThiChamThiDto,
  RaDeCoiThiChamThiApprovalQueryDto,
  RaDeCoiThiChamThiQueryDto,
  RDCTCTBatchApprovalActionDto,
  UpdateRaDeCoiThiChamThiDto,
  UploadRaDeCoiThiChamThiFormDto,
} from './ra-de-coi-thi-cham-thi.dto';
import { RaDeCoiThiChamThiService } from './ra-de-coi-thi-cham-thi.service';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';

@ApiTags('Ra đề/Coi thi/Chấm thi')
@Controller('ra-de-coi-thi-cham-thi')
export class RaDeCoiThiChamThiController {
  constructor(private readonly service: RaDeCoiThiChamThiService) {}

  @Get()
  @ApiOperation({ summary: PERMISSIONS.RA_DE_COI_THI_CHAM_THI.LIST.description })
  @Permissions(PERMISSIONS.RA_DE_COI_THI_CHAM_THI.LIST.value)
  async findAll(@Query() query: RaDeCoiThiChamThiQueryDto) {
    return await this.service.findAll(query);
  }

  @Get('approval')
  @ApiOperation({ summary: 'Lấy danh sách để duyệt ra đề/coi thi/chấm thi' })
  @Permissions(PERMISSIONS.RA_DE_COI_THI_CHAM_THI.BATCH_FACULTY_APPROVE.value)
  async findAllForApproval(@Query() query: RaDeCoiThiChamThiApprovalQueryDto) {
    return await this.service.findAllForApproval(query);
  }

  @Post()
  @ApiOperation({ summary: PERMISSIONS.RA_DE_COI_THI_CHAM_THI.CREATE.description })
  @Permissions(PERMISSIONS.RA_DE_COI_THI_CHAM_THI.CREATE.value)
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateRaDeCoiThiChamThiDto) {
    return await this.service.create(dto);
  }

  @Post('upload-excel')
  @ApiOperation({ summary: PERMISSIONS.RA_DE_COI_THI_CHAM_THI.UPLOAD_EXCEL.description })
  @Permissions(PERMISSIONS.RA_DE_COI_THI_CHAM_THI.UPLOAD_EXCEL.value)
  @HttpCode(HttpStatus.CREATED)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'File Excel chứa dữ liệu ra đề/coi thi/chấm thi (3 sheet: Ra đề, Coi thi, Chấm thi)',
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        academicYearId: { type: 'string', format: 'uuid', description: 'ID năm học' },
        semesterId: { type: 'string', format: 'uuid', description: 'ID kì học' },
      },
      required: ['file', 'academicYearId', 'semesterId'],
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
  async uploadExcel(
    @UploadedFile(
      new ParseFilePipe({
        validators: [new MaxFileSizeValidator({ maxSize: 100 * 1024 * 1024 }), new ExcelFileValidator()],
      }),
    )
    file: Express.Multer.File,
    @Body() formDto: UploadRaDeCoiThiChamThiFormDto,
  ) {
    return await this.service.uploadExcel(file.buffer, formDto);
  }

  @Post('batch-faculty-approve')
  @ApiOperation({ summary: PERMISSIONS.RA_DE_COI_THI_CHAM_THI.BATCH_FACULTY_APPROVE.description })
  @Permissions(PERMISSIONS.RA_DE_COI_THI_CHAM_THI.BATCH_FACULTY_APPROVE.value)
  @HttpCode(HttpStatus.OK)
  async batchFacultyApprove(
    @Body() dto: RDCTCTBatchApprovalActionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.service.batchFacultyApprove(dto, permission, isAdmin);
  }

  @Post('batch-khao-thi-approve')
  @ApiOperation({ summary: PERMISSIONS.RA_DE_COI_THI_CHAM_THI.BATCH_KHAO_THI_APPROVE.description })
  @Permissions(PERMISSIONS.RA_DE_COI_THI_CHAM_THI.BATCH_KHAO_THI_APPROVE.value)
  @HttpCode(HttpStatus.OK)
  async batchKhaoThiApprove(
    @Body() dto: RDCTCTBatchApprovalActionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.service.batchKhaoThiApprove(dto, permission, isAdmin);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.RA_DE_COI_THI_CHAM_THI.UPDATE.description })
  @Permissions(PERMISSIONS.RA_DE_COI_THI_CHAM_THI.UPDATE.value)
  @ApiParam({ name: 'id', description: 'ID bản ghi' })
  @HttpCode(HttpStatus.OK)
  async update(@Param('id') id: string, @Body() dto: UpdateRaDeCoiThiChamThiDto) {
    return await this.service.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.RA_DE_COI_THI_CHAM_THI.DELETE.description })
  @Permissions(PERMISSIONS.RA_DE_COI_THI_CHAM_THI.DELETE.value)
  @ApiParam({ name: 'id', description: 'ID bản ghi' })
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string) {
    return await this.service.remove(id);
  }
}
