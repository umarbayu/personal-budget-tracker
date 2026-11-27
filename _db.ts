import { Pool } from 'pg';

let pool: Pool | null = null;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

export function getPool(): Pool {
  if (!isDatabaseConfigured()) {
    throw new Error('DATABASE_URL belum dikonfigurasi di environment variables.');
  }

  if (!pool) {
    const rawUrl = process.env.DATABASE_URL!.trim();
    const useSsl = process.env.DATABASE_SSL !== 'false';

    // Hapus parameter sslmode dari URL agar pg tidak menimpa opsi ssl ({ rejectUnauthorized: false })
    // yang dibutuhkan oleh sertifikat CA khusus seperti Aiven PostgreSQL.
    let connectionString = rawUrl;
    try {
      const parsed = new URL(rawUrl);
      parsed.searchParams.delete('sslmode');
      connectionString = parsed.toString();
    } catch {
      // Gunakan rawUrl apa adanya jika format tidak standar
    }

    pool = new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      ssl: useSsl ? { rejectUnauthorized: false } : false,
    });
  }

  return pool;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8',
};

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: CORS_HEADERS,
  });
}

export function handleOptions(): Response {
  return new Response(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

export function errorResponse(err: unknown, fallbackMessage = 'Terjadi kesalahan pada server'): Response {
  console.error(fallbackMessage, err);
  const message = fallbackMessage;
  const status = !isDatabaseConfigured() ? 503 : 500;
  return jsonResponse({ error: message }, status);
}

export function getCurrentMonth(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function isValidMonth(month: string | null): month is string {
  return Boolean(month && /^\d{4}-\d{2}$/.test(month));
}
