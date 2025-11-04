import { Request } from 'express';

export interface IRequest extends Request {
  user: {
    id: string;
    username: string;
    fullName: string;
    facultyDepartmentId: string;
    roles: {
      id: string;
      name: string;
      isActive: boolean;
      isSystemRole: boolean;
      scopeFacultyDepartment: {
        id: string;
        name: string;
      };
      permissions: {
        id: string;
        name: string;
        path: string;
        method: string;
        module: string;
      }[];
    }[];
  };
}

export interface IRouteInfo {
  module: string;
  controller: string;
  method: string;
  path: string;
  handler: string;
}
