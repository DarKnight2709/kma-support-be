import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { SkipPermission } from 'src/shared/decorators/protected.decorator';
import { IdDto } from '../../shared/dto/IdDto';
import {
  CreateLectureInvitationMoneyDto,
  QueryLectureInvitationMoneyDto,
  UpdateLectureInvitationMoneyDto,
} from './lecture-invitation-money.dto';
import { LectureInvitationMoneyService } from './lecture-invitation-money.service';

@ApiTags('Tiền mời giảng')
@Controller('lecture-invitation-money')
export class LectureInvitationMoneyController {
  constructor(private readonly lectureInvitationMoneyService: LectureInvitationMoneyService) {}

  @Post()
  @ApiOperation({ summary: PERMISSIONS.LECTURE_INVITATION_MONEY.CREATE.description })
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.LECTURE_INVITATION_MONEY.CREATE.value)
  create(@Body() createLectureInvitationMoneyDto: CreateLectureInvitationMoneyDto) {
    return this.lectureInvitationMoneyService.create(createLectureInvitationMoneyDto);
  }

  @Get()
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.LECTURE_INVITATION_MONEY.LIST.description })
  @Permissions(PERMISSIONS.LECTURE_INVITATION_MONEY.LIST.value)
  findAll(@Query() queryDto: QueryLectureInvitationMoneyDto) {
    return this.lectureInvitationMoneyService.findAll(queryDto);
  }

  @Put(':id')
  @ApiOperation({ summary: PERMISSIONS.LECTURE_INVITATION_MONEY.UPDATE.description })
  @Permissions(PERMISSIONS.LECTURE_INVITATION_MONEY.UPDATE.value)
  update(@Param() params: IdDto, @Body() updateLectureInvitationMoneyDto: UpdateLectureInvitationMoneyDto) {
    return this.lectureInvitationMoneyService.update(params.id, updateLectureInvitationMoneyDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: PERMISSIONS.LECTURE_INVITATION_MONEY.DELETE.description })
  @Permissions(PERMISSIONS.LECTURE_INVITATION_MONEY.DELETE.value)
  @HttpCode(HttpStatus.OK)
  hardRemove(@Param() params: IdDto) {
    return this.lectureInvitationMoneyService.hardRemove(params.id);
  }
}
