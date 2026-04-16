import type { NextFunction, Request, Response } from 'express';

type ApiErrorPayload = {
  code: string;
  message: string;
  requestId?: string;
  details?: unknown;
};

export function errorHandler() {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  return function errorHandlerMiddleware(err: unknown, req: Request, res: Response, _next: NextFunction) {
    const requestId = req.requestId;

    // Default
    let status = 500;
    const payload: ApiErrorPayload = {
      code: 'INTERNAL_ERROR',
      message: 'Unexpected server error',
      requestId
    };

    // Basic pg errors
    if (typeof err === 'object' && err && 'code' in err && typeof (err as any).code === 'string') {
      payload.code = (err as any).code;
      payload.message = (err as any).message ?? payload.message;
      payload.details = (err as any).detail ?? (err as any).hint;
      status = 400;
    }

    // eslint-disable-next-line no-console
    console.error({ requestId, err });
    res.status(status).json({ error: payload });
  };
}

