import { getPool, handleOptions, isDatabaseConfigured, jsonResponse } from './_db';

export default async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return handleOptions();

  if (!isDatabaseConfigured()) {
    return jsonResponse(
      {
        ok: false,
        databaseConfigured: false,
        connected: false,
        message: 'DATABASE_URL belum diatur.',
      },
      200
    );
  }

  try {
    const pool = getPool();
    await pool.query('SELECT 1');
    return jsonResponse({
      ok: true,
      databaseConfigured: true,
      connected: true,
      message: 'Terhubung ke PostgreSQL',
    });
  } catch {
    return jsonResponse(
      {
        ok: false,
        databaseConfigured: true,
        connected: false,
        message: 'Gagal terhubung ke PostgreSQL',
      },
      500
    );
  }
};
