import { randomBytes } from 'node:crypto';
import { db, seedDefaults } from './db.js';
import { isValidTz } from '../shared/time.js';
import { hashPassword, verifyPassword } from './password.js';

export const COOKIE_NAME = 'boodays_session';
const SESSION_DAYS = 180;

const q = {
  insertUser: db.prepare(
    'INSERT INTO users (username, password_hash, tz, is_admin, created_at) VALUES (?, ?, ?, ?, ?)'
  ),
  userByName: db.prepare('SELECT * FROM users WHERE username = ?'),
  userById: db.prepare('SELECT id, username, tz, is_admin FROM users WHERE id = ?'),
  countUsers: db.prepare('SELECT COUNT(*) AS n FROM users'),
  insertSession: db.prepare(
    'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'
  ),
  sessionByToken: db.prepare('SELECT user_id, expires_at FROM sessions WHERE token = ?'),
  deleteSession: db.prepare('DELETE FROM sessions WHERE token = ?'),
  purgeSessions: db.prepare('DELETE FROM sessions WHERE expires_at < ?'),
  allUsers: db.prepare('SELECT id, username, tz FROM users'),
};

export const listUsers = () => q.allUsers.all();

// ─── sessions ────────────────────────────────────────────────────────────────

const createSession = (userId) => {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = Date.now() + SESSION_DAYS * 86400_000;
  q.insertSession.run(token, userId, new Date().toISOString(), expiresAt);
  return { token, expiresAt };
};

export const purgeExpiredSessions = () => q.purgeSessions.run(Date.now());

const parseCookies = (header = '') =>
  Object.fromEntries(
    header
      .split(';')
      .map((c) => c.trim())
      .filter(Boolean)
      .map((c) => {
        const i = c.indexOf('=');
        return i === -1 ? [c, ''] : [c.slice(0, i), decodeURIComponent(c.slice(i + 1))];
      })
  );

const cookieSecure = process.env.COOKIE_SECURE !== 'false';

const setSessionCookie = (res, token) => {
  const attrs = [
    `${COOKIE_NAME}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_DAYS * 86400}`,
  ];
  if (cookieSecure) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
};

const clearSessionCookie = (res) => {
  const attrs = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (cookieSecure) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
};

/**
 * Populates req.user when a valid session cookie is present. Never rejects —
 * requireAuth does that, so public routes can stay public.
 */
export const attachUser = (req, _res, next) => {
  const token = parseCookies(req.headers.cookie).boodays_session;
  if (token) {
    const session = q.sessionByToken.get(token);
    if (session && session.expires_at > Date.now()) {
      req.user = q.userById.get(session.user_id);
      req.sessionToken = token;
    }
  }
  next();
};

export const requireAuth = (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'not_authenticated' });
  next();
};

// ─── route handlers ──────────────────────────────────────────────────────────

const USERNAME_RE = /^[a-zA-Z0-9._-]{2,32}$/;

export const register = async (req, res) => {
  const signupCode = process.env.SIGNUP_CODE;
  if (!signupCode) {
    return res.status(503).json({ error: 'registration_disabled' });
  }

  const { username, password, code, tz } = req.body ?? {};

  if (typeof code !== 'string' || code !== signupCode) {
    return res.status(403).json({ error: 'bad_signup_code' });
  }
  if (typeof username !== 'string' || !USERNAME_RE.test(username)) {
    return res.status(400).json({ error: 'bad_username' });
  }
  if (typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ error: 'password_too_short' });
  }
  if (q.userByName.get(username)) {
    return res.status(409).json({ error: 'username_taken' });
  }

  const zone = typeof tz === 'string' && isValidTz(tz) ? tz : 'America/New_York';
  // The first account to exist is the admin, so Boo doesn't need a bootstrap step.
  const isAdmin = q.countUsers.get().n === 0 ? 1 : 0;

  const hash = await hashPassword(password);
  const info = q.insertUser.run(username, hash, zone, isAdmin, new Date().toISOString());
  const userId = Number(info.lastInsertRowid);
  seedDefaults(userId);

  const { token } = createSession(userId);
  setSessionCookie(res, token);
  res.status(201).json({ user: q.userById.get(userId) });
};

export const login = async (req, res) => {
  const { username, password } = req.body ?? {};
  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'bad_request' });
  }

  const row = q.userByName.get(username);
  // Hash even when the user is unknown, so a missing account and a wrong
  // password take the same amount of time.
  const ok = row
    ? await verifyPassword(password, row.password_hash)
    : await verifyPassword(password, await hashPassword('dummy-for-timing'));

  if (!row || !ok) return res.status(401).json({ error: 'bad_credentials' });

  const { token } = createSession(row.id);
  setSessionCookie(res, token);
  res.json({ user: q.userById.get(row.id) });
};

export const logout = (req, res) => {
  if (req.sessionToken) q.deleteSession.run(req.sessionToken);
  clearSessionCookie(res);
  res.json({ ok: true });
};

export const me = (req, res) => {
  res.json({
    user: req.user ?? null,
    registrationOpen: Boolean(process.env.SIGNUP_CODE),
  });
};
