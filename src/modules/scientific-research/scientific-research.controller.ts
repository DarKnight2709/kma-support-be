import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CreateScientificResearchDto,
  QueryScientificResearchDto,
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
}
