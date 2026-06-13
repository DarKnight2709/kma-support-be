import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { SettingsModule } from '../settings/settings.module';
import { ExcelParserService } from './excel-parser.service';
import { TimetableController } from './timetable.controller';
import { TimetableService } from './timetable.service';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { StandardModule } from 'src/modules/standard/standard.module';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([AcademicYearEntity, SemesterEntity, FacultyDepartmentEntity]),
    SettingsModule,
    StandardModule,
  ],
  controllers: [TimetableController],
  providers: [TimetableService, ExcelParserService],
  exports: [TimetableService, ExcelParserService],
})
export class TimetableModule {}
