import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ScientificResearchEntity } from 'src/database/entities/scientific-research.entity';
import { CurrentPermission, CurrentPermissionType } from 'src/shared/decorators/current-permission.decorator';
import { IsAdmin } from 'src/shared/decorators/is-admin.decorator';
import { BatchApprovalActionDto } from 'src/shared/dto/ApprovalActionDto.dto';
import {
  CreateScientificResearchDto,
  GetStatsScientificResearchDto,
  QueryScientificResearchDto,
  UpdateScientificResearchDto,
} from '../dto/scientific-research.dto';
import { ScientificResearchStatsService } from '../scientific-research-stats.service';
import { ScientificResearchService } from '../services/scientific-research.service';

@ApiTags('Scientific Researches - Nghiên cứu khoa học')
@Controller('scientific-researches')
export class ScientificResearchController {
  constructor(
    private readonly researchService: ScientificResearchService,
    private readonly statsService: ScientificResearchStatsService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Tạo nghiên cứu khoa học' })
  @ApiBody({ type: CreateScientificResearchDto })
  create(@Body() dto: CreateScientificResearchDto): Promise<ScientificResearchEntity> {
    return this.researchService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách nghiên cứu khoa học' })
  @ApiQuery({ type: QueryScientificResearchDto })
  findAll(@Query() query: QueryScientificResearchDto) {
    return this.researchService.findAll(query);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Cập nhật nghiên cứu khoa học' })
  @ApiParam({ name: 'id', description: 'ID nghiên cứu khoa học' })
  @ApiBody({ type: UpdateScientificResearchDto })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateScientificResearchDto,
  ): Promise<ScientificResearchEntity> {
    return this.researchService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Xóa nghiên cứu khoa học' })
  @ApiParam({ name: 'id', description: 'ID nghiên cứu khoa học' })
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.researchService.remove(id);
  }

  @Get('stats')
  @ApiOperation({
    summary: 'Thống kê nghiên cứu khoa học',
    description:
      'Thống kê NCKH theo loại (type), khoa/phòng ban (facultyDepartment), hoặc người dùng (user). ' +
      'Khi statsType = user và có userId, trả về chi tiết giờ chuẩn từng đề tài của user đó. ' +
      'Khi không có userId, trả về tổng hợp giờ chuẩn của tất cả user.',
  })
  @ApiQuery({ type: GetStatsScientificResearchDto })
  getStats(@Query() query: GetStatsScientificResearchDto) {
    return this.statsService.getStats(query);
  }

  @Post('batch-faculty-approve')
  @ApiOperation({
    summary: 'Duyệt batch nghiên cứu khoa học của khoa',
  })
  @ApiBody({ type: BatchApprovalActionDto })
  async batchFacultyApprove(
    @Body() dto: BatchApprovalActionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.researchService.batchFacultyApprove(dto, permission, isAdmin);
  }

  @Post('batch-training-approve')
  @ApiOperation({
    summary: 'Duyệt batch nghiên cứu khoa học của đào tạo',
  })
  @ApiBody({ type: BatchApprovalActionDto })
  async batchTrainingApprove(
    @Body() dto: BatchApprovalActionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.researchService.batchTrainingApprove(dto, permission, isAdmin);
  }

  @Post('batch-academy-approve')
  @ApiOperation({
    summary: 'Duyệt batch nghiên cứu khoa học của học viện',
  })
  @ApiBody({ type: BatchApprovalActionDto })
  async batchAcademyApprove(
    @Body() dto: BatchApprovalActionDto,
    @CurrentPermission() permission: CurrentPermissionType,
    @IsAdmin() isAdmin: boolean,
  ) {
    return await this.researchService.batchAcademyApprove(dto, permission, isAdmin);
  }
}
