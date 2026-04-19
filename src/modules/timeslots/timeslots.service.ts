import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { TimeSlotEntity } from 'src/database/entities/timeslot.entity';
import sortEdges from 'src/shared/utils/sortEdges';
import { Repository } from 'typeorm';

@Injectable()
export class TimeslotsService {
  constructor(
    @InjectRepository(TimeSlotEntity)
    private readonly timeSlotRepository: Repository<TimeSlotEntity>,
  ) {}

  async getAllTimeSlots(): Promise<string[]> {
    const rows = await this.timeSlotRepository
      .createQueryBuilder('ts')
      .select('DISTINCT ts.timeSlot', 'timeSlot')
      .orderBy('ts.timeSlot', 'ASC')
      .getRawMany<{ timeSlot: string }>();

    return sortEdges(rows.map((r) => r.timeSlot));
  }
}
