import { authenticate } from './_auth';
import { errorResponse, getPool, handleOptions, jsonResponse } from './_db';

export default async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return handleOptions();

  try {
    const user = await authenticate(req);
    if (user instanceof Response) return user;
    const pool = getPool();

    if (req.method === 'GET') {
      const result = await pool.query(
        `SELECT id, name, type, icon, color, is_default, created_at
         FROM categories
         WHERE user_id = $1
         ORDER BY type ASC, is_default DESC, name ASC`, [user.id]
      );
      return jsonResponse({ categories: result.rows });
    }

    if (req.method === 'POST') {
      const body = await req.json();
      const name = String(body.name ?? '').trim();
      const type = body.type === 'income' ? 'income' : body.type === 'expense' ? 'expense' : null;
      const icon = String(body.icon ?? 'Tag').trim() || 'Tag';
      const color = String(body.color ?? '#10b981').trim() || '#10b981';

      if (!name || !type) {
        return jsonResponse({ error: 'Nama dan tipe kategori wajib diisi.' }, 400);
      }

      const result = await pool.query(
        `INSERT INTO categories (user_id, name, type, icon, color, is_default)
         VALUES ($1, $2, $3, $4, $5, FALSE)
         ON CONFLICT (user_id, name, type) DO UPDATE SET icon = EXCLUDED.icon, color = EXCLUDED.color
         RETURNING id, name, type, icon, color, is_default, created_at`,
        [user.id, name, type, icon, color]
      );
      return jsonResponse({ category: result.rows[0] }, 201);
    }

    return jsonResponse({ error: 'Metode tidak diizinkan.' }, 405);
  } catch (err) {
    return errorResponse(err);
  }
};
