import {
  BadRequestException,
  CallHandler,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NestInterceptor,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { DataSource } from 'typeorm';
import { ACADEMIC_YEAR_KEY_METADATA, AcademicYearCheckOptions } from '../decorators/check-academic-year.decorator';
import { AcademicYearEntity } from '../../database/entities/academic-years.entity';
import { EntityStatus } from '../enums/entity-status';

@Injectable()
export class AcademicYearStatusInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly dataSouce: DataSource,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<any>> {
    const options = this.reflector.getAllAndOverride<AcademicYearCheckOptions>(ACADEMIC_YEAR_KEY_METADATA, [
      context.getHandler(),
      context.getClass(),
    ]);

    // Nếu route không có decorator thì bỏ qua
    if (!options) {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest();
    const { key, in: source } = options;

    // Lấy academicYearId từ query hoặc body tuỳ theo cấu hình
    const sourceData = source === 'query' ? request.query : request.body;
    const academicYearId = this.getNestedValue(sourceData, key);

    if (!academicYearId) {
      throw new BadRequestException(`Thiếu dữ liệu để xác định năm học.`);
    }

    // Truy vấn năm học, chỉ select các field cần thiết để tối ưu
    const academicYear = await this.dataSouce.getRepository(AcademicYearEntity).findOne({
      where: { id: academicYearId },
      select: {
        id: true,
        yearCode: true,
        status: true,
      },
    });

    if (!academicYear) {
      throw new NotFoundException(`Không tìm thấy năm học.`);
    }

    // Kiểm tra status — chỉ cho phép thao tác khi năm học đang OPEN
    if (academicYear.status !== EntityStatus.OPEN) {
      throw new ForbiddenException(
        `Năm học "${academicYear.yearCode}" đang bị khoá (locked). Không thể thực hiện thao tác chỉnh sửa hoặc xoá.`,
      );
    }

    // Đính kèm thông tin năm học vào request để controller/service có thể dùng lại nếu cần
    request.academicYear = academicYear;

    return next.handle();
  }

  private getNestedValue(obj: any, path: string) {
    return path.split('.').reduce((acc, key) => acc?.[key], obj);
  }
}
