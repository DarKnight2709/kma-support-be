import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsProtected } from 'src/shared/decorators/protected.decorator';
import {
  BuildingParamDto,
  CreateBuildingDto,
  QueryBuildingDto,
  UpdateBuildingDto,
} from './building.dto';
import { BuildingService } from './building.service';

@ApiTags('Tòa nhà')
@Controller('buildings')
export class BuildingController {
  constructor(private readonly buildingService: BuildingService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo tòa nhà mới' })
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createBuildingDto: CreateBuildingDto) {
    return this.buildingService.create(createBuildingDto);
  }

  @Get()
  @IsProtected()
  @ApiOperation({ summary: 'Lấy danh sách tòa nhà' })
  findAll(@Query() queryDto: QueryBuildingDto) {
    return this.buildingService.findAll(queryDto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật tòa nhà' })
  update(
    @Param() params: BuildingParamDto,
    @Body() updateBuildingDto: UpdateBuildingDto,
  ) {
    return this.buildingService.update(params.id, updateBuildingDto);
  }
  @Delete(':id/hard')
  @ApiOperation({ summary: 'Xóa vĩnh viễn tòa nhà' })
  @HttpCode(HttpStatus.OK)
  hardRemove(@Param() params: BuildingParamDto) {
    return this.buildingService.hardRemove(params.id);
  }
}
