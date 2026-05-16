import { Module } from '@nestjs/common';
import { TeachingAssignmentsService } from './teaching-assignments.service';

@Module({
  providers: [TeachingAssignmentsService],
})
export class TeachingAssignmentsModule {}
