import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Post, Put, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { SkipPermission } from 'src/shared/decorators/protected.decorator';
import {
  BatchDeleteBuildingsDto,
  BuildingDto,
  BuildingQueryDto,
  BuildingResponseDto,
  PaginatedBuildingResponseDto,
  UpdateBuildingDto,
} from './building.dto';
import { BuildingService } from './building.service';

@ApiTags('Tòa nhà')
@Controller('buildings')
export class BuildingController {
  constructor(private readonly buildingService: BuildingService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.BUILDING.CREATE.description })
  @ApiBody({ type: BuildingDto })
  @ApiCreatedResponse({ description: 'Tạo tòa nhà thành công', type: BuildingResponseDto })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiConflictResponse({ description: 'Tòa nhà đã tồn tại' })
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.BUILDING.CREATE.value)
  create(@Body() createBuildingDto: BuildingDto) {
    return this.buildingService.create(createBuildingDto);
  }

  @Get()
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.BUILDING.LIST.description })
  @ApiOkResponse({ description: 'Lấy danh sách tòa nhà thành công', type: PaginatedBuildingResponseDto })
  @ApiBadRequestResponse({ description: 'Tham số truy vấn không hợp lệ' })
  @Permissions(PERMISSIONS.BUILDING.LIST.value)
  findAll(@Query() queryDto: BuildingQueryDto) {
    return this.buildingService.findAll(queryDto);
  }

  @Put()
  @ApiOperation({ summary: PERMISSIONS.BUILDING.UPDATE.description })
  @ApiBody({ type: UpdateBuildingDto })
  @ApiOkResponse({ description: 'Cập nhật danh sách tòa nhà thành công', type: [BuildingResponseDto] })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy một hoặc nhiều tòa nhà' })
  @ApiConflictResponse({ description: 'Tòa nhà đã tồn tại' })
  @Permissions(PERMISSIONS.BUILDING.UPDATE.value)
  update(@Body() body: UpdateBuildingDto) {
    return this.buildingService.update(body);
  }

  @Delete()
  @ApiOperation({ summary: PERMISSIONS.BUILDING.DELETE.description })
  @ApiBody({ type: BatchDeleteBuildingsDto })
  @ApiOkResponse({
    description: 'Xóa danh sách tòa nhà thành công',
    schema: { type: 'array', items: { type: 'string', format: 'uuid' } },
  })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy một hoặc nhiều tòa nhà' })
  @ApiConflictResponse({ description: 'Tòa nhà đang được liên kết với dữ liệu khác' })
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.BUILDING.DELETE.value)
  hardRemove(@Body() body: BatchDeleteBuildingsDto) {
    return this.buildingService.remove(body.ids);
  }
}
