import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, Min } from 'class-validator';

export class StandardLectureHoursDto {
  @ApiProperty({
    description: 'Số tiết giảng dạy',
    example: 8,
  })
  @IsNumber()
  @IsNotEmpty()
  @Min(1)
  lectureHours: number;

  @ApiProperty({
    description: 'Số tiết vượt giờ',
    example: 2,
  })
  @IsNumber()
  @IsNotEmpty()
  @Min(1)
  excessHours: number;

  @ApiProperty({
    description: 'Số tiết NCKH',
    example: 4,
  })
  @IsNumber()
  @IsNotEmpty()
  @Min(1)
  researchHours: number;
}

export class StandardHoursRatioDto {
  @ApiProperty({
    description: 'Tử số',
    example: 7,
  })
  @IsNumber()
  @IsNotEmpty()
  @Min(1)
  numerator: number;

  @ApiProperty({
    description: 'Mẫu số',
    example: 3,
  })
  @IsNumber()
  @IsNotEmpty()
  @Min(1)
  denominator: number;
}
