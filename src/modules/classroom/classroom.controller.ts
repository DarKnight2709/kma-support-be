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
  BatchDeleteClassroomsDto,
  BuildingClassroomAvailabilityResponseDto,
  ClassroomAvailabilityQueryDto,
  ClassroomDto,
  ClassroomResponseDto,
  PaginatedClassroomResponseDto,
  QueryClassroomDto,
  UpdateClassroomDto,
} from './classroom.dto';
import { ClassroomService } from './classroom.service';

@ApiTags('Phòng học')
@Controller('classrooms')
export class ClassroomController {
  constructor(private readonly classroomService: ClassroomService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.CLASSROOM.CREATE.description })
  @ApiBody({ type: ClassroomDto })
  @ApiCreatedResponse({ description: 'Tạo phòng học thành công', type: ClassroomResponseDto })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy tòa nhà' })
  @ApiConflictResponse({ description: 'Phòng học đã tồn tại trong tòa nhà này' })
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.CLASSROOM.CREATE.value)
  create(@Body() createClassroomDto: ClassroomDto) {
    return this.classroomService.create(createClassroomDto);
  }

  @Get()
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.CLASSROOM.LIST.description })
  @ApiOkResponse({ description: 'Lấy danh sách phòng học thành công', type: PaginatedClassroomResponseDto })
  @ApiBadRequestResponse({ description: 'Tham số truy vấn không hợp lệ' })
  @Permissions(PERMISSIONS.CLASSROOM.LIST.value)
  findAll(@Query() queryDto: QueryClassroomDto) {
    return this.classroomService.findAll(queryDto);
  }

  @Get('availability')
  @ApiOperation({ summary: PERMISSIONS.CLASSROOM.AVAILABILITY.description })
  @ApiOkResponse({ description: 'Lấy trạng thái phòng học thành công', type: BuildingClassroomAvailabilityResponseDto })
  @ApiBadRequestResponse({ description: 'Tham số truy vấn không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy tòa nhà' })
  @Permissions(PERMISSIONS.CLASSROOM.AVAILABILITY.value)
  async getClassroomAvailability(@Query() queryDto: ClassroomAvailabilityQueryDto) {
    return this.classroomService.getClassroomAvailability(queryDto);
  }

  @Put()
  @ApiOperation({ summary: PERMISSIONS.CLASSROOM.UPDATE.description })
  @ApiBody({ type: UpdateClassroomDto })
  @ApiOkResponse({ description: 'Cập nhật danh sách phòng học thành công', type: [ClassroomResponseDto] })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy phòng học hoặc tòa nhà' })
  @ApiConflictResponse({ description: 'Phòng học đã tồn tại trong tòa nhà này' })
  @Permissions(PERMISSIONS.CLASSROOM.UPDATE.value)
  update(@Body() body: UpdateClassroomDto) {
    return this.classroomService.update(body);
  }

  @Delete()
  @ApiOperation({ summary: PERMISSIONS.CLASSROOM.DELETE.description })
  @ApiBody({ type: BatchDeleteClassroomsDto })
  @ApiOkResponse({
    description: 'Xóa danh sách phòng học thành công',
    schema: { type: 'array', items: { type: 'string', format: 'uuid' } },
  })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy một hoặc nhiều phòng học' })
  @ApiConflictResponse({ description: 'Phòng học đang được liên kết với dữ liệu khác' })
  @HttpCode(HttpStatus.OK)
  @Permissions(PERMISSIONS.CLASSROOM.DELETE.value)
  hardRemove(@Body() body: BatchDeleteClassroomsDto) {
    return this.classroomService.remove(body.ids);
  }
}
