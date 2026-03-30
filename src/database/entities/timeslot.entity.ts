import { ApiHideProperty } from '@nestjs/swagger';
import { Exclude } from 'class-transformer';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { DayOfWeek } from '../../shared/enums/day-of-week.enum';
import { ClassroomEntity } from './classrooms.entity';
import { AbstractEntity } from 'src/database/base/abstract.entity';

@Entity('tbl_timeslots')
export class TimeSlotEntity extends AbstractEntity {
  @Column({
    name: 'end_date',
    type: 'date',
    comment: 'Ngày kết thúc',
  })
  endDate!: Date;

  @Column({
    name: 'start_date',
    type: 'date',
    comment: 'Ngày bắt đầu',
  })
  startDate!: Date;

  @Column({
    name: 'day_of_week',
    type: 'enum',
    enum: DayOfWeek,
    enumName: 'day_of_week_enum',
    comment: 'Ngày trong tuần',
  })
  dayOfWeek!: DayOfWeek;

  @Column({
    name: 'time_slot',
    type: 'varchar',
    comment: 'Tiết học',
  })
  timeSlot!: string;

  @Column({
    name: 'classroom_id',
    type: 'varchar',
    comment: 'ID phòng học',
  })
  classroomId!: string;

  @ManyToOne(() => ClassroomEntity)
  @JoinColumn({ name: 'classroom_id' })
  classroom!: ClassroomEntity;

  @Exclude()
  @ApiHideProperty()
  @Column({
    name: 'standard_id',
    comment: 'ID quy chuẩn',
  })
  standardId!: string;

  @ManyToOne(() => StandardEntity, (standard) => standard.timeSlots, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'standard_id' })
  standard!: StandardEntity;
}
