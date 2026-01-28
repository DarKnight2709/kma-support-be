import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { Trim } from 'src/shared/decorators/string-trim.decorator';
import { PaginationDto } from '../../shared/dto/PaginationDto';

export class CreateLectureInvitationMoneyDto {
  @ApiProperty({
    description: 'Số tiền mời giảng',
    example: 500000,
  })
  @IsNumber()
  @IsNotEmpty()
  money: number;

  @ApiProperty({
    description: 'Hệ số lương trên',
    example: 0,
    required: false,
  })
  @IsNumber()
  @Min(0)
  salaryCoefficientAbove: number = 0;

  @ApiProperty({
    description: 'ID hệ đào tạo',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  @IsOptional()
  educationalSystemId: string;

  @ApiProperty({
    description: 'ID học hàm/học vị',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  @IsOptional()
  academicCredentialId: string;

  @ApiProperty({
    description: 'ID hạng chứ danh nghề nghiệp',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  @IsOptional()
  professionalRankId: string;
}

export class UpdateLectureInvitationMoneyDto extends CreateLectureInvitationMoneyDto {}

export class QueryLectureInvitationMoneyDto extends PaginationDto {
  @ApiProperty({
    description: 'ID hệ đào tạo để lọc',
    required: false,
  })
  @IsOptional()
  @Trim()
  @IsString()
  educationalSystemId?: string;

  @ApiProperty({
    description: 'ID học hàm/học vị để lọc',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  academicCredentialId?: string;

  @ApiProperty({
    description: 'ID hạng chứ danh nghề nghiệp để lọc',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  professionalRankId?: string;
}
