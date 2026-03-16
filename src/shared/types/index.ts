import { Request } from 'express';
import { PermissionValue } from 'src/shared/constants/permissions';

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
      permissions: PermissionValue[];
    }[];
  };
  permission: {
    scope: string[];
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
