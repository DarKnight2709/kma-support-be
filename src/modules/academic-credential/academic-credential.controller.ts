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
  AcademicCredentialParamDto,
  CreateAcademicCredentialDto,
  QueryAcademicCredentialDto,
  UpdateAcademicCredentialDto,
} from './academic-credential.dto';
import { AcademicCredentialService } from './academic-credential.service';

@ApiTags('Học hàm/học vị')
@Controller('academic-credentials')
export class AcademicCredentialController {
  constructor(
    private readonly academicCredentialService: AcademicCredentialService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Tạo học hàm/học vị mới' })
  @HttpCode(HttpStatus.CREATED)
  create(@Body() createAcademicCredentialDto: CreateAcademicCredentialDto) {
    return this.academicCredentialService.create(createAcademicCredentialDto);
  }

  @Get()
  @IsProtected()
  @ApiOperation({ summary: 'Lấy danh sách học hàm/học vị' })
  findAll(@Query() queryDto: QueryAcademicCredentialDto) {
    return this.academicCredentialService.findAll(queryDto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật học hàm/học vị' })
  update(
    @Param() params: AcademicCredentialParamDto,
    @Body() updateAcademicCredentialDto: UpdateAcademicCredentialDto,
  ) {
    return this.academicCredentialService.update(
      params.id,
      updateAcademicCredentialDto,
    );
  }

  @Delete(':id/hard')
  @ApiOperation({ summary: 'Xóa vĩnh viễn học hàm/học vị' })
  @HttpCode(HttpStatus.OK)
  hardRemove(@Param() params: AcademicCredentialParamDto) {
    return this.academicCredentialService.hardRemove(params.id);
  }
}
