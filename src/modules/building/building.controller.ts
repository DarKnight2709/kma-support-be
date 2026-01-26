import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsProtected } from 'src/shared/decorators/protected.decorator';
import { BuildingDto, BuildingQueryDto } from './building.dto';
import { BuildingService } from './building.service';
import { IdDto } from '../../shared/dto/IdDto';

@ApiTags('Tòa nhà')
@Controller('buildings')
export class BuildingController {
  constructor(private readonly buildingService: BuildingService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo tòa nhà mới' })
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createBuildingDto: BuildingDto) {
    return this.buildingService.create(createBuildingDto);
  }

  @Get()
  @IsProtected()
  @ApiOperation({ summary: 'Lấy danh sách tòa nhà' })
  findAll(@Query() queryDto: BuildingQueryDto) {
    return this.buildingService.findAll(queryDto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật tòa nhà' })
  update(@Param() params: IdDto, @Body() updateBuildingDto: BuildingDto) {
    return this.buildingService.update(params.id, updateBuildingDto);
  }
  @Delete(':id/hard')
  @ApiOperation({ summary: 'Xóa vĩnh viễn tòa nhà' })
  @HttpCode(HttpStatus.OK)
  hardRemove(@Param() params: IdDto) {
    return this.buildingService.hardRemove(params.id);
  }
}
