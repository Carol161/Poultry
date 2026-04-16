import express, { type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';

import { pool } from './db/pool.js';
import { requestId } from './middleware/requestId.js';
import { tenantContext } from './middleware/tenantContext.js';
import { errorHandler } from './middleware/errorHandler.js';

import { healthRouter } from './routes/health.js';
import { farmsRouter } from './routes/farms.js';
import { housesRouter } from './routes/houses.js';
import { observationsRouter } from './routes/observations.js';
import { syncRouter } from './routes/sync.js';
import { batchesRouter } from './routes/batches.js';
import { feedRouter } from './routes/feed.js';
import { environmentRouter } from './routes/environment.js';
import { hatcheryRouter } from './routes/hatchery.js';
import { productionRouter } from './routes/production.js';
import { processingRouter } from './routes/processing.js';
import { inventoryRouter } from './routes/inventory.js';
import { salesRouter } from './routes/sales.js';
import { financeRouter } from './routes/finance.js';
import { workforceRouter } from './routes/workforce.js';
import { analyticsRouter } from './routes/analytics.js';
import { mobileRouter } from './routes/mobile.js';

dotenv.config();

export function createServer() {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));
  app.use(morgan('combined'));
  app.use(requestId());
  app.use(tenantContext());

  app.get('/', (_req: Request, res: Response) => {
    res.json({ name: 'poultry-ms-backend', ok: true });
  });

  app.use('/health', healthRouter);
  app.use('/farms', farmsRouter);
  app.use('/houses', housesRouter);
  app.use('/observations', observationsRouter);
  app.use('/batches', batchesRouter);
  app.use('/feed', feedRouter);
  app.use('/environment', environmentRouter);
  app.use('/hatchery', hatcheryRouter);
  app.use('/production', productionRouter);
  app.use('/processing', processingRouter);
  app.use('/inventory', inventoryRouter);
  app.use('/sales', salesRouter);
  app.use('/finance', financeRouter);
  app.use('/workforce', workforceRouter);
  app.use('/analytics', analyticsRouter);
  app.use('/mobile', mobileRouter);
  app.use('/sync', syncRouter);

  app.use(errorHandler());

  const port = Number(process.env.PORT ?? 3000);

  async function start() {
    // Validate DB connectivity early
    await pool.query('select 1 as ok');
    app.listen(port, () => {
      // eslint-disable-next-line no-console
      console.log(`API listening on http://localhost:${port}`);
    });
  }

  return { app, start };
}

