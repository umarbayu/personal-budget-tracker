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
  if (req.method !== 'GET') return jsonResponse({ error: 'Metode tidak diizinkan.' }, 405);

  try {
    const user = await authenticate(req);
    if (user instanceof Response) return user;
    const pool = getPool();
    const url = new URL(req.url);
    const monthParam = url.searchParams.get('month');
    const month = isValidMonth(monthParam) ? monthParam : getCurrentMonth();

    const [balanceRes, monthlyRes, breakdownRes, trendRes] = await Promise.all([
      // 1. Total Saldo keseluruhan (All-Time)
      pool.query(`
        SELECT
          COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0)::float8 AS total_income,
          COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0)::float8 AS total_expense
        FROM transactions WHERE user_id = $1
      `, [user.id]),

      // 2. Pemasukan & Pengeluaran bulan terpilih
      pool.query(
        `SELECT
           COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0)::float8 AS monthly_income,
           COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0)::float8 AS monthly_expense
         FROM transactions
         WHERE TO_CHAR(transaction_date, 'YYYY-MM') = $1 AND user_id = $2`,
        [month, user.id]
      ),

      // 3. Distribusi pengeluaran per kategori untuk bulan terpilih
      pool.query(
        `SELECT
           c.id AS category_id,
           c.name,
           c.icon,
           c.color,
           SUM(t.amount)::float8 AS total
         FROM transactions t
         JOIN categories c ON c.id = t.category_id
         WHERE t.user_id = $2 AND t.type = 'expense'
           AND TO_CHAR(t.transaction_date, 'YYYY-MM') = $1
         GROUP BY c.id, c.name, c.icon, c.color
         ORDER BY total DESC`,
        [month, user.id]
      ),

      // 4. Tren arus kas 6 bulan terakhir (berakhir di bulan terpilih)
      pool.query(
        `WITH months AS (
           SELECT TO_CHAR(
             generate_series(
               (TO_DATE($1 || '-01', 'YYYY-MM-DD') - INTERVAL '5 months'),
               TO_DATE($1 || '-01', 'YYYY-MM-DD'),
               INTERVAL '1 month'
             ),
             'YYYY-MM'
           ) AS month_key
         )
         SELECT
           m.month_key AS month,
           COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0)::float8 AS income,
           COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0)::float8 AS expense
         FROM months m
         LEFT JOIN transactions t
           ON TO_CHAR(t.transaction_date, 'YYYY-MM') = m.month_key AND t.user_id = $2
         GROUP BY m.month_key
         ORDER BY m.month_key ASC`,
        [month, user.id]
      ),
    ]);

    const totalIncome = Number(balanceRes.rows[0]?.total_income ?? 0);
    const totalExpense = Number(balanceRes.rows[0]?.total_expense ?? 0);
    const totalBalance = totalIncome - totalExpense;

    const monthlyIncome = Number(monthlyRes.rows[0]?.monthly_income ?? 0);
    const monthlyExpense = Number(monthlyRes.rows[0]?.monthly_expense ?? 0);
    const savingsRate =
      monthlyIncome > 0
        ? Math.round(((monthlyIncome - monthlyExpense) / monthlyIncome) * 1000) / 10
        : 0;

    const categoryBreakdown = breakdownRes.rows.map((row) => ({
      category_id: row.category_id,
      name: row.name,
      icon: row.icon,
      color: row.color,
      total: Number(row.total),
      percentage:
        monthlyExpense > 0 ? Math.round((Number(row.total) / monthlyExpense) * 1000) / 10 : 0,
    }));

    return jsonResponse({
      month,
      summary: {
        totalBalance,
        monthlyIncome,
        monthlyExpense,
        savingsRate,
      },
      categoryBreakdown,
      cashflowTrend: trendRes.rows.map((row) => ({
        month: row.month,
        income: Number(row.income),
        expense: Number(row.expense),
      })),
    });
  } catch (err) {
    return errorResponse(err);
  }
};
