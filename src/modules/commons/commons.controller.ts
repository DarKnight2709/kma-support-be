import { Controller, Get, Query } from '@nestjs/common';
import { Public } from 'src/shared/decorators/public.decorator';
import { CommonsService } from './commons.service';
import { SearchLecturerDto } from './commons.type';

@Controller('commons')
export class CommonsController {
  constructor(private readonly commonsService: CommonsService) {}

  @Get('search-users-or-visiting-lecturers')
  async searchUsersOrVisitingLecturers(@Query('keyword') keyword: string) {
    return await this.commonsService.searchLecturerOrUser(keyword);
  }

  @Public()
  @Get('search-lecturers-by-keywords')
  async searchLecturersByKeywords(@Query() query: SearchLecturerDto) {
    return await this.commonsService.searchLecturersByKeywordsV2(
      query.keywords,
      query.page,
      query.limit,
      query.searchText,
    );
  }
}
