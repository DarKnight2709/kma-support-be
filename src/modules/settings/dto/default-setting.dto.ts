import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNumber, IsUUID } from 'class-validator';
import { KyHoc } from 'src/shared/enums/semester.enum';

export class DefaultSettingDto {
  // Default chung cho năm học và kỳ học
  @ApiProperty({ description: 'ID năm học mặc định' })
  @IsUUID()
  academicYearId: string;

  @ApiProperty({ description: 'ID hệ đào tạo mặc định' })
  @IsUUID()
  educationalSystemId: string;

  @ApiProperty({ description: 'ID hệ đào tạo đồ án mặc định' })
  @IsUUID()
  educationalSystemProjectId: string;

  @ApiProperty({ description: 'ID hạng chứ danh nghề nghiệp mặc định' })
  @IsUUID()
  professionalRankId: string;

  @ApiProperty({ description: 'Kỳ học mặc định' })
  @IsEnum(KyHoc)
  semester: KyHoc;

  @ApiProperty({ description: 'Giới hạn mặc định' })
  @IsNumber()
  limit: number;
}
