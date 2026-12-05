import type { PoolClient } from 'pg';
import { db } from '../../database/db.js';

export interface AuditContext {
  adminId: string;
  ip?: string | null;
}

/** Records an administrative action. Called inside the same transaction as the change when possible. */
export async function logAdminAction(
  ctx: AuditContext,
  action: string,
  entityType: string,
  entityId: string | null,
  details: Record<string, unknown> = {},
  client: Pick<PoolClient, 'query'> = db(),
) {
  await client.query(
    `INSERT INTO admin_activity_logs (admin_id, action, entity_type, entity_id, details, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [ctx.adminId, action, entityType, entityId, JSON.stringify(details), ctx.ip?.slice(0, 45) ?? null],
  );
}
