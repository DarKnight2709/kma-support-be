import {
  registerDecorator,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { getAllPermissions, PermissionValue } from 'src/shared/constants/permissions';

const VALID_PERMISSION_VALUES = new Set(getAllPermissions().map((p) => p.value));

@ValidatorConstraint({ name: 'isValidPermission', async: false })
export class IsValidPermissionConstraint implements ValidatorConstraintInterface {
  validate(permissions: string[]) {
    return (permissions || []).every((p) => VALID_PERMISSION_VALUES.has(p as unknown as PermissionValue));
  }

  defaultMessage() {
    return 'permissions contains invalid value';
  }
}

export const IsValidPermission = (options?: ValidationOptions) => (object: object, propertyName: string) =>
  registerDecorator({
    target: object.constructor,
    propertyName,
    options,
    validator: IsValidPermissionConstraint,
  });
