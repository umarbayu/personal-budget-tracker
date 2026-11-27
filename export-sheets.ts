import { authenticate } from './_auth';
import { handleOptions, jsonResponse } from './_db';

export default async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return handleOptions();
  if (req.method !== 'POST') return jsonResponse({ error: 'Metode tidak diizinkan.' }, 405);

  try {
    const user = await authenticate(req);
    if (user instanceof Response) return user;
    const body = await req.json();
    const webhookUrl = String(
      body.webhookUrl || process.env.GOOGLE_SHEETS_WEBHOOK_URL || ''
    ).trim();

    if (!webhookUrl) {
      return jsonResponse(
        {
          error:
            'GOOGLE_SHEETS_WEBHOOK_URL belum dikonfigurasi. Isi URL Apps Script Web App Anda atau gunakan ekspor CSV/XLSX.',
        },
        400
      );
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(webhookUrl);
      if (parsedUrl.protocol !== 'https:') {
        return jsonResponse({ error: 'Webhook URL harus menggunakan protokol HTTPS.' }, 400);
      }
    } catch {
      return jsonResponse({ error: 'Format Webhook URL tidak valid.' }, 400);
    }

    const upstream = await fetch(parsedUrl.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'personal-budget-tracker',
        exportedAt: new Date().toISOString(),
        month: body.month,
        summary: body.summary,
        transactions: body.transactions ?? [],
      }),
    });

    const text = await upstream.text();
    if (!upstream.ok) {
      return jsonResponse(
        { error: `Google Sheets Webhook merespons ${upstream.status}: ${text.slice(0, 200)}` },
        502
      );
    }

    return jsonResponse({
      ok: true,
      message: 'Data berhasil dikirim ke Google Sheets!',
      response: text.slice(0, 200),
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Gagal mengirim data ke Google Sheets' },
      500
    );
  }
};
