import { Module } from '@nestjs/common';
import { ExtraClassesService } from './extra-classes.service';
import { ExtraClassesController } from './extra-classes.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { SettingsModule } from '../settings/settings.module';
import { StandardModule } from '../standard/standard.module';
import { ExcelParserService } from '../timetable/excel-parser.service';
import { TimetableModule } from '../timetable/timetable.module';

@Module({
  imports: [TypeOrmModule.forFeature([AcademicYearEntity, SemesterEntity]), SettingsModule, StandardModule, TimetableModule],
  controllers: [ExtraClassesController],
  providers: [ExtraClassesService, ExcelParserService],
  exports: [ExtraClassesService],
})
export class ExtraClassesModule {}
