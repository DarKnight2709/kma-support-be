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
  CreateLectureInvitationMoneyDto,
  LectureInvitationMoneyParamDto,
  QueryLectureInvitationMoneyDto,
  UpdateLectureInvitationMoneyDto,
} from './lecture-invitation-money.dto';
import { LectureInvitationMoneyService } from './lecture-invitation-money.service';

@ApiTags('Tiền mời giảng')
@Controller('lecture-invitation-money')
export class LectureInvitationMoneyController {
  constructor(
    private readonly lectureInvitationMoneyService: LectureInvitationMoneyService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Tạo tiền mời giảng mới' })
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body() createLectureInvitationMoneyDto: CreateLectureInvitationMoneyDto,
  ) {
    return this.lectureInvitationMoneyService.create(
      createLectureInvitationMoneyDto,
    );
  }

  @Get()
  @IsProtected()
  @ApiOperation({ summary: 'Lấy danh sách tiền mời giảng' })
  findAll(@Query() queryDto: QueryLectureInvitationMoneyDto) {
    return this.lectureInvitationMoneyService.findAll(queryDto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật tiền mời giảng' })
  update(
    @Param() params: LectureInvitationMoneyParamDto,
    @Body() updateLectureInvitationMoneyDto: UpdateLectureInvitationMoneyDto,
  ) {
    return this.lectureInvitationMoneyService.update(
      params.id,
      updateLectureInvitationMoneyDto,
    );
  }

  @Delete(':id/hard')
  @ApiOperation({ summary: 'Xóa vĩnh viễn tiền mời giảng' })
  @HttpCode(HttpStatus.OK)
  hardRemove(@Param() params: LectureInvitationMoneyParamDto) {
    return this.lectureInvitationMoneyService.hardRemove(params.id);
  }
}
