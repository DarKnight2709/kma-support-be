import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { SkipPermission } from 'src/shared/decorators/protected.decorator';
import { IdDto } from '../../shared/dto/IdDto';
import { BuildingDto, BuildingQueryDto } from './building.dto';
import { BuildingService } from './building.service';

@ApiTags('Tòa nhà')
@Controller('buildings')
export class BuildingController {
  constructor(private readonly buildingService: BuildingService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.BUILDING.CREATE.description })
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.BUILDING.CREATE.value)
  create(@Body() createBuildingDto: BuildingDto) {
    return this.buildingService.create(createBuildingDto);
  }

  @Get()
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.BUILDING.LIST.description })
  @Permissions(PERMISSIONS.BUILDING.LIST.value)
  findAll(@Query() queryDto: BuildingQueryDto) {
    return this.buildingService.findAll(queryDto);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.BUILDING.UPDATE.description })
  @Permissions(PERMISSIONS.BUILDING.UPDATE.value)
  update(@Param() params: IdDto, @Body() updateBuildingDto: BuildingDto) {
    return this.buildingService.update(params.id, updateBuildingDto);
  }
  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.BUILDING.DELETE.description })
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.BUILDING.DELETE.value)
  hardRemove(@Param() params: IdDto) {
    return this.buildingService.hardRemove(params.id);
  }
}
