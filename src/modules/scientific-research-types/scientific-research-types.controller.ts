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
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CreateScientificResearchTypeDto } from './dto/create-scientific-research-type.dto';
import { UpdateScientificResearchTypeDto } from './dto/update-scientific-research-type.dto';
import { ScientificResearchTypesService } from './scientific-research-types.service';

@ApiTags('Scientific Research Types')
@Controller('scientific-research-types')
export class ScientificResearchTypesController {
  constructor(
    private readonly scientificResearchTypesService: ScientificResearchTypesService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Tạo mới loại nghiên cứu khoa học' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Tạo thành công',
  })
  create(
    @Body() createScientificResearchTypeDto: CreateScientificResearchTypeDto,
  ) {
    return this.scientificResearchTypesService.create(
      createScientificResearchTypeDto,
    );
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Lấy danh sách tất cả loại nghiên cứu khoa học (dạng cây)',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Lấy danh sách thành công',
  })
  findAll() {
    return this.scientificResearchTypesService.findAll();
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cập nhật thông tin loại nghiên cứu khoa học' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Cập nhật thành công',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateScientificResearchTypeDto: UpdateScientificResearchTypeDto,
  ) {
    return this.scientificResearchTypesService.update(
      id,
      updateScientificResearchTypeDto,
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Xóa loại nghiên cứu khoa học' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Xóa thành công',
  })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.scientificResearchTypesService.remove(id);
  }
}
