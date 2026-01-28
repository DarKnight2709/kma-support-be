import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsProtected } from 'src/shared/decorators/protected.decorator';
import { CreateUserDto, PreviewUserCodeDto, QueryUserDto, UpdateUserDto } from './user.dto';
import { UserService } from './user.service';
import { IdDto } from '../../shared/dto/IdDto';

@ApiTags('Nhân viên')
@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo nhân viên mới' })
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createUserDto: CreateUserDto) {
    return this.userService.create(createUserDto);
  }

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách nhân viên' })
  findAll(@Query() queryDto: QueryUserDto) {
    return this.userService.findAll(queryDto);
  }

  @Get('preview-user-code')
  @IsProtected()
  @ApiOperation({ summary: 'Xem trước mã nhân viên' })
  previewUserCode(@Query() queryDto: PreviewUserCodeDto) {
    return this.userService.generateUserCode(queryDto.facultyDepartmentId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Lấy thông tin chi tiết nhân viên' })
  findOne(@Param() params: IdDto) {
    return this.userService.findOne(params.id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật nhân viên' })
  update(@Param() params: IdDto, @Body() updateUserDto: UpdateUserDto) {
    return this.userService.update(params.id, updateUserDto);
  }

  @Delete(':id/hard')
  @ApiOperation({ summary: 'Xóa vĩnh viễn nhân viên' })
  @HttpCode(HttpStatus.OK)
  hardRemove(@Param() params: IdDto) {
    return this.userService.hardRemove(params.id);
  }
}
