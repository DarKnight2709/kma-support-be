import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ExemptionPercentageEntity } from 'src/database/entities/exemption-percentage.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { RoleEntity } from 'src/database/entities/role.entity';
import { SubjectEntity } from 'src/database/entities/subject.entity';
import { UserEntity } from 'src/database/entities/user.entity';
import { FilesModule } from '../files/files.module';
import { UserController } from './user.controller';
import { UserService } from './user.service';
import { ExcelController } from 'src/modules/user/excel-ke-khai-vuot-gio/excel.controller';
import { ExcelService } from 'src/modules/user/excel-ke-khai-vuot-gio/excel.service';
import { AcademicCredentialsEntity } from 'src/database/entities/academic-credentials.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      UserEntity,
      FacultyDepartmentEntity,
      SubjectEntity,
      AcademicCredentialsEntity,
      ExemptionPercentageEntity,
      RoleEntity,
    ]),
    FilesModule,
  ],
  controllers: [UserController, ExcelController],
  providers: [UserService, ExcelService],
  exports: [UserService],
})
export class UserModule {}
