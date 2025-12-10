import { Type } from 'class-transformer';
import { IsDefined, IsNumber, IsObject } from 'class-validator';
import { TuitionsProject } from 'src/shared/enums/tuitions.enum';

export class ProjectStandardHoursValueDto {
  @IsNumber()
  @Type(() => Number)
  firstLecturer: number;

  @IsNumber()
  @Type(() => Number)
  secondLecturer: number;

  @IsNumber()
  @Type(() => Number)
  total: number;
}

export class ProjectStandardHoursDto {
  @IsDefined()
  @IsObject()
  data: Record<TuitionsProject, ProjectStandardHoursValueDto>;
}
