import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EducationalSystemEntity } from 'src/database/entities/educational-system.entity';
import { RequestToChangeLecturerInfoInStandardEntity } from 'src/database/entities/request-to-change-lecturer-info-in-standard.entity';
import { StandardEntity } from 'src/database/entities/standard.entity';
import { TimetableEntity } from 'src/database/entities/timetable.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { VisitingLecturerEntity } from 'src/database/entities/visiting-lecturer.entity';
import { RequestToChangeLecturerInfoInStandardController } from './request-to-change-lecturer-info-in-standard.controller';
import { RequestToChangeLecturerInfoInStandardService } from './request-to-change-lecturer-info-in-standard.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      RequestToChangeLecturerInfoInStandardEntity,
      StandardEntity,
      TimetableEntity,
      UserEntity,
      VisitingLecturerEntity,
      EducationalSystemEntity,
    ]),
  ],
  controllers: [RequestToChangeLecturerInfoInStandardController],
  providers: [RequestToChangeLecturerInfoInStandardService],
  exports: [RequestToChangeLecturerInfoInStandardService],
})
export class RequestToChangeLecturerInfoInStandardModule {}
