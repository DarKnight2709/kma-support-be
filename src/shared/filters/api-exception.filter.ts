import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { QueryFailedError } from 'typeorm';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  constructor() {}

  catch(exception: any, host: ArgumentsHost) {
    Logger.error(exception);
    if (!exception) return;
    if (exception instanceof QueryFailedError) {
      exception = new BadRequestException(
        'Lỗi khi thực hiện truy vấn cơ sở dữ liệu',
      );
    }
    const apiResponse = ApiExceptionFilter.handleException(exception);
    Logger.error(apiResponse);
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    response
      .status(
        exception && exception?.getStatus()
          ? exception.getStatus()
          : HttpStatus.INTERNAL_SERVER_ERROR,
      )
      .json(apiResponse);
  }

  static handleException(exception: HttpException) {
    const message = exception?.message ?? 'Lỗi không xác định';

    let responseDto = {
      message,
      errors: undefined,
    };

    const exceptionResponse =
      exception instanceof HttpException ? exception?.getResponse() : null;

    if (typeof exceptionResponse === 'object') {
      if (
        exception &&
        exception?.getStatus() &&
        exception.getStatus() === HttpStatus.UNPROCESSABLE_ENTITY
      ) {
        responseDto = {
          ...responseDto,
          ...exceptionResponse,
        };
      }
    }

    return responseDto;
  }
}
