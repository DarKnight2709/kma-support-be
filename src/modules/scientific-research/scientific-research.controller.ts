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
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CreateScientificResearchDto,
  GetStatsScientificResearchDto,
  QueryScientificResearchDto,
  UpdateScientificResearchDto,
} from './scientific-research.dto';
import { ScientificResearchService } from './scientific-research.service';

@ApiTags('Nghiên cứu khoa học')
@Controller('scientific-research')
export class ScientificResearchController {
  constructor(
    private readonly scientificResearchService: ScientificResearchService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Tạo nghiên cứu khoa học mới' })
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createDto: CreateScientificResearchDto) {
    return this.scientificResearchService.create(createDto);
  }

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách nghiên cứu khoa học với filter' })
  findAll(@Query() queryDto: QueryScientificResearchDto) {
    return this.scientificResearchService.findAll(queryDto);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Thống kê NCKH' })
  getStats(@Query() queryDto: GetStatsScientificResearchDto) {
    return this.scientificResearchService.getStats(queryDto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Cập nhật nghiên cứu khoa học' })
  @HttpCode(HttpStatus.OK)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateDto: UpdateScientificResearchDto,
  ) {
    return this.scientificResearchService.update(id, updateDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Xóa nghiên cứu khoa học' })
  @HttpCode(HttpStatus.OK)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.scientificResearchService.remove(id);
  }
}
