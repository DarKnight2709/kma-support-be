import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayUnique, IsArray, IsBoolean, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { PermissionValue } from 'src/shared/constants/permissions';
import { IsBooleanCustom } from 'src/shared/decorators/is-boolean-custom.decorator';
import { IsValidPermission } from 'src/shared/decorators/is-valid-permission.validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from 'src/shared/dto/PaginationDto';

export class CreateRoleDto {
  @IsNotEmpty()
  @Trim()
  @IsString()
  name: string;

  @IsOptional()
  @Trim()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsUUID()
  scopeFacultyDepartmentId?: string;

  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @Transform(({ value }) => [...new Set(value)])
  @IsValidPermission()
  permissions: PermissionValue[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  userIds?: string[];
}

export class UpdateRoleDto {
  @IsOptional()
  @Trim()
  @IsString()
  name?: string;

  @IsOptional()
  @Trim()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsUUID()
  scopeFacultyDepartmentId?: string;

  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @Transform(({ value }) => {
    return [...new Set(value)];
  })
  @IsValidPermission()
  permissions: PermissionValue[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  userIds?: string[];
}

export class GetRolesQueryDto extends PaginationDto {
  @IsOptional()
  @Trim()
  @IsString()
  search?: string;

  @ApiProperty({
    description: 'ID của khoa',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsOptional()
  @IsUUID()
  scopeFacultyDepartmentId?: string;

  @IsOptional()
  @IsBooleanCustom()
  isSystemRole?: boolean;

  @IsOptional()
  @IsBooleanCustom()
  isActive?: boolean;
}
