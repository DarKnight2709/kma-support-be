import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { CreateScientificResearchTypeDto, UpdateScientificResearchTypeDto } from '../dto/scientific-research-type.dto';
import { ScientificResearchTypeService } from '../services/scientific-research-type.service';

@ApiTags('Scientific Research Types - Loại nghiên cứu khoa học')
@Controller('scientific-research-types')
export class ScientificResearchTypeController {
  constructor(private readonly typeService: ScientificResearchTypeService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.SCIENTIFIC_RESEARCH_TYPE.CREATE.description })
  @Permissions(PERMISSIONS.SCIENTIFIC_RESEARCH_TYPE.CREATE.value)
  @ApiBody({ type: CreateScientificResearchTypeDto })
  create(@Body() dto: CreateScientificResearchTypeDto) {
    return this.typeService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: PERMISSIONS.SCIENTIFIC_RESEARCH_TYPE.LIST.description })
  @Permissions(PERMISSIONS.SCIENTIFIC_RESEARCH_TYPE.LIST.value)
  findAll() {
    return this.typeService.findAll();
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.SCIENTIFIC_RESEARCH_TYPE.UPDATE.description })
  @Permissions(PERMISSIONS.SCIENTIFIC_RESEARCH_TYPE.UPDATE.value)
  @ApiParam({ name: 'id', description: 'ID loại nghiên cứu khoa học' })
  @ApiBody({ type: UpdateScientificResearchTypeDto })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateScientificResearchTypeDto) {
    return this.typeService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.SCIENTIFIC_RESEARCH_TYPE.DELETE.description })
  @Permissions(PERMISSIONS.SCIENTIFIC_RESEARCH_TYPE.DELETE.value)
  @ApiParam({ name: 'id', description: 'ID loại nghiên cứu khoa học' })
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.typeService.remove(id);
  }
}
