import type { NextFunction, Request, Response } from 'express';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      tenantId?: string;
    }
  }
}

export function tenantContext() {
  return function tenantContextMiddleware(req: Request, res: Response, next: NextFunction) {
    const requireTenant = (process.env.REQUIRE_TENANT_HEADER ?? 'true').toLowerCase() === 'true';

    // Allow public routes without tenant header
    const path = req.path ?? '';
    const isPublic = path === '/' || path.startsWith('/health');
    if (isPublic) return next();

    const tenantId = req.header('X-Tenant-Id')?.trim();
    if (requireTenant && (!tenantId || tenantId.length === 0)) {
      return res.status(400).json({
        error: {
          code: 'TENANT_REQUIRED',
          message: 'Missing required header X-Tenant-Id'
        }
      });
    }

    if (tenantId) req.tenantId = tenantId;
    return next();
  };
}

