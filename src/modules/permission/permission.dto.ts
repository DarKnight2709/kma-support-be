import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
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
