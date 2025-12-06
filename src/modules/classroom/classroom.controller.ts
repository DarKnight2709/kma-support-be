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
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { IsProtected } from 'src/shared/decorators/protected.decorator';
import {
  BuildingClassroomAvailabilityResponseDto,
  ClassroomParamDto,
  CreateClassroomDto,
  QueryClassroomAvailabilityDto,
  QueryClassroomDto,
  UpdateClassroomDto,
} from './classroom.dto';
import { ClassroomService } from './classroom.service';

@ApiTags('Phòng học')
@Controller('classrooms')
export class ClassroomController {
  constructor(private readonly classroomService: ClassroomService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo phòng học mới' })
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createClassroomDto: CreateClassroomDto) {
    return this.classroomService.create(createClassroomDto);
  }

  @Get()
  @IsProtected()
  @ApiOperation({ summary: 'Lấy danh sách phòng học' })
  findAll(@Query() queryDto: QueryClassroomDto) {
    return this.classroomService.findAll(queryDto);
  }

  @Get('availability')
  @ApiOperation({
    summary: 'Kiểm tra tình trạng phòng học của tòa nhà theo ngày và ca học',
    description:
      'Trả về danh sách tất cả phòng học của một tòa nhà trong ngày cụ thể theo ca học bắt buộc, hiển thị phòng nào trống và phòng nào đang được sử dụng.',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Thành công',
    type: BuildingClassroomAvailabilityResponseDto,
  })
  async getClassroomAvailability(
    @Query() queryDto: QueryClassroomAvailabilityDto,
  ): Promise<BuildingClassroomAvailabilityResponseDto> {
    return this.classroomService.getClassroomAvailability(queryDto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật phòng học' })
  update(
    @Param() params: ClassroomParamDto,
    @Body() updateClassroomDto: UpdateClassroomDto,
  ) {
    return this.classroomService.update(params.id, updateClassroomDto);
  }

  @Delete(':id/hard')
  @ApiOperation({ summary: 'Xóa vĩnh viễn phòng học' })
  @HttpCode(HttpStatus.OK)
  hardRemove(@Param() params: ClassroomParamDto) {
    return this.classroomService.hardRemove(params.id);
  }
}
