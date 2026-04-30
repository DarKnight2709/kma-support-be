import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsUUID } from 'class-validator';

export class ExportKeKhaiVuotGioQueryDto {
  @ApiProperty({ description: 'ID giảng viên cần xuất kê khai vượt giờ' })
  @IsUUID()
  @IsNotEmpty()
  userId!: string;

  @ApiProperty({ description: 'ID năm học cần xuất kê khai vượt giờ' })
  @IsUUID()
  @IsNotEmpty()
  academicYearId!: string;
}
