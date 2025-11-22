import {
  Body,
  Controller,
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
import {
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { ProjectEntity } from 'src/database/entities/project.entity';
import {
  ProjectQueryDto,
  ProjectUploadDto,
  PublishProjectsDto,
  UpdateProjectDto,
  UpdateProjectsByFilterDto,
} from './project.dto';
import { ProjectService } from './project.service';
import { WordFileValidator } from './word-file.validator';
import { ProjectWordParserService } from './word-parser.service';

@ApiTags('Projects - Đồ án')
@Controller('projects')
export class ProjectController {
  constructor(
    private readonly projectService: ProjectService,
    private readonly wordParserService: ProjectWordParserService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách đồ án' })
  async findAll(@Query() query: ProjectQueryDto) {
    return await this.projectService.findAll(query);
  }

  @Post('upload-word')
  @ApiOperation({
    summary: 'Upload danh sách đồ án từ file Word',
    description:
      'Upload file Word chứa danh sách đồ án. File có thể chứa nhiều bảng với cùng cấu trúc. ' +
      'Kiểm tra unique theo tổ hợp: năm học, đợt, mã SV, tên SV, tên đề tài, ngày bắt đầu, ngày kết thúc. ' +
      'Nếu đã tồn tại thì ghi đè (update), chưa có thì thêm mới (insert). ' +
      'Tự động parse và map giảng viên hướng dẫn. ' +
      'Tự động lấy khoa từ giảng viên hướng dẫn chính.',
  })
  @HttpCode(HttpStatus.CREATED)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'File Word và thông tin đợt đồ án',
    schema: {
      type: 'object',
      required: [
        'file',
        'projectType',
        'projectBatch',
        'academicYearId',
        'decisionNumber',
        'startDate',
        'endDate',
      ],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'File Word chứa danh sách đồ án',
        },
        projectType: {
          type: 'string',
          enum: ['Cao học', 'Đại học'],
          description: 'Loại đồ án',
        },
        projectBatch: {
          type: 'integer',
          description: 'Đợt đồ án',
        },
        academicYearId: {
          type: 'string',
          format: 'uuid',
          description: 'ID năm học',
        },
        decisionNumber: {
          type: 'string',
          description: 'Số quyết định',
        },
        startDate: {
          type: 'string',
          format: 'date-time',
          description: 'Ngày bắt đầu',
        },
        endDate: {
          type: 'string',
          format: 'date-time',
          description: 'Ngày kết thúc',
        },
        notes: {
          type: 'string',
          description: 'Ghi chú',
        },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      fileFilter: (req, file, callback) => {
        file.originalname = Buffer.from(file.originalname, 'latin1')
          .toString('utf8')
          .normalize('NFC');
        callback(null, true);
      },
    }),
  )
  async uploadWord(
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: 100 * 1024 * 1024 }), // 100MB
          new WordFileValidator(),
        ],
      }),
    )
    file: Express.Multer.File,
    @Body() body: any,
  ) {
    // Parse Word file
    const wordData = await this.wordParserService.parseWordFile(file.buffer);

    // Create upload DTO
    const uploadDto: ProjectUploadDto = {
      projectType: body.projectType,
      projectBatch: parseInt(body.projectBatch),
      academicYearId: body.academicYearId,
      decisionNumber: body.decisionNumber,
      startDate: new Date(body.startDate),
      endDate: new Date(body.endDate),
      notes: body.notes || undefined,
      data: wordData,
    };

    return await this.projectService.uploadFromWord(uploadDto);
  }

  @Post('publish')
  @ApiOperation({
    summary: 'Ban hành đồ án dự kiến thành chính thức',
    description:
      'Chuyển đồ án dự kiến sang đã ban hành. ' +
      'Tự động map giảng viên hướng dẫn và cập nhật isPublished = true. ' +
      'Có thể lọc theo năm học, đợt, khoa, loại đồ án.',
  })
  @HttpCode(HttpStatus.OK)
  async publishProjects(@Body() dto: PublishProjectsDto) {
    return await this.projectService.publishProjects(dto);
  }

  @Patch('update-by-filter')
  @ApiOperation({
    summary: 'Cập nhật hàng loạt đồ án theo filter',
    description:
      'Cập nhật nhiều đồ án dự kiến cùng lúc theo filter (năm học, đợt, khoa, loại đồ án). ' +
      'Chỉ cập nhật được các đồ án dự kiến (chưa ban hành).',
  })
  @HttpCode(HttpStatus.OK)
  async updateByFilter(@Body() dto: UpdateProjectsByFilterDto) {
    return await this.projectService.updateByFilter(dto);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Cập nhật đồ án dự kiến',
    description: 'Chỉ cập nhật được đồ án dự kiến (chưa ban hành)',
  })
  @ApiParam({ name: 'id', description: 'ID đồ án' })
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id') id: string,
    @Body() updateProjectDto: UpdateProjectDto,
  ): Promise<ProjectEntity> {
    return await this.projectService.update(id, updateProjectDto);
  }
}
