import { ensureDb, sanitizeUser } from './db.js';
import { hashPassword, verifyPassword, signToken, verifyToken } from './auth.js';

const AUTH_REQUIRED = process.env.AUTH_REQUIRED === 'true';
const MAX_BODY_BYTES = 5 * 1024 * 1024; // 5MB

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

export function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    ...SECURITY_HEADERS,
  });
  res.end(body);
}

function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') {
    return Promise.resolve(req.body);
  }
  return new Promise((resolve, reject) => {
    let bytes = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Payload too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('Invalid JSON body'), { status: 400 }));
      }
    });
    req.on('error', (err) => reject(err));
  });
}

async function getAuthUser(req, db) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload?.sub) return null;
  const row = await db.getUserById(payload.sub);
  return sanitizeUser(row);
}

export async function handleApiRequest(req, res) {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const { pathname } = url;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      ...SECURITY_HEADERS,
    });
    res.end();
    return;
  }

  try {
    const db = await ensureDb();

    if (pathname === '/api/health' && req.method === 'GET') {
      await db.ping();
      return sendJson(res, 200, {
        ok: true,
        storage: db.mode,
        timestamp: new Date().toISOString(),
      });
    }

    if (pathname === '/api/auth/login' && req.method === 'POST') {
      const { email, password } = await readJsonBody(req);
      if (!email || !password) {
        return sendJson(res, 400, { error: 'Email and password are required.' });
      }
      const row = await db.getUserByEmail(String(email).trim());
      if (!row || !verifyPassword(String(password), row.password_hash)) {
        return sendJson(res, 401, { error: 'Invalid email or password.' });
      }
      const user = sanitizeUser(row);
      const token = signToken(user);
      return sendJson(res, 200, { token, user });
    }

    if (pathname === '/api/auth/signup' && req.method === 'POST') {
      const { name, email, password, role, title, phone } = await readJsonBody(req);
      if (!name || !email || !password) {
        return sendJson(res, 400, { error: 'Name, email, and password are required.' });
      }
      if (String(password).length < 6) {
        return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
      }

      const cleanEmail = String(email).trim().toLowerCase();
      const existing = await db.getUserByEmail(cleanEmail);
      if (existing) {
        return sendJson(res, 409, { error: 'An account with this email already exists.' });
      }

      const cleanName = String(name).trim();
      const userRole = role === 'Admin' ? 'Admin' : 'User';
      const newUser = {
        id: `USR-${Date.now().toString().slice(-5)}`,
        name: cleanName,
        email: cleanEmail,
        role: userRole,
        title: title ? String(title).trim() : userRole === 'Admin' ? 'Partner / Admin' : 'Staff Member',
        phone: phone ? String(phone).trim() : '+61 2 9200 0000',
        avatar: cleanName
          .split(/\s+/)
          .map((part) => part[0] || '')
          .join('')
          .substring(0, 2)
          .toUpperCase(),
      };

      await db.createUser({
        ...newUser,
        password_hash: hashPassword(String(password)),
        created_at: new Date().toISOString(),
      });

      const token = signToken(newUser);
      return sendJson(res, 201, { token, user: newUser });
    }

    if (pathname === '/api/auth/me' && req.method === 'GET') {
      const user = await getAuthUser(req, db);
      if (!user) return sendJson(res, 401, { error: 'Unauthorized' });
      return sendJson(res, 200, { user });
    }

    if (pathname === '/api/bootstrap' && req.method === 'GET') {
      const user = await getAuthUser(req, db);
      if (AUTH_REQUIRED && !user) {
        return sendJson(res, 401, { error: 'Unauthorized' });
      }
      return sendJson(res, 200, { state: await db.getAllState(), user });
    }

    if (pathname === '/api/state/reset' && req.method === 'POST') {
      const user = await getAuthUser(req, db);
      if (AUTH_REQUIRED && !user) {
        return sendJson(res, 401, { error: 'Unauthorized' });
      }
      const state = await db.resetAllState();
      return sendJson(res, 200, { ok: true, state });
    }

    const stateMatch = pathname.match(/^\/api\/state\/([a-z0-9_]+)$/);
    if (stateMatch && req.method === 'PUT') {
      const user = await getAuthUser(req, db);
      if (AUTH_REQUIRED && !user) {
        return sendJson(res, 401, { error: 'Unauthorized' });
      }
      const key = stateMatch[1];
      const body = await readJsonBody(req);
      if (!Object.prototype.hasOwnProperty.call(body, 'value')) {
        return sendJson(res, 400, { error: 'Missing "value" property in request body.' });
      }
      await db.setStateKey(key, body.value);
      return sendJson(res, 200, { ok: true, key });
    }

    return sendJson(res, 404, { error: 'API endpoint not found.' });
  } catch (err) {
    const status = err?.status || 500;
    console.error('API Error:', err);
    return sendJson(res, status, { error: err?.message || 'Internal server error' });
  }
}
