import { Injectable, NestMiddleware } from '@nestjs/common';
import compression from 'compression';
import { NextFunction, Request, Response } from 'express';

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
