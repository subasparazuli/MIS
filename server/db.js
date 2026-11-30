import fs from 'node:fs';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';
import { hashPassword } from './auth.js';
import {
  sampleUsers,
  initialServices,
  initialClients,
  initialPendingTasks,
  initialTeamCommunications,
  initialNotProcessedItems,
  initialDeadlineApproachingTasks,
  initialIssueTokens,
  initialBasRecords,
  initialPayRuns,
  initialPayslips,
  initialPayslipTracking,
  initialDaspClients,
} from '../src/data/mockData.js';

const POSTGRES_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
const DEFAULT_DEMO_PASSWORD = process.env.DEMO_USER_PASSWORD || 'LedgerPoint2026!';
const ADMIN_SECRET_PASSWORD = process.env.ADMIN_PASSWORD || DEFAULT_DEMO_PASSWORD;

function buildInitialBasMonthlyStore() {
  const initialMap = {};
  initialBasRecords.forEach((r) => {
    initialMap[r.id] = {
      periodStatus: r.basSep21 || '',
      basStatus: r.basStatus || 'In progress',
      remarks: r.remarks || '',
      responsible: r.responsible || '',
      priority: r.priority || 'Med',
    };
  });
  return { '2021-09': initialMap };
}

export function getSeedStateEntries() {
  return {
    services: initialServices,
    clients: initialClients,
    selected_client_id: 'CL-201',
    not_processed: initialNotProcessedItems,
    deadlines: initialDeadlineApproachingTasks,
    issue_tokens: initialIssueTokens,
    pending_tasks: initialPendingTasks,
    team_communications: initialTeamCommunications,
    dasp_clients: initialDaspClients,
    bas_records: initialBasRecords,
    bas_report_year: 2021,
    bas_report_month: 9,
    bas_monthly_store: buildInitialBasMonthlyStore(),
    company_tax_return_yearly: {},
    bas_custom_columns: [],
    bas_yearly_custom_store: {},
    recent_bas_responsibles: [],
    recent_bas_priorities: [],
    recent_bas_statuses: [],
    recent_bas_sep21: [],
    pay_runs: initialPayRuns,
    payslips: initialPayslips,
    payslip_tracking: initialPayslipTracking,
    recent_payrun_periods: [],
    recent_notes: [],
    sidebar_visible: true,
  };
}

export function sanitizeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    title: row.title,
    phone: row.phone,
    avatar: row.avatar,
  };
}

let adapter = null;
let readyPromise = null;

async function createSqliteAdapter() {
  const { DatabaseSync } = await import('node:sqlite');
  const isVercel = Boolean(process.env.VERCEL);
  const dataDir = process.env.MIS_DATA_DIR || (isVercel ? '/tmp/mis-data' : path.resolve('server/data'));
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'mis.db');
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'User',
      title TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      avatar TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  const now = new Date().toISOString();
  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (userCount === 0) {
    const insertUser = db.prepare(`
      INSERT INTO users (id, name, email, password_hash, role, title, phone, avatar, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const u of sampleUsers) {
      const initialPwd = u.role === 'Admin' ? ADMIN_SECRET_PASSWORD : DEFAULT_DEMO_PASSWORD;
      insertUser.run(
        u.id,
        u.name,
        u.email.toLowerCase(),
        hashPassword(initialPwd),
        u.role || 'User',
        u.title || '',
        u.phone || '',
        u.avatar || '',
        now
      );
    }
  }

  const upsertIgnore = db.prepare(`
    INSERT OR IGNORE INTO app_state (key, value, updated_at)
    VALUES (?, ?, ?)
  `);
  for (const [key, val] of Object.entries(getSeedStateEntries())) {
    upsertIgnore.run(key, JSON.stringify(val), now);
  }

  return {
    mode: isVercel ? 'ephemeral-sqlite' : 'sqlite',
    async ping() {
      db.prepare('SELECT 1').get();
    },
    async getUserByEmail(email) {
      return db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get(email) || null;
    },
    async getUserByIdentifier(identifier) {
      return (
        db
          .prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?) OR LOWER(name) = LOWER(?)')
          .get(identifier, identifier) || null
      );
    },
    async getUserById(id) {
      return db.prepare('SELECT * FROM users WHERE id = ?').get(id) || null;
    },
    async updateUserPassword(id, passwordHash) {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, id);
    },
    async createUser(user) {
      db.prepare(`
        INSERT INTO users (id, name, email, password_hash, role, title, phone, avatar, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        user.id,
        user.name,
        user.email,
        user.password_hash,
        user.role,
        user.title,
        user.phone,
        user.avatar,
        user.created_at
      );
    },
    async getAllState() {
      const rows = db.prepare('SELECT key, value FROM app_state').all();
      const result = {};
      for (const row of rows) {
        try {
          result[row.key] = JSON.parse(row.value);
        } catch {
          result[row.key] = row.value;
        }
      }
      return result;
    },
    async setStateKey(key, value) {
      const ts = new Date().toISOString();
      db.prepare(`
        INSERT INTO app_state (key, value, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
      `).run(key, JSON.stringify(value), ts);
    },
    async resetAllState() {
      const ts = new Date().toISOString();
      const upsert = db.prepare(`
        INSERT INTO app_state (key, value, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
      `);
      const seedEntries = getSeedStateEntries();
      for (const [key, val] of Object.entries(seedEntries)) {
        upsert.run(key, JSON.stringify(val), ts);
      }
      return seedEntries;
    },
  };
}

async function createPostgresAdapter() {
  const sql = neon(POSTGRES_URL);

  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'User',
      title TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      avatar TEXT DEFAULT '',
      created_at TEXT NOT NULL
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS app_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `;

  const now = new Date().toISOString();
  const countRows = await sql`SELECT COUNT(*)::int AS count FROM users`;
  if ((countRows[0]?.count || 0) === 0) {
    for (const u of sampleUsers) {
      const initialPwd = u.role === 'Admin' ? ADMIN_SECRET_PASSWORD : DEFAULT_DEMO_PASSWORD;
      await sql`
        INSERT INTO users (id, name, email, password_hash, role, title, phone, avatar, created_at)
        VALUES (
          ${u.id},
          ${u.name},
          ${u.email.toLowerCase()},
          ${hashPassword(initialPwd)},
          ${u.role || 'User'},
          ${u.title || ''},
          ${u.phone || ''},
          ${u.avatar || ''},
          ${now}
        )
        ON CONFLICT (email) DO NOTHING
      `;
    }
  }

  const seedEntries = getSeedStateEntries();
  for (const [key, val] of Object.entries(seedEntries)) {
    await sql`
      INSERT INTO app_state (key, value, updated_at)
      VALUES (${key}, ${JSON.stringify(val)}, ${now})
      ON CONFLICT (key) DO NOTHING
    `;
  }

  return {
    mode: 'postgres',
    async ping() {
      await sql`SELECT 1`;
    },
    async getUserByEmail(email) {
      const rows = await sql`SELECT * FROM users WHERE LOWER(email) = LOWER(${email}) LIMIT 1`;
      return rows[0] || null;
    },
    async getUserByIdentifier(identifier) {
      const rows = await sql`
        SELECT * FROM users
        WHERE LOWER(email) = LOWER(${identifier}) OR LOWER(name) = LOWER(${identifier})
        LIMIT 1
      `;
      return rows[0] || null;
    },
    async getUserById(id) {
      const rows = await sql`SELECT * FROM users WHERE id = ${id} LIMIT 1`;
      return rows[0] || null;
    },
    async updateUserPassword(id, passwordHash) {
      await sql`UPDATE users SET password_hash = ${passwordHash} WHERE id = ${id}`;
    },
    async createUser(user) {
      await sql`
        INSERT INTO users (id, name, email, password_hash, role, title, phone, avatar, created_at)
        VALUES (
          ${user.id},
          ${user.name},
          ${user.email},
          ${user.password_hash},
          ${user.role},
          ${user.title},
          ${user.phone},
          ${user.avatar},
          ${user.created_at}
        )
      `;
    },
    async getAllState() {
      const rows = await sql`SELECT key, value FROM app_state`;
      const result = {};
      for (const row of rows) {
        try {
          result[row.key] = JSON.parse(row.value);
        } catch {
          result[row.key] = row.value;
        }
      }
      return result;
    },
    async setStateKey(key, value) {
      const ts = new Date().toISOString();
      const serialized = JSON.stringify(value);
      await sql`
        INSERT INTO app_state (key, value, updated_at)
        VALUES (${key}, ${serialized}, ${ts})
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at
      `;
    },
    async resetAllState() {
      const ts = new Date().toISOString();
      const seed = getSeedStateEntries();
      for (const [key, val] of Object.entries(seed)) {
        const serialized = JSON.stringify(val);
        await sql`
          INSERT INTO app_state (key, value, updated_at)
          VALUES (${key}, ${serialized}, ${ts})
          ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at
        `;
      }
      return seed;
    },
  };
}

export async function ensureDb() {
  if (adapter) return adapter;
  if (!readyPromise) {
    readyPromise = (POSTGRES_URL ? createPostgresAdapter() : createSqliteAdapter()).then((a) => {
      adapter = a;
      return a;
    });
  }
  return readyPromise;
}
