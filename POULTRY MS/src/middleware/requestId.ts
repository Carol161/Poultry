import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      requestId?: string;
    }
  }
}

export function requestId() {
  return function requestIdMiddleware(req: Request, res: Response, next: NextFunction) {
    const incoming = req.header('X-Request-Id')?.trim();
    const id = incoming && incoming.length > 0 ? incoming : randomUUID();
    req.requestId = id;
    res.setHeader('X-Request-Id', id);
    next();
  };
}

