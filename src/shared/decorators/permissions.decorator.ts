// decorators/permissions.decorator.ts
import { SetMetadata } from '@nestjs/common';
import { PermissionValue } from '../constants/permissions';

export const PERMISSIONS_KEY = 'permissions';

export type PermissionOptions = {
  relations?: PermissionValue[];
};

export type PermissionMetadata = {
  primary: PermissionValue[];
  relations: PermissionValue[];
};

export const Permissions = (permissions: PermissionValue | PermissionValue[], options?: PermissionOptions) => {
  const primary = Array.isArray(permissions) ? permissions : [permissions];
  const relations = options?.relations ?? [];

  return SetMetadata<string, PermissionMetadata>(PERMISSIONS_KEY, {
    primary,
    relations,
  });
};
