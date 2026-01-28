import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsProtected } from 'src/shared/decorators/protected.decorator';
import {
  CreateExemptionPercentageDto,
  QueryExemptionPercentageDto,
  UpdateExemptionPercentageDto,
} from './exemption-percentage.dto';
import { ExemptionPercentageService } from './exemption-percentage.service';
import { IdDto } from '../../shared/dto/IdDto';

@ApiTags('Phần trăm miễn giảm')
@Controller('exemption-percentages')
export class ExemptionPercentageController {
  constructor(private readonly exemptionPercentageService: ExemptionPercentageService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo phần trăm miễn giảm mới' })
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createExemptionPercentageDto: CreateExemptionPercentageDto) {
    return this.exemptionPercentageService.create(createExemptionPercentageDto);
  }

  @Get()
  @IsProtected()
  @ApiOperation({ summary: 'Lấy danh sách phần trăm miễn giảm' })
  findAll(@Query() queryDto: QueryExemptionPercentageDto) {
    return this.exemptionPercentageService.findAll(queryDto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật phần trăm miễn giảm' })
  update(@Param() params: IdDto, @Body() updateExemptionPercentageDto: UpdateExemptionPercentageDto) {
    return this.exemptionPercentageService.update(params.id, updateExemptionPercentageDto);
  }

  @Delete(':id/hard')
  @ApiOperation({ summary: 'Xóa vĩnh viễn phần trăm miễn giảm' })
  @HttpCode(HttpStatus.OK)
  hardRemove(@Param() params: IdDto) {
    return this.exemptionPercentageService.hardRemove(params.id);
  }
}
