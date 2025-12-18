import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDate,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateIf,
} from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';

export class LoginDto {
  @ApiProperty({
    description: 'Tên đăng nhập',
    example: 'admin',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  username: string;

  @ApiProperty({
    description: 'Mật khẩu',
    example: 'password123',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  password: string;
}

export class RefreshTokenDto {
  @ApiProperty({
    description: 'Refresh token',
    example: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}

export class LoginResponseDto {
  @ApiProperty({
    description: 'Access token',
    example: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...',
  })
  accessToken: string;

  @ApiProperty({
    description: 'Refresh token',
    example: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...',
  })
  refreshToken: string;
}

export class RefreshTokenResponseDto {
  @ApiProperty({
    description: 'Access token mới',
    example: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...',
  })
  accessToken: string;

  @ApiProperty({
    description: 'Refresh token mới',
    example: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...',
  })
  refreshToken: string;
}

export class LogoutResponseDto {
  @ApiProperty({
    description: 'Thông báo logout thành công',
    example: 'Đăng xuất thành công',
  })
  message: string;
}

export class UpdatePersonalInfoDto {
  @ApiProperty({
    description: 'Tên nhân viên',
    example: 'Nguyễn Văn A',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  @IsNotEmpty()
  fullName?: string;

  @ApiProperty({
    description: 'Ngày sinh',
    example: '1990-01-01',
    required: false,
  })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  dateOfBirth?: Date;

  @ApiProperty({
    description: 'ID học hàm/học vị',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
  })
  @IsOptional()
  @IsUUID('4')
  academicCredentialId?: string;

  @ApiProperty({
    description: 'Chức vụ',
    example: 'Giảng viên',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  position?: string;

  @ApiProperty({
    description: 'ID phần trăm miễn giảm',
    example: '123e4567-e89b-12d3-a456-426614174000',
    required: false,
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((o) => o.exemptionPercentageId !== null)
  @IsUUID('4')
  exemptionPercentageId?: string | null;

  @ApiProperty({
    description: 'Hệ số lương',
    example: 2.5,
    required: false,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  salaryCoefficient?: number;

  @ApiProperty({
    description: 'Mức lương',
    example: 5000000,
    required: false,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  salary?: number;
}

export class ChangePasswordDto {
  @ApiProperty({
    description: 'Mật khẩu cũ',
    example: 'oldPassword123',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  oldPassword: string;

  @ApiProperty({
    description: 'Mật khẩu mới',
    example: 'newPassword123',
  })
  @Trim()
  @IsString()
  @IsNotEmpty()
  newPassword: string;
}

