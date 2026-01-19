import { ForbiddenException } from '@nestjs/common';
import { In } from 'typeorm';

function resolveFacultyScope(
  isAdmin: boolean,
  scope: string[],
  facultyDepartmentId?: string,
) {
  if (isAdmin) {
    return facultyDepartmentId ?? undefined;
  }

  if (facultyDepartmentId && !scope.includes(facultyDepartmentId)) {
    throw new ForbiddenException('Bạn không có quyền truy cập khoa/ban này');
  }

  return facultyDepartmentId ?? In(scope);
}

export default resolveFacultyScope;
