// src/common/filters/http-exception.filter.ts

import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Request, Response } from 'express';
import { EntityNotFoundError, QueryFailedError, TypeORMError } from 'typeorm';

export interface ErrorResponse {
  errors: string | { field: string; message: string }[];
  message: string | string[];
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const { statusCode, message, error } = this.resolveException(exception);

    const body: ErrorResponse = {
      errors: error,
      message,
    };

    this.logException(exception, request, statusCode);

    response.status(statusCode).json(body);
  }

  // ─── Resolver chính ───────────────────────────────────────────────────────

  private resolveException(exception: unknown): {
    statusCode: number;
    message: string | string[];
    error: string;
  } {
    // 1. NestJS HTTP Exception (BadRequest, NotFound, Conflict, Unauthorized, ...)
    if (exception instanceof HttpException) {
      return this.handleHttpException(exception);
    }

    // 2. TypeORM Errors
    if (exception instanceof QueryFailedError) {
      return this.handleQueryFailedError(exception);
    }

    if (exception instanceof EntityNotFoundError) {
      return {
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Không tìm thấy dữ liệu',
        error: 'Not Found',
      };
    }

    if (exception instanceof TypeORMError) {
      return {
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        message: 'Lỗi cơ sở dữ liệu',
        error: 'Database Error',
      };
    }

    // 3. Native JS errors
    if (exception instanceof SyntaxError) {
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Dữ liệu JSON không hợp lệ',
        error: 'Bad Request',
      };
    }

    if (exception instanceof TypeError) {
      return {
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        message: 'Lỗi xử lý dữ liệu nội bộ',
        error: 'Internal Server Error',
      };
    }

    // 4. Unknown / unhandled
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Đã xảy ra lỗi không xác định',
      error: 'Internal Server Error',
    };
  }

  // ─── HttpException ────────────────────────────────────────────────────────

  private handleHttpException(exception: HttpException): {
    statusCode: number;
    message: string | string[];
    error: string;
  } {
    const statusCode = exception.getStatus();
    const exceptionResponse = exception.getResponse();

    // NestJS ValidationPipe trả về object
    if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
      const res = exceptionResponse as Record<string, unknown>;
      return {
        statusCode,
        message: (res.message as string | string[]) ?? exception.message,
        error: (res.errors as string) ?? exception.name,
      };
    }

    return {
      statusCode,
      message: exceptionResponse as string,
      error: exception.name,
    };
  }

  // ─── TypeORM QueryFailedError ─────────────────────────────────────────────

  private handleQueryFailedError(exception: QueryFailedError): {
    statusCode: number;
    message: string;
    error: string;
  } {
    const driverError = exception.driverError as { code?: string };
    const code = driverError?.code;

    // PostgreSQL error codes
    const pgErrorMap: Record<string, { statusCode: number; message: string }> = {
      '23505': { statusCode: HttpStatus.CONFLICT, message: 'Dữ liệu đã tồn tại (vi phạm ràng buộc duy nhất)' },
      '23503': { statusCode: HttpStatus.CONFLICT, message: 'Dữ liệu đang được sử dụng hoặc liên kết với bản ghi khác' },
      '23502': { statusCode: HttpStatus.BAD_REQUEST, message: 'Thiếu giá trị bắt buộc' },
      '23514': { statusCode: HttpStatus.BAD_REQUEST, message: 'Dữ liệu vi phạm ràng buộc kiểm tra' },
      '22001': { statusCode: HttpStatus.BAD_REQUEST, message: 'Dữ liệu vượt quá độ dài cho phép' },
      '22P02': { statusCode: HttpStatus.BAD_REQUEST, message: 'Định dạng dữ liệu không hợp lệ' },
      '42P01': { statusCode: HttpStatus.INTERNAL_SERVER_ERROR, message: 'Lỗi cấu trúc cơ sở dữ liệu' },
      '40001': { statusCode: HttpStatus.CONFLICT, message: 'Xung đột giao dịch, vui lòng thử lại' },
      '53300': { statusCode: HttpStatus.SERVICE_UNAVAILABLE, message: 'Cơ sở dữ liệu quá tải' },
    };

    if (code && pgErrorMap[code]) {
      return { error: 'Database Error', ...pgErrorMap[code] };
    }

    // MySQL error codes
    const mysqlErrorMap: Record<string, { statusCode: number; message: string }> = {
      ER_DUP_ENTRY: { statusCode: HttpStatus.CONFLICT, message: 'Dữ liệu đã tồn tại' },
      ER_NO_REFERENCED_ROW_2: { statusCode: HttpStatus.CONFLICT, message: 'Dữ liệu liên kết không tồn tại' },
      ER_ROW_IS_REFERENCED_2: { statusCode: HttpStatus.CONFLICT, message: 'Dữ liệu đang được sử dụng' },
      ER_DATA_TOO_LONG: { statusCode: HttpStatus.BAD_REQUEST, message: 'Dữ liệu vượt quá độ dài cho phép' },
    };

    if (code && mysqlErrorMap[code]) {
      return { error: 'Database Error', ...mysqlErrorMap[code] };
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Lỗi truy vấn cơ sở dữ liệu',
      error: 'Database Error',
    };
  }

  // ─── Logger ───────────────────────────────────────────────────────────────

  private logException(exception: unknown, request: Request, statusCode: number): void {
    const meta = `[${request.method}] ${request.url}`;

    if (statusCode >= 500) {
      // Server errors: log full stack
      this.logger.error(meta, exception instanceof Error ? exception.stack : exception);
    } else if (statusCode >= 400) {
      // Client errors: chỉ log message, không cần stack
      this.logger.warn(
        `${meta} → ${statusCode} | ${exception instanceof Error ? exception.message : String(exception)}`,
      );
    }
  }
}
