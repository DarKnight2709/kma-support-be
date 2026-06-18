/* eslint-disable @typescript-eslint/no-require-imports */
import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import compression = require('compression');

@Injectable()
export class CompressionMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    compression({
      filter: (request, response) => {
        if (request.path?.includes('/ai-agent/chat/stream')) return false;
        return compression.filter(request, response);
      },
    })(req, res, next);
  }
}
