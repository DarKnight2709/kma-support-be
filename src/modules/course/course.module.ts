import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CourseEntity } from 'src/database/entities/course.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { SubjectEntity } from 'src/database/entities/subject.entity';
import { CourseController } from './course.controller';
import { CourseService } from './course.service';
import { SemesterEntity } from 'src/database/entities/semester.entity';

@Module({
  imports: [TypeOrmModule.forFeature([CourseEntity, FacultyDepartmentEntity, SubjectEntity, SemesterEntity])],
  controllers: [CourseController],
  providers: [CourseService],
  exports: [CourseService],
})
export class CourseModule {}
