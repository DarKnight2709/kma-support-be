import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AcademicCredentialsEntity } from 'src/database/entities/academic-credentials.entity';
import { ExemptionPercentageEntity } from 'src/database/entities/exemption-percentage.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';
import { RoleEntity } from 'src/database/entities/role.entity';

export interface CurrentUserType {
  id: string;
  username: string;
  facultyDepartmentId: string;
  fullName: string;
  roles: RoleEntity[];
  code: string;
  facultyDepartment: FacultyDepartmentEntity;
  academicCredential: AcademicCredentialsEntity;
  exemptionPercentage: ExemptionPercentageEntity;
  salaryCoefficient: number;
  salary: number;
  position: string;
  dateOfBirth: Date;
}

export const CurrentUser = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): CurrentUserType => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);
