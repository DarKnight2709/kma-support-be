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
  CreateEducationalSystemDto,
  EducationalSystemParamDto,
  QueryEducationalSystemDto,
  UpdateEducationalSystemDto,
} from './educational-system.dto';
import { EducationalSystemService } from './educational-system.service';

@ApiTags('Hệ đào tạo')
@Controller('educational-systems')
export class EducationalSystemController {
  constructor(
    private readonly educationalSystemService: EducationalSystemService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Tạo hệ đào tạo mới' })
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createEducationalSystemDto: CreateEducationalSystemDto) {
    return this.educationalSystemService.create(createEducationalSystemDto);
  }

  @Get()
  @IsProtected()
  @ApiOperation({ summary: 'Lấy danh sách hệ đào tạo' })
  findAll(@Query() queryDto: QueryEducationalSystemDto) {
    return this.educationalSystemService.findAll(queryDto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật hệ đào tạo' })
  update(
    @Param() params: EducationalSystemParamDto,
    @Body() updateEducationalSystemDto: UpdateEducationalSystemDto,
  ) {
    return this.educationalSystemService.update(
      params.id,
      updateEducationalSystemDto,
    );
  }

  @Delete(':id/hard')
  @ApiOperation({ summary: 'Xóa vĩnh viễn hệ đào tạo' })
  @HttpCode(HttpStatus.OK)
  hardRemove(@Param() params: EducationalSystemParamDto) {
    return this.educationalSystemService.hardRemove(params.id);
  }
}
