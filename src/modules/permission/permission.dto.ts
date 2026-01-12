import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';

export class UpdatePermissionDto {
  @IsNotEmpty()
  @Trim()
  @IsString()
  name: string;

  @IsOptional()
  @Trim()
  @IsString()
  description?: string;
}

export class GetPermissionsQueryDto {
  @ApiProperty({
    description: 'Số trang',
    example: 1,
    required: false,
    minimum: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiProperty({
    description: 'Số lượng bản ghi trên một trang',
    example: 10,
    required: false,
    minimum: 1,
    maximum: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number = 24;

  @IsOptional()
  @Trim()
  @IsString()
  search?: string;
}

export class GetPermissionsByRoleDto {
  @ApiProperty({
    description: 'ID của vai trò',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  roleId: string;
}

export class PermissionParamDto {
  @ApiProperty({
    description: 'ID của quyền hạn',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  id: string;
}

export class GetPermissionsByModuleDto {
  @ApiProperty({
    description: 'Tên module',
    example: 'user',
  })
  @IsNotEmpty()
  @Trim()
  @IsString()
  module: string;
}
