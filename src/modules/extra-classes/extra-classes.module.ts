import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { SettingsModule } from '../settings/settings.module';
import { StandardModule } from '../standard/standard.module';
import { ExcelParserService } from '../timetable/excel-parser.service';
import { TimetableModule } from '../timetable/timetable.module';
import { ExtraClassesController } from './extra-classes.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([AcademicYearEntity, SemesterEntity]),
    SettingsModule,
    StandardModule,
    TimetableModule,
  ],
  controllers: [ExtraClassesController],
  providers: [ExcelParserService],
  exports: [],
})
export class ExtraClassesModule {}
