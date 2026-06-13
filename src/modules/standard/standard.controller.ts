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
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { BatchApprovalTransitionDto } from 'src/shared/dto/approval-workflow-transition.dto';
import { StandardType } from 'src/shared/enums/standard-type';
import { StandardApprovalService } from './services/standard-approval.service';
import { StandardService } from './services/standard.service';
import { StandardWordParserService } from './services/word-parser.service';
import {
  BatchDeleteStandardsDto,
  BatchUpdateOfficialStandardsDto,
  BatchUpdateStandardNotesDto,
  CreateStandardRecordDto,
  PublishOfficialStandardsDto,
  StandardInfoLecturersQueryDto,
  StandardQueryDto,
  StandardUploadDto,
  StandardUploadFormDto,
  UpdateStandardsDto,
} from './standard.dto';
import { WordFileValidator } from './word-file.validator';

@ApiTags('Standards - Quy chuẩn')
@Controller('standards')
export class StandardController {
  constructor(
    private readonly standardService: StandardService,
    private readonly wordParserService: StandardWordParserService,
    private readonly standardApprovalService: StandardApprovalService,
  ) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.STANDARD.CREATE.description })
  @Permissions(PERMISSIONS.STANDARD.CREATE.value)
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateStandardRecordDto) {
    return await this.standardService.create(dto, StandardType.Standard);
  }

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

  @Put()
  @ApiOperation({ summary: PERMISSIONS.STANDARD.UPDATE.description })
  @Permissions(PERMISSIONS.STANDARD.UPDATE.value)
  @HttpCode(HttpStatus.OK)
  async batchUpdateExpectedStandards(@Body() dto: UpdateStandardsDto) {
    return await this.standardService.batchUpdate(dto, StandardType.Standard);
  }

  @Delete()
  @ApiOperation({ summary: PERMISSIONS.STANDARD.DELETE.description })
  @Permissions(PERMISSIONS.STANDARD.DELETE.value)
  @HttpCode(HttpStatus.OK)
  async deleteByFilters(@Body() body: BatchDeleteStandardsDto) {
    await this.standardService.batchDelete(body, StandardType.Standard);
    return body.ids;
  }

  @Post('upload-word')
  @ApiOperation({ summary: PERMISSIONS.STANDARD.UPLOAD_WORD.description })
  @Permissions(PERMISSIONS.STANDARD.UPLOAD_WORD.value)
  @HttpCode(HttpStatus.CREATED)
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
    const wordData = await this.wordParserService.parseWordFile(file.buffer);
    const uploadDto: StandardUploadDto = {
      data: wordData,
      location: uploadFormDto.location,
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

  @Put('official')
  @ApiOperation({ summary: PERMISSIONS.STANDARD.UPDATE_OFFICIAL.description })
  @Permissions(PERMISSIONS.STANDARD.UPDATE_OFFICIAL.value)
  @HttpCode(HttpStatus.OK)
  async batchUpdateOfficialStandards(@Body() dto: BatchUpdateOfficialStandardsDto) {
    return await this.standardService.batchUpdateOfficialStandards(dto, StandardType.Standard);
  }

  @Put('notes')
  @ApiOperation({ summary: PERMISSIONS.STANDARD.UPDATE_NOTES.description })
  @Permissions(PERMISSIONS.STANDARD.UPDATE_NOTES.value)
  @HttpCode(HttpStatus.OK)
  async batchUpdateNotes(@Body() dto: BatchUpdateStandardNotesDto) {
    return await this.standardService.batchUpdateNotes(dto, StandardType.Standard);
  }

  // ============ APPROVAL ENDPOINTS ============

  // Khoa duyệt các quy chuẩn chính thức được chọn
  @Post('official/batch-faculty-approve')
  @ApiOperation({ summary: PERMISSIONS.STANDARD.BATCH_FACULTY_APPROVE.description })
  @Permissions(PERMISSIONS.STANDARD.BATCH_FACULTY_APPROVE.value)
  @ApiBody({ type: BatchApprovalTransitionDto })
  @HttpCode(HttpStatus.OK)
  async batchFacultyApprove(
    @Body() dto: BatchApprovalTransitionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.standardApprovalService.batchFacultyApprove(dto, permission, isAdmin, StandardType.Standard);
  }

  @Post('official/batch-training-approve')
  @ApiOperation({ summary: PERMISSIONS.STANDARD.BATCH_TRAINING_APPROVE.description })
  @Permissions(PERMISSIONS.STANDARD.BATCH_TRAINING_APPROVE.value)
  @ApiBody({ type: BatchApprovalTransitionDto })
  @HttpCode(HttpStatus.OK)
  async batchTrainingApprove(
    @Body() dto: BatchApprovalTransitionDto,
    @Query() query: StandardInfoLecturersQueryDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.standardApprovalService.batchTrainingApprove(
      dto,
      query,
      permission,
      isAdmin,
      StandardType.Standard,
    );
  }
}
