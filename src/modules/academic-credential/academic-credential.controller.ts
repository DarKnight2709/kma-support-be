import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsProtected } from 'src/shared/decorators/protected.decorator';
import { AcademicCredentialDto, AcademicCredentialQueryDto } from './academic-credential.dto';
import { AcademicCredentialService } from './academic-credential.service';
import { IdDto } from '../../shared/dto/IdDto';

@ApiTags('Học hàm/học vị')
@Controller('academic-credentials')
export class AcademicCredentialController {
  constructor(private readonly academicCredentialService: AcademicCredentialService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo học hàm/học vị mới' })
  @HttpCode(HttpStatus.CREATED)
  create(@Body() body: AcademicCredentialDto) {
    return this.academicCredentialService.create(body);
  }

  @Get()
  @IsProtected()
  @ApiOperation({ summary: 'Lấy danh sách học hàm/học vị' })
  findAll(@Query() queryDto: AcademicCredentialQueryDto) {
    return this.academicCredentialService.findAll(queryDto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật học hàm/học vị' })
  update(@Param() params: IdDto, @Body() body: AcademicCredentialDto) {
    return this.academicCredentialService.update(params.id, body);
  }

  @Delete(':id/hard')
  @ApiOperation({ summary: 'Xóa vĩnh viễn học hàm/học vị' })
  @HttpCode(HttpStatus.OK)
  hardRemove(@Param() params: IdDto) {
    return this.academicCredentialService.hardRemove(params.id);
  }
}
