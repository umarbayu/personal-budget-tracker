import { authenticate } from './_auth';
import { errorResponse, getPool, handleOptions, isValidMonth, jsonResponse } from './_db';

const VALID_METHODS = new Set(['Tunai', 'Transfer', 'E-Wallet']);

export default async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return handleOptions();

  try {
    const user = await authenticate(req);
    if (user instanceof Response) return user;
    const pool = getPool();
    const url = new URL(req.url);

    if (req.method === 'GET') {
      const month = url.searchParams.get('month');
      const type = url.searchParams.get('type');
      const categoryId = url.searchParams.get('categoryId');
      const search = url.searchParams.get('search')?.trim();

      const conditions: string[] = ['t.user_id = $1'];
      const params: unknown[] = [user.id];

      if (month && month !== 'all') {
        if (!isValidMonth(month)) {
          return jsonResponse({ error: 'Format bulan tidak valid (gunakan YYYY-MM).' }, 400);
        }
        params.push(month);
        conditions.push(`TO_CHAR(t.transaction_date, 'YYYY-MM') = $${params.length}`);
      }

      if (type === 'income' || type === 'expense') {
        params.push(type);
        conditions.push(`t.type = $${params.length}`);
      }

      if (categoryId && categoryId !== 'all') {
        params.push(categoryId);
        conditions.push(`t.category_id = $${params.length}`);
      }

      if (search) {
        params.push(`%${search}%`);
        conditions.push(
          `(t.note ILIKE $${params.length} OR c.name ILIKE $${params.length} OR t.payment_method ILIKE $${params.length})`
        );
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

      const result = await pool.query(
        `SELECT
           t.id,
           t.category_id,
           t.type,
           t.amount::float8 AS amount,
           t.payment_method,
           TO_CHAR(t.transaction_date, 'YYYY-MM-DD') AS transaction_date,
           t.note,
           t.created_at,
           t.updated_at,
           c.name AS category_name,
           c.icon AS category_icon,
           c.color AS category_color
         FROM transactions t
         JOIN categories c ON c.id = t.category_id AND c.user_id = t.user_id
         ${whereClause}
         ORDER BY t.transaction_date DESC, t.created_at DESC`,
        params
      );

      return jsonResponse({ transactions: result.rows });
    }

    if (req.method === 'POST') {
      const body = await req.json();
      const validation = validatePayload(body);
      if (validation.error) {
        return jsonResponse({ error: validation.error }, 400);
      }

      const { categoryId, type, amount, paymentMethod, transactionDate, note } = validation.data!;
      const inserted = await pool.query(
        `WITH ins AS (
           INSERT INTO transactions (user_id, category_id, type, amount, payment_method, transaction_date, note)
           SELECT $1, id, $3, $4, $5, $6, $7 FROM categories WHERE user_id = $1 AND id = $2 AND type = $3
           RETURNING *
         )
         SELECT
           ins.id,
           ins.category_id,
           ins.type,
           ins.amount::float8 AS amount,
           ins.payment_method,
           TO_CHAR(ins.transaction_date, 'YYYY-MM-DD') AS transaction_date,
           ins.note,
           ins.created_at,
           ins.updated_at,
           c.name AS category_name,
           c.icon AS category_icon,
           c.color AS category_color
         FROM ins
         JOIN categories c ON c.id = ins.category_id`,
        [user.id, categoryId, type, amount, paymentMethod, transactionDate, note]
      );

      if (!inserted.rows.length) return jsonResponse({ error: 'Kategori tidak ditemukan.' }, 400);
      return jsonResponse({ transaction: inserted.rows[0] }, 201);
    }

    if (req.method === 'PUT') {
      const body = await req.json();
      const id = url.searchParams.get('id') ?? body.id;
      if (!id) {
        return jsonResponse({ error: 'ID transaksi wajib disertakan.' }, 400);
      }

      const validation = validatePayload(body);
      if (validation.error) {
        return jsonResponse({ error: validation.error }, 400);
      }

      const { categoryId, type, amount, paymentMethod, transactionDate, note } = validation.data!;
      const updated = await pool.query(
        `WITH upd AS (
           UPDATE transactions
           SET category_id = $2,
               type = $3,
               amount = $4,
               payment_method = $5,
               transaction_date = $6,
               note = $7,
               updated_at = NOW()
           WHERE id = $1 AND user_id = $8 AND EXISTS (SELECT 1 FROM categories WHERE id = $2 AND user_id = $8 AND type = $3)
           RETURNING *
         )
         SELECT
           upd.id,
           upd.category_id,
           upd.type,
           upd.amount::float8 AS amount,
           upd.payment_method,
           TO_CHAR(upd.transaction_date, 'YYYY-MM-DD') AS transaction_date,
           upd.note,
           upd.created_at,
           upd.updated_at,
           c.name AS category_name,
           c.icon AS category_icon,
           c.color AS category_color
         FROM upd
         JOIN categories c ON c.id = upd.category_id`,
        [id, categoryId, type, amount, paymentMethod, transactionDate, note, user.id]
      );

      if (updated.rowCount === 0) {
        return jsonResponse({ error: 'Transaksi tidak ditemukan.' }, 404);
      }

      return jsonResponse({ transaction: updated.rows[0] });
    }

    if (req.method === 'DELETE') {
      const id = url.searchParams.get('id');
      if (!id) {
        return jsonResponse({ error: 'Parameter id wajib disertakan.' }, 400);
      }

      const deleted = await pool.query('DELETE FROM transactions WHERE id = $1 AND user_id = $2 RETURNING id', [id, user.id]);
      if (deleted.rowCount === 0) {
        return jsonResponse({ error: 'Transaksi tidak ditemukan.' }, 404);
      }

      return jsonResponse({ deletedId: id });
    }

    return jsonResponse({ error: 'Metode tidak diizinkan.' }, 405);
  } catch (err) {
    return errorResponse(err);
  }
};

function validatePayload(body: Record<string, unknown>) {
  const categoryId = String(body.category_id ?? '').trim();
  const type = body.type === 'income' ? 'income' : body.type === 'expense' ? 'expense' : null;
  const amount = Number(body.amount);
  const paymentMethod = String(body.payment_method ?? '').trim();
  const transactionDate = String(body.transaction_date ?? '').trim();
  const note = String(body.note ?? '').trim();

  if (!categoryId) return { error: 'Kategori wajib dipilih.' };
  if (!type) return { error: 'Tipe transaksi harus income atau expense.' };
  if (!Number.isFinite(amount) || amount <= 0) return { error: 'Nominal harus lebih dari 0.' };
  if (!VALID_METHODS.has(paymentMethod)) {
    return { error: 'Metode pembayaran harus Tunai, Transfer, atau E-Wallet.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(transactionDate)) {
    return { error: 'Format tanggal tidak valid (YYYY-MM-DD).' };
  }

  return {
    data: { categoryId, type, amount, paymentMethod, transactionDate, note },
  };
}
