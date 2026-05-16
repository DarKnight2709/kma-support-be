import { Controller, Get, Query } from '@nestjs/common';
import { CommonsService } from './commons.service';

@Controller('commons')
export class CommonsController {
  constructor(private readonly commonsService: CommonsService) {}

  @Get('search-users-or-visiting-lecturers')
  async searchUsersOrVisitingLecturers(@Query('keyword') keyword: string) {
    return await this.commonsService.searchLecturerOrUser(keyword);
  }
}
