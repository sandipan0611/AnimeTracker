const crypto = require('crypto');
const { pool } = require('./db');
const { sendJson, readBody } = require('./http');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, original] = String(stored).split(':');
  if (!salt || !original) return false;
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(original, 'hex'));
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k) cookies[k] = decodeURIComponent(v.join('='));
  }
  return cookies;
}

async function getSessionUser(req) {
  const cookies = parseCookies(req);
  const token = cookies.session_token;
  if (!token) return null;

  const { rows } = await pool.query(`
    SELECT u.id, u.username, s.expires_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = $1
  `, [token]);

  const row = rows[0];
  if (!row) return null;
  if (new Date(row.expires_at) < new Date()) {
    await pool.query('DELETE FROM sessions WHERE token = $1', [token]);
    return null;
  }
  return { id: row.id, username: row.username };
}

async function handleAuthRoutes(req, res, pathname, user) {
  if (pathname === '/api/auth/me' && req.method === 'GET') {
    sendJson(res, 200, { user });
    return true;
  }

  if (pathname === '/api/auth/register' && req.method === 'POST') {
    const { username, password } = await readBody(req);
    if (!username || !password || String(password).length < 4) {
      sendJson(res, 400, { error: 'Username and password (min 4 chars) are required' });
      return true;
    }

    const cleanName = String(username).trim();
    const existing = await pool.query('SELECT id FROM users WHERE username = $1', [cleanName]);
    if (existing.rows.length > 0) {
      sendJson(res, 409, { error: 'Username already exists' });
      return true;
    }

    const inserted = await pool.query(
      'INSERT INTO users (username, password_hash) VALUES ($1, $2) RETURNING id, username',
      [cleanName, hashPassword(String(password))]
    );
    const createdUser = inserted.rows[0];

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    await pool.query(
      'INSERT INTO sessions (token, user_id, expires_at) VALUES ($1, $2, $3)',
      [token, createdUser.id, expiresAt]
    );

    sendJson(res, 201, { user: createdUser }, {
      'Set-Cookie': `session_token=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800`
    });
    return true;
  }

  if (pathname === '/api/auth/login' && req.method === 'POST') {
    const { username, password } = await readBody(req);
    const { rows } = await pool.query('SELECT * FROM users WHERE username = $1', [String(username || '').trim()]);
    const row = rows[0];
    if (!row || !verifyPassword(String(password || ''), row.password_hash)) {
      sendJson(res, 401, { error: 'Invalid username or password' });
      return true;
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    await pool.query(
      'INSERT INTO sessions (token, user_id, expires_at) VALUES ($1, $2, $3)',
      [token, row.id, expiresAt]
    );

    sendJson(res, 200, { user: { id: row.id, username: row.username } }, {
      'Set-Cookie': `session_token=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800`
    });
    return true;
  }

  if (pathname === '/api/auth/logout' && req.method === 'POST') {
    const cookies = parseCookies(req);
    if (cookies.session_token) {
      await pool.query('DELETE FROM sessions WHERE token = $1', [cookies.session_token]);
    }
    sendJson(res, 200, { ok: true }, {
      'Set-Cookie': 'session_token=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0'
    });
    return true;
  }

  return false;
}

module.exports = { getSessionUser, handleAuthRoutes };
