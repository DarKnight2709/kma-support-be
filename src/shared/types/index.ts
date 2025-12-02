import { Request } from 'express';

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
