import { authenticate } from './_auth';
import {
  errorResponse,
  getCurrentMonth,
  getPool,
  handleOptions,
  isValidMonth,
  jsonResponse,
} from './_db';

export default async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return handleOptions();

  try {
    const user = await authenticate(req);
    if (user instanceof Response) return user;
    const pool = getPool();
    const url = new URL(req.url);

    if (req.method === 'GET') {
      const monthParam = url.searchParams.get('month');
      const month = isValidMonth(monthParam) ? monthParam : getCurrentMonth();

      const result = await pool.query(
        `SELECT
           b.id,
           c.id AS category_id,
           c.name AS category_name,
           c.icon AS category_icon,
           c.color AS category_color,
           $1::text AS month,
           COALESCE(b.amount_limit, 0)::float8 AS amount_limit,
           COALESCE(SUM(t.amount), 0)::float8 AS spent
         FROM categories c
         LEFT JOIN budgets b
           ON b.category_id = c.id AND b.month = $1
         LEFT JOIN transactions t
           ON t.category_id = c.id
          AND t.type = 'expense'
          AND TO_CHAR(t.transaction_date, 'YYYY-MM') = $1
         WHERE c.user_id = $2 AND c.type = 'expense'
         GROUP BY b.id, c.id, c.name, c.icon, c.color, b.amount_limit
         ORDER BY (b.amount_limit IS NULL) ASC, COALESCE(b.amount_limit, 0) DESC, c.name ASC`,
        [month, user.id]
      );

      return jsonResponse({ month, budgets: result.rows });
    }

    if (req.method === 'POST' || req.method === 'PUT') {
      const body = await req.json();
      const categoryId = String(body.category_id ?? '').trim();
      const month = String(body.month ?? '').trim();
      const amountLimit = Number(body.amount_limit);

      if (!categoryId) {
        return jsonResponse({ error: 'Kategori wajib dipilih.' }, 400);
      }
      if (!isValidMonth(month)) {
        return jsonResponse({ error: 'Format bulan wajib YYYY-MM.' }, 400);
      }
      if (!Number.isFinite(amountLimit) || amountLimit <= 0) {
        return jsonResponse({ error: 'Batas anggaran harus lebih dari 0.' }, 400);
      }

      const upserted = await pool.query(
        `INSERT INTO budgets (user_id, category_id, month, amount_limit)
         SELECT $4, id, $2, $3 FROM categories WHERE id = $1 AND user_id = $4 AND type = 'expense'
         ON CONFLICT (category_id, month)
         DO UPDATE SET amount_limit = EXCLUDED.amount_limit,
                       updated_at = NOW()
         RETURNING id, category_id, month, amount_limit::float8 AS amount_limit`,
        [categoryId, month, amountLimit, user.id]
      );

      if (!upserted.rows.length) return jsonResponse({ error: 'Kategori tidak ditemukan.' }, 400);
      return jsonResponse({ budget: upserted.rows[0] });
    }

    if (req.method === 'DELETE') {
      const id = url.searchParams.get('id');
      if (!id) {
        return jsonResponse({ error: 'Parameter id wajib disertakan.' }, 400);
      }

      await pool.query('DELETE FROM budgets WHERE id = $1 AND user_id = $2', [id, user.id]);
      return jsonResponse({ deletedId: id });
    }

    return jsonResponse({ error: 'Metode tidak diizinkan.' }, 405);
  } catch (err) {
    return errorResponse(err);
  }
};
