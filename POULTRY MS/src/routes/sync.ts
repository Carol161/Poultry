import { Router } from 'express';
import { withTx } from '../db/query.js';

/**
 * Mobile sync (manual-first):
 * - Batch mutations with Idempotency-Key header per mutation
 * - Server stores processed mutation_id per tenant to avoid duplicates
 */
export const syncRouter = Router();

type Mutation = {
  mutation_id: string; // UUID from client
  entity_type:
    | 'observation_batch'
    | 'checklist_run'
    | 'visitor_log'
    | 'vehicle_log'
    | 'incident'
    | 'incident_action';
  operation: 'create' | 'update';
  payload: any;
};

syncRouter.post('/mutations', async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const mutations: Mutation[] = req.body?.mutations ?? [];

    if (!Array.isArray(mutations) || mutations.length === 0) {
      return res.status(400).json({ error: { code: 'VALIDATION', message: 'mutations[] is required' } });
    }

    const results: any[] = [];

    await withTx(async (client: any) => {
      for (const m of mutations) {
        if (!m?.mutation_id || !m?.entity_type || !m?.operation) {
          results.push({ mutation_id: m?.mutation_id ?? null, status: 'rejected', error: 'invalid mutation' });
          continue;
        }

        // Idempotency check
        const exists = await client.query(
          `select mutation_id from idempotency_keys where tenant_id = $1 and mutation_id = $2`,
          [tenantId, m.mutation_id]
        );
        if (exists.rowCount > 0) {
          results.push({ mutation_id: m.mutation_id, status: 'duplicate' });
          continue;
        }

        // Store key first (so retries don't double-apply)
        await client.query(
          `insert into idempotency_keys (tenant_id, mutation_id, entity_type, operation)
           values ($1,$2,$3,$4)`,
          [tenantId, m.mutation_id, m.entity_type, m.operation]
        );

        // For MVP: accept and store raw payload for later processing / audit.
        // You can evolve this into "apply domain mutation" per entity_type.
        await client.query(
          `insert into mutation_log (tenant_id, mutation_id, entity_type, operation, payload)
           values ($1,$2,$3,$4,$5::jsonb)`,
          [tenantId, m.mutation_id, m.entity_type, m.operation, JSON.stringify(m.payload ?? {})]
        );

        results.push({ mutation_id: m.mutation_id, status: 'accepted' });
      }
    });

    res.status(200).json({ data: results });
  } catch (err) {
    next(err);
  }
});

