import { Controller, Get } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { PERMISSIONS } from 'src/shared/constants/permissions';
import { Permissions } from 'src/shared/decorators/permissions.decorator';
import { SkipPermission } from 'src/shared/decorators/protected.decorator';
import { TimeslotsService } from './timeslots.service';

@Controller('timeslots')
export class TimeslotsController {
  constructor(private readonly timeslotsService: TimeslotsService) {}

  @Get()
  @SkipPermission()
  @ApiOperation({ summary: PERMISSIONS.TIMESLOT.LIST.description })
  @Permissions(PERMISSIONS.TIMESLOT.LIST.value)
  async getAllTimeSlots(): Promise<string[]> {
    return this.timeslotsService.getAllTimeSlots();
  }
}
