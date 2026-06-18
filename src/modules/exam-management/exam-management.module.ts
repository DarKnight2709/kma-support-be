import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { ExamManagementEntity } from 'src/database/entities/exam-management.entity';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { ExamManagementController } from './exam-management.controller';
import { ExamManagementService } from './exam-management.service';
import { ExamManagmentExcelService } from './exam-managment-excel.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ExamManagementEntity,
      UserEntity,
      FacultyDepartmentEntity,
      AcademicYearEntity,
      SemesterEntity,
    ]),
  ],
  controllers: [ExamManagementController],
  providers: [ExamManagementService, ExamManagmentExcelService],
  exports: [ExamManagementService],
})
export class ExamManagementModule {}
