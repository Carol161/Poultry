import { Router } from "express";
import { pool } from "../db/pool.js";

export const complianceRouter = Router();

// Create compliance document record
complianceRouter.post("/", async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const {
      farm_id,
      document_type,
      reference_no,
      issue_date,
      expiry_date,
      status,
      file_url,
      notes,
    } = req.body ?? {};

    if (!farm_id || !document_type) {
      return res
        .status(400)
        .json({
          error: {
            code: "VALIDATION",
            message: "farm_id and document_type are required",
          },
        });
    }

    // Verify farm ownership
    const farmCheck = await pool.query(
      "select id from farms where id = $1 and tenant_id = $2",
      [farm_id, tenantId],
    );
    if (farmCheck.rowCount === 0) {
      return res
        .status(404)
        .json({ error: { code: "NOT_FOUND", message: "Farm not found" } });
    }

    const r = await pool.query(
      `insert into compliance_documents 
       (tenant_id, farm_id, document_type, reference_no, issue_date, expiry_date, status, file_url, notes)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       returning *`,
      [
        tenantId,
        farm_id,
        document_type,
        reference_no ?? null,
        issue_date ?? null,
        expiry_date ?? null,
        status ?? "valid",
        file_url ?? null,
        notes ?? null,
      ],
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    next(err);
  }
});

// List compliance documents
complianceRouter.get("/", async (req, res, next) => {
  try {
    const tenantId = req.tenantId!;
    const { farm_id } = req.query;

    let query = `select * from compliance_documents where tenant_id = $1`;
    const params: any[] = [tenantId];

    if (farm_id) {
      query += ` and farm_id = $2`;
      params.push(farm_id);
    }

    query += ` order by created_at desc`;

    const r = await pool.query(query, params);
    res.json({ data: r.rows });
  } catch (err) {
    next(err);
  }
});
