import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { SkipPermission } from 'src/shared/decorators/protected.decorator';
import { IdDto } from '../../shared/dto/IdDto';
import {
    CreateExemptionPercentageDto,
    QueryExemptionPercentageDto,
    UpdateExemptionPercentageDto,
} from './exemption-percentage.dto';
import { ExemptionPercentageService } from './exemption-percentage.service';

@ApiTags('Phần trăm miễn giảm')
@Controller('exemption-percentages')
export class ExemptionPercentageController {
  constructor(private readonly exemptionPercentageService: ExemptionPercentageService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.EXEMPTION_PERCENTAGE.CREATE.description })
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.EXEMPTION_PERCENTAGE.CREATE.value)
  create(@Body() createExemptionPercentageDto: CreateExemptionPercentageDto) {
    return this.exemptionPercentageService.create(createExemptionPercentageDto);
  }

  @Get()
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.EXEMPTION_PERCENTAGE.LIST.description })
  @Permissions(PERMISSIONS.EXEMPTION_PERCENTAGE.LIST.value)
  findAll(@Query() queryDto: QueryExemptionPercentageDto) {
    return this.exemptionPercentageService.findAll(queryDto);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.EXEMPTION_PERCENTAGE.UPDATE.description })
  @Permissions(PERMISSIONS.EXEMPTION_PERCENTAGE.UPDATE.value)
  update(@Param() params: IdDto, @Body() updateExemptionPercentageDto: UpdateExemptionPercentageDto) {
    return this.exemptionPercentageService.update(params.id, updateExemptionPercentageDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.EXEMPTION_PERCENTAGE.DELETE.description })
  @Permissions(PERMISSIONS.EXEMPTION_PERCENTAGE.DELETE.value)
  @HttpCode(HttpStatus.OK)
  hardRemove(@Param() params: IdDto) {
    return this.exemptionPercentageService.hardRemove(params.id);
  }
}
