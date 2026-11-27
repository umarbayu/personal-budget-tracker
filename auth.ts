import bcrypt from 'bcryptjs';
import { authenticate, signToken } from './_auth';
import { errorResponse, getPool, handleOptions, jsonResponse } from './_db';
export default async (req: Request): Promise<Response> => {
 if (req.method === 'OPTIONS') return handleOptions();
 try {
 const action = new URL(req.url).pathname.split('/').filter(Boolean).pop();
 if (action === 'me' && req.method === 'GET') { const user = await authenticate(req); return user instanceof Response ? user : jsonResponse({ user }); }
 if (!['register','login'].includes(action || '') || req.method !== 'POST') return jsonResponse({ error: 'Metode tidak diizinkan.' },405);
 const body = await req.json(); const email = String(body.email || '').trim().toLowerCase(); const password = String(body.password || '');
 if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255 || password.length < 8 || new TextEncoder().encode(password).length > 72) return jsonResponse({error:'Email tidak valid atau password harus 8?72 byte.'},400);
 const pool = getPool();
 if (action === 'login') { const r = await pool.query('SELECT id,name,email,role,password_hash FROM users WHERE email=$1',[email]); const row = r.rows[0]; if (!row || !(await bcrypt.compare(password,row.password_hash))) return jsonResponse({error:'Email atau password salah.'},401); const {password_hash: _, ...user} = row; return jsonResponse({user,token:signToken(user.id)}); }
 const name = String(body.name || '').trim(); if (!name || name.length > 100) return jsonResponse({error:'Nama wajib diisi (maksimal 100 karakter).'},400);
 const hash = await bcrypt.hash(password,12); const client = await pool.connect();
 try { await client.query('BEGIN'); const r = await client.query('INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) RETURNING id,name,email,role',[name,email,hash]); const user = r.rows[0]; await client.query(`INSERT INTO categories(user_id,name,type,icon,color,is_default) VALUES ($1,'Gaji','income','Briefcase','#10b981',true),($1,'Makanan','expense','Utensils','#f97316',true),($1,'Transportasi','expense','Car','#3b82f6',true),($1,'Tagihan','expense','Zap','#eab308',true)`,[user.id]); const token = signToken(user.id); await client.query('COMMIT'); return jsonResponse({user,token},201); } catch(e) { await client.query('ROLLBACK'); if ((e as {code?: string}).code === '23505') return jsonResponse({error:'Email sudah terdaftar.'},409); throw e; } finally { client.release(); }
 } catch(e) { return errorResponse(e); }
};
