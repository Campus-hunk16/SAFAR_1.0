import { db, withTransaction } from '../database/db.js';
import { AppError } from '../utils/AppError.js';
import { logAdminAction, type AuditContext } from './admin/audit.js';
import type { z } from 'zod';
import type { adminFeedbackQuerySchema, createFeedbackSchema, updateFeedbackSchema } from '../validators/admin.validators.js';

const COLUMNS = `f.id, f.type, f.rating, f.subject, f.message, f.status, f.admin_note AS "adminNote",
  f.created_at AS "createdAt", f.updated_at AS "updatedAt"`;

export async function submitFeedback(userId: string, input: z.infer<typeof createFeedbackSchema>) {
  const { rows } = await db().query(
    `INSERT INTO feedback AS f (user_id, type, rating, subject, message) VALUES ($1, $2, $3, $4, $5) RETURNING ${COLUMNS}`,
    [userId, input.type, input.rating ?? null, input.subject, input.message],
  );
  return rows[0];
}

/** A traveller's own feedback, including the admin's status and note. */
export async function listMyFeedback(userId: string) {
  const { rows } = await db().query(`SELECT ${COLUMNS} FROM feedback f WHERE f.user_id = $1 ORDER BY f.created_at DESC`, [userId]);
  return rows;
}

export async function listFeedbackAdmin(query: z.infer<typeof adminFeedbackQuerySchema>) {
  const params: unknown[] = [];
  const where: string[] = [];
  if (query.status) {
    params.push(query.status);
    where.push(`f.status = $${params.length}`);
  }
  if (query.type) {
    params.push(query.type);
    where.push(`f.type = $${params.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const countParams = [...params];
  params.push(query.limit, (query.page - 1) * query.limit);
  const [rows, count, summary] = await Promise.all([
    db().query(
      `SELECT ${COLUMNS}, u.full_name AS "userName", u.email AS "userEmail"
         FROM feedback f LEFT JOIN users u ON u.id = f.user_id
         ${whereSql} ORDER BY (f.status = 'new') DESC, f.created_at DESC
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    ),
    db().query<{ total: number }>(`SELECT count(*)::int AS total FROM feedback f ${whereSql}`, countParams),
    db().query(`SELECT status, count(*)::int AS count FROM feedback GROUP BY status`),
  ]);
  const total = count.rows[0].total;
  return {
    items: rows.rows,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
      byStatus: Object.fromEntries(summary.rows.map((r) => [r.status, r.count])),
    },
  };
}

export async function updateFeedbackAdmin(ctx: AuditContext, id: string, input: z.infer<typeof updateFeedbackSchema>) {
  return withTransaction(async (client) => {
    const sets: string[] = [];
    const values: unknown[] = [id];
    if (input.status !== undefined) {
      values.push(input.status);
      sets.push(`status = $${values.length}`);
    }
    if (input.adminNote !== undefined) {
      values.push(input.adminNote);
      sets.push(`admin_note = $${values.length}`);
    }
    const { rows } = await client.query(`UPDATE feedback f SET ${sets.join(', ')} WHERE f.id = $1 RETURNING ${COLUMNS}`, values);
    if (!rows[0]) throw AppError.notFound('Feedback not found');
    await logAdminAction(ctx, 'feedback.update', 'feedback', id, { status: input.status, noted: input.adminNote !== undefined }, client);
    return rows[0];
  });
}
