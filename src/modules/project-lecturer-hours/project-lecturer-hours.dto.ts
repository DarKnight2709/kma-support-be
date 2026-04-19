import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsUUID, Min } from 'class-validator';

export class ProjectLecturerHoursDto {
  @ApiProperty({
    description: 'Số giờ giảng viên đầu tiên',
    example: 10,
  })
  @IsInt()
  @IsNotEmpty()
  @Min(0)
  firstLecturerHours: number;

  @ApiProperty({
    description: 'Số giờ giảng viên thứ hai',
    example: 5,
  })
  @IsInt()
  @IsNotEmpty()
  @Min(0)
  secondLecturerHours: number;

  @ApiProperty({
    description: 'ID hệ đào tạo',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID()
  @IsNotEmpty()
  educationalSystemId: string;
}
