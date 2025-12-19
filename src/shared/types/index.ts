import { Request } from 'express';
import { AcademicCredentialsEntity } from 'src/database/entities/academic-credentials.entity';
import { ExemptionPercentageEntity } from 'src/database/entities/exemption-percentage.entity';
import { FacultyDepartmentEntity } from 'src/database/entities/faculty-department.entity';

export interface IRequest extends Request {
  user: {
    id: string;
    username: string;
    fullName: string;
    facultyDepartmentId: string;
    code: string;
    roles: {
      id: string;
      name: string;
      isActive: boolean;
      isSystemRole: boolean;
      scopeFacultyDepartmentId: string | null;
      scopeFacultyDepartment: {
        id: string;
        name: string;
      } | null;
      permissions: {
        id: string;
        name: string;
        path: string;
        method: string;
        module: string;
      }[];
    }[];
    facultyDepartment: FacultyDepartmentEntity | null;
    academicCredential: AcademicCredentialsEntity | null;
    exemptionPercentage: ExemptionPercentageEntity | null;
    salaryCoefficient: number;
    salary: number;
    position: string;
    dateOfBirth: Date | undefined;
  };
  permission: {
    id: string;
    name: string;
    path: string;
    method: string;
    module: string;
    scope: string[];
    fullFacultyDepartmentIds: string[];
  };
  isAdmin: boolean;
}

export interface IRouteInfo {
  module: string;
  controller: string;
  method: string;
  path: string;
  handler: string;
}
