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
  BatchDeleteLectureInvitationMoneyDto,
  LectureInvitationMoneyDto,
  LectureInvitationMoneyResponseDto,
  PaginatedLectureInvitationMoneyResponseDto,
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
  @ApiBody({ type: LectureInvitationMoneyDto })
  @ApiCreatedResponse({ description: 'Tạo tiền mời giảng thành công', type: LectureInvitationMoneyResponseDto })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy dữ liệu liên kết' })
  @ApiConflictResponse({ description: 'Tiền mời giảng đã tồn tại' })
  @HttpCode(HttpStatus.CREATED)
  @Permissions(PERMISSIONS.LECTURE_INVITATION_MONEY.CREATE.value)
  create(@Body() createLectureInvitationMoneyDto: LectureInvitationMoneyDto) {
    return this.lectureInvitationMoneyService.create(createLectureInvitationMoneyDto);
  }

  @Get()
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.LECTURE_INVITATION_MONEY.LIST.description })
  @ApiOkResponse({
    description: 'Lấy danh sách tiền mời giảng thành công',
    type: PaginatedLectureInvitationMoneyResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Tham số truy vấn không hợp lệ' })
  @Permissions(PERMISSIONS.LECTURE_INVITATION_MONEY.LIST.value)
  findAll(@Query() queryDto: QueryLectureInvitationMoneyDto) {
    return this.lectureInvitationMoneyService.findAll(queryDto);
  }

  @Put()
  @ApiOperation({ summary: PERMISSIONS.LECTURE_INVITATION_MONEY.UPDATE.description })
  @ApiBody({ type: UpdateLectureInvitationMoneyDto })
  @ApiOkResponse({
    description: 'Cập nhật danh sách tiền mời giảng thành công',
    type: [LectureInvitationMoneyResponseDto],
  })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy tiền mời giảng hoặc dữ liệu liên kết' })
  @ApiConflictResponse({ description: 'Tiền mời giảng đã tồn tại' })
  @Permissions(PERMISSIONS.LECTURE_INVITATION_MONEY.UPDATE.value)
  update(@Body() body: UpdateLectureInvitationMoneyDto) {
    return this.lectureInvitationMoneyService.update(body);
  }

  @Delete()
  @ApiOperation({ summary: PERMISSIONS.LECTURE_INVITATION_MONEY.DELETE.description })
  @ApiBody({ type: BatchDeleteLectureInvitationMoneyDto })
  @ApiOkResponse({
    description: 'Xóa danh sách tiền mời giảng thành công',
    schema: { type: 'array', items: { type: 'string', format: 'uuid' } },
  })
  @ApiBadRequestResponse({ description: 'Dữ liệu gửi lên không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Không tìm thấy một hoặc nhiều tiền mời giảng' })
  @ApiConflictResponse({ description: 'Tiền mời giảng đang được liên kết với dữ liệu khác' })
  @Permissions(PERMISSIONS.LECTURE_INVITATION_MONEY.DELETE.value)
  @HttpCode(HttpStatus.OK)
  hardRemove(@Body() body: BatchDeleteLectureInvitationMoneyDto) {
    return this.lectureInvitationMoneyService.remove(body.ids);
  }
}
