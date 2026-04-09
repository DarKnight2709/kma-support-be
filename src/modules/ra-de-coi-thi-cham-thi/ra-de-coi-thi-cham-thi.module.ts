import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AcademicYearEntity } from 'src/database/entities/academic-years.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { RaDeCoiThiChamThiEntity } from 'src/database/entities/ra-de-coi-thi-cham-thi.entity';
import { SemesterEntity } from 'src/database/entities/semester.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { RaDeCoiThiChamThiController } from './ra-de-coi-thi-cham-thi.controller';
import { RaDeCoiThiChamThiService } from './ra-de-coi-thi-cham-thi.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      RaDeCoiThiChamThiEntity,
      UserEntity,
      FacultyDepartmentEntity,
      AcademicYearEntity,
      SemesterEntity,
    ]),
  ],
  controllers: [RaDeCoiThiChamThiController],
  providers: [RaDeCoiThiChamThiService],
  exports: [RaDeCoiThiChamThiService],
})
export class RaDeCoiThiChamThiModule {}
