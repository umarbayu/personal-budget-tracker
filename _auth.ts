import jwt from 'jsonwebtoken';
import { getPool, jsonResponse } from './_db';
export type User = { id: string; name: string; email: string; role: 'user' | 'admin' };
function secret() { const s = process.env.JWT_SECRET; if (!s || s.length < 32) throw new Error('JWT_SECRET harus memiliki minimal 32 karakter.'); return s; }
export function signToken(id: string) { return jwt.sign({ sub: id }, secret(), { expiresIn: '1d', algorithm: 'HS256' }); }
export async function authenticate(req: Request): Promise<User | Response> {
 const match = /^Bearer (.+)$/i.exec(req.headers.get('authorization') || '');
 if (!match) return jsonResponse({ error: 'Silakan login terlebih dahulu.' }, 401);
 let id: string; try { const p = jwt.verify(match[1], secret(), { algorithms: ['HS256'] }); if (typeof p === 'string' || typeof p.sub !== 'string') throw Error(); id = p.sub; } catch { return jsonResponse({ error: 'Sesi tidak valid atau telah berakhir.' }, 401); }
 const r = await getPool().query('SELECT id,name,email,role FROM users WHERE id=$1', [id]); return r.rows[0] || jsonResponse({ error: 'Pengguna tidak ditemukan.' }, 401);
}
