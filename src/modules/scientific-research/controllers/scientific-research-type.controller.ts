import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { CreateScientificResearchTypeDto, UpdateScientificResearchTypeDto } from '../dto/scientific-research-type.dto';
import { ScientificResearchTypeService } from '../services/scientific-research-type.service';

@ApiTags('Scientific Research Types - Loại nghiên cứu khoa học')
@Controller('scientific-research-types')
export class ScientificResearchTypeController {
  constructor(private readonly typeService: ScientificResearchTypeService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo loại nghiên cứu khoa học' })
  @ApiBody({ type: CreateScientificResearchTypeDto })
  create(@Body() dto: CreateScientificResearchTypeDto) {
    return this.typeService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách loại nghiên cứu khoa học' })
  findAll() {
    return this.typeService.findAll();
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Cập nhật loại nghiên cứu khoa học' })
  @ApiParam({ name: 'id', description: 'ID loại nghiên cứu khoa học' })
  @ApiBody({ type: UpdateScientificResearchTypeDto })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateScientificResearchTypeDto) {
    return this.typeService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Xóa loại nghiên cứu khoa học' })
  @ApiParam({ name: 'id', description: 'ID loại nghiên cứu khoa học' })
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.typeService.remove(id);
  }
}
