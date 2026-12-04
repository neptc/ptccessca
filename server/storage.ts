import crypto from 'crypto';
import path from 'path';
import { createClient, type Client, type Row, type InValue } from '@tursodatabase/serverless/compat';
import type {
  AdminDepartment,
  AnnouncementItem,
  AppointmentStatus,
  MedicineItem,
  PlumagePost,
  ServiceSubmission,
  SiteSettings,
  UserRole,
} from '../src/types/portal.ts';
import type { StoredUser } from './auth.ts';

export interface RegistrationInvite {
  tokenHash: string;
  role: 'admin' | 'user';
  department: AdminDepartment;
  expiresAt: string;
  createdAt: string;
  createdBy: string;
  usedAt: string | null;
}

export type InviteRegistrationResult = 'created' | 'invalid' | 'expired' | 'used' | 'admin_limit';
export type MediaChunkResult = 'stored' | 'invalid' | 'invalid_chunk';

export const MEDIA_CHUNK_SIZE = 1024 * 1024;
const MAX_MEDIA_SIZE = 8 * 1024 * 1024;

const EMPTY_SITE_SETTINGS: SiteSettings = {
  ptcBannerUrl: '',
  ptcBannerCaption: '',
  missionText: '',
  visionText: '',
  updatedAt: '',
  updatedBy: '',
};

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT NOT NULL PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('super_admin', 'admin', 'user')) DEFAULT 'user',
    department TEXT NOT NULL DEFAULT 'All',
    title TEXT NOT NULL DEFAULT '',
    student_or_employee_id TEXT NOT NULL DEFAULT '',
    section TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    office_hours TEXT NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS site_settings (
    id INTEGER NOT NULL PRIMARY KEY CHECK (id = 1),
    ptc_banner_url TEXT NOT NULL DEFAULT '',
    ptc_banner_caption TEXT NOT NULL DEFAULT '',
    mission_text TEXT NOT NULL DEFAULT '',
    vision_text TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    updated_by TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS announcements (
    id TEXT NOT NULL PRIMARY KEY,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    summary TEXT NOT NULL,
    body TEXT NOT NULL,
    image_url TEXT NOT NULL DEFAULT '',
    author_id TEXT NOT NULL,
    author_name TEXT NOT NULL,
    published_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_announcements_published ON announcements (published_at)`,
  `CREATE TABLE IF NOT EXISTS appointments (
    id TEXT NOT NULL PRIMARY KEY,
    reference_code TEXT NOT NULL UNIQUE,
    division TEXT NOT NULL,
    department TEXT NOT NULL,
    service_name TEXT NOT NULL,
    sub_option TEXT NOT NULL DEFAULT '',
    counselor_name TEXT NOT NULL DEFAULT '',
    applicant_user_id TEXT,
    applicant_name TEXT NOT NULL,
    applicant_email TEXT NOT NULL,
    student_id TEXT NOT NULL DEFAULT '',
    applicant_section TEXT NOT NULL DEFAULT '',
    submitted_by_user_id TEXT NOT NULL DEFAULT '',
    submitted_by_name TEXT NOT NULL DEFAULT '',
    preferred_date TEXT NOT NULL DEFAULT '',
    preferred_time TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    attachment_url TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL CHECK (status IN ('Pending', 'Approved', 'Scheduled', 'Completed', 'Declined')) DEFAULT 'Pending',
    admin_notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_appointments_department ON appointments (department)`,
  `CREATE INDEX IF NOT EXISTS idx_appointments_applicant ON appointments (applicant_user_id)`,
  `CREATE TABLE IF NOT EXISTS medicines (
    id TEXT NOT NULL PRIMARY KEY,
    name TEXT NOT NULL,
    dosage TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT '',
    stock_count INTEGER NOT NULL DEFAULT 0,
    unit TEXT NOT NULL DEFAULT 'tablets',
    notes TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    updated_by TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS plumage_posts (
    id TEXT NOT NULL PRIMARY KEY,
    post_type TEXT NOT NULL CHECK (post_type IN ('Report / News', 'Contribution')),
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    image_url TEXT NOT NULL DEFAULT '',
    author_id TEXT,
    author_name TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('Published', 'Pending Review', 'Archived')) DEFAULT 'Pending Review',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_plumage_status_created ON plumage_posts (status, created_at)`,
  `CREATE TABLE IF NOT EXISTS registration_invites (
    token_hash TEXT NOT NULL PRIMARY KEY,
    role TEXT NOT NULL CHECK (role IN ('admin', 'user')),
    department TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    created_by TEXT NOT NULL,
    used_at TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_registration_invites_expiry ON registration_invites (expires_at, used_at)`,
  `CREATE TABLE IF NOT EXISTS password_reset_codes (
    user_id TEXT NOT NULL PRIMARY KEY,
    code_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    used_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS media_uploads (
    upload_id TEXT NOT NULL PRIMARY KEY,
    folder TEXT NOT NULL,
    filename TEXT NOT NULL,
    content_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    chunk_count INTEGER NOT NULL,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS media_upload_chunks (
    upload_id TEXT NOT NULL,
    chunk_index INTEGER NOT NULL,
    data BLOB NOT NULL,
    PRIMARY KEY (upload_id, chunk_index)
  )`,
  `CREATE TABLE IF NOT EXISTS media_files (
    id TEXT NOT NULL PRIMARY KEY,
    folder TEXT NOT NULL,
    filename TEXT NOT NULL,
    content_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS media_file_chunks (
    media_id TEXT NOT NULL,
    chunk_index INTEGER NOT NULL,
    data BLOB NOT NULL,
    PRIMARY KEY (media_id, chunk_index)
  )`,
];

let client: Client | null = null;
let initialization: Promise<void> | null = null;

function getClient(): Client {
  if (!client) {
    throw new Error('Turso storage has not been initialized.');
  }
  return client;
}

async function query(sql: string, args: InValue[] = []): Promise<Row[]> {
  const result = await getClient().execute({ sql, args });
  return result.rows;
}

async function execute(sql: string, args: InValue[] = []): Promise<number> {
  const result = await getClient().execute({ sql, args });
  return result.rowsAffected;
}

function text(row: Row, column: string, fallback = ''): string {
  const value = row[column];
  return value === null || value === undefined ? fallback : String(value);
}

function isoDate(row: Row, column: string): string {
  const value = row[column];
  if (value === null || value === undefined || value === '') return '';
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

function siteSettingsFromRow(row: Row): SiteSettings {
  return {
    ptcBannerUrl: text(row, 'ptc_banner_url'),
    ptcBannerCaption: text(row, 'ptc_banner_caption'),
    missionText: text(row, 'mission_text'),
    visionText: text(row, 'vision_text'),
    updatedAt: isoDate(row, 'updated_at'),
    updatedBy: text(row, 'updated_by'),
  };
}

function mapUserRow(row: Row): StoredUser {
  return {
    id: text(row, 'id'),
    username: text(row, 'username'),
    email: text(row, 'email'),
    passwordHash: text(row, 'password_hash'),
    fullName: text(row, 'full_name'),
    role: text(row, 'role') as UserRole,
    department: text(row, 'department', 'All') as AdminDepartment,
    title: text(row, 'title'),
    studentOrEmployeeId: text(row, 'student_or_employee_id'),
    section: text(row, 'section'),
    avatarUrl: text(row, 'avatar_url'),
    officeHours: text(row, 'office_hours'),
    bio: text(row, 'bio'),
    createdAt: isoDate(row, 'created_at'),
  };
}

function mapAnnouncementRow(row: Row): AnnouncementItem {
  return {
    id: text(row, 'id'),
    title: text(row, 'title'),
    category: text(row, 'category'),
    summary: text(row, 'summary'),
    body: text(row, 'body'),
    imageUrl: text(row, 'image_url'),
    authorId: text(row, 'author_id'),
    authorName: text(row, 'author_name'),
    publishedAt: isoDate(row, 'published_at'),
  };
}

function mapAppointmentRow(row: Row): ServiceSubmission {
  return {
    id: text(row, 'id'),
    referenceCode: text(row, 'reference_code'),
    division: text(row, 'division') as ServiceSubmission['division'],
    department: text(row, 'department') as AdminDepartment,
    serviceName: text(row, 'service_name'),
    subOption: text(row, 'sub_option'),
    counselorName: text(row, 'counselor_name'),
    applicantUserId: row.applicant_user_id ? text(row, 'applicant_user_id') : null,
    applicantName: text(row, 'applicant_name'),
    applicantEmail: text(row, 'applicant_email'),
    studentId: text(row, 'student_id'),
    applicantSection: text(row, 'applicant_section'),
    submittedByUserId: text(row, 'submitted_by_user_id'),
    submittedByName: text(row, 'submitted_by_name'),
    preferredDate: text(row, 'preferred_date'),
    preferredTime: text(row, 'preferred_time'),
    notes: text(row, 'notes'),
    attachmentUrl: text(row, 'attachment_url'),
    status: text(row, 'status') as AppointmentStatus,
    adminNotes: text(row, 'admin_notes'),
    createdAt: isoDate(row, 'created_at'),
  };
}

function mapMedicineRow(row: Row): MedicineItem {
  return {
    id: text(row, 'id'),
    name: text(row, 'name'),
    dosage: text(row, 'dosage'),
    category: text(row, 'category'),
    stockCount: Number(row.stock_count ?? 0),
    unit: text(row, 'unit', 'tablets'),
    notes: text(row, 'notes'),
    updatedAt: isoDate(row, 'updated_at'),
    updatedBy: text(row, 'updated_by'),
  };
}

function mapPlumageRow(row: Row): PlumagePost {
  return {
    id: text(row, 'id'),
    postType: text(row, 'post_type') as PlumagePost['postType'],
    title: text(row, 'title'),
    content: text(row, 'content'),
    imageUrl: text(row, 'image_url'),
    authorId: row.author_id ? text(row, 'author_id') : null,
    authorName: text(row, 'author_name'),
    status: text(row, 'status') as PlumagePost['status'],
    createdAt: isoDate(row, 'created_at'),
  };
}

export async function initStorage(): Promise<void> {
  if (initialization) return initialization;

  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
  if (!url || !authToken) {
    throw new Error('TURSO_DATABASE_URL and TURSO_AUTH_TOKEN must be configured.');
  }

  client = createClient({ url, authToken });
  initialization = (async () => {
    await getClient().batch(SCHEMA, 'write');
    for (const [table, column, definition] of [
      ['users', 'section', "TEXT NOT NULL DEFAULT ''"],
      ['appointments', 'applicant_section', "TEXT NOT NULL DEFAULT ''"],
      ['appointments', 'submitted_by_user_id', "TEXT NOT NULL DEFAULT ''"],
      ['appointments', 'submitted_by_name', "TEXT NOT NULL DEFAULT ''"],
    ]) {
      const columns = await query(`PRAGMA table_info(${table})`);
      if (!columns.some((entry) => text(entry, 'name') === column)) {
        await execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
      }
    }
  })();

  try {
    await initialization;
  } catch (error) {
    client?.close();
    client = null;
    initialization = null;
    console.error('Unable to initialize the Turso database schema:', error);
    throw new Error('Unable to initialize Turso storage.');
  }
}

export async function countSuperAdmins(): Promise<number> {
  const rows = await query("SELECT COUNT(*) AS cnt FROM users WHERE role = 'super_admin'");
  return Number(rows[0]?.cnt ?? 0);
}

export async function getSuperAdminEmail(): Promise<string | null> {
  const rows = await query(
    "SELECT email FROM users WHERE role = 'super_admin' ORDER BY created_at ASC LIMIT 1"
  );
  return rows.length ? text(rows[0], 'email') : null;
}

export async function findUserByIdentifier(identifier: string): Promise<StoredUser | null> {
  const normalized = identifier.trim().toLowerCase();
  const rows = await query(
    'SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(username) = ? LIMIT 1',
    [normalized, normalized]
  );
  return rows.length ? mapUserRow(rows[0]) : null;
}

export async function findUserByEmail(email: string): Promise<StoredUser | null> {
  const rows = await query(
    'SELECT * FROM users WHERE LOWER(email) = ? LIMIT 1',
    [email.trim().toLowerCase()]
  );
  return rows.length ? mapUserRow(rows[0]) : null;
}

export async function createPasswordResetCode(
  userId: string,
  codeHash: string,
  createdAt: string,
  expiresAt: string,
  cooldownCutoff: string
): Promise<boolean> {
  const rowsAffected = await execute(
    `INSERT INTO password_reset_codes (user_id, code_hash, created_at, expires_at, attempts, used_at)
     VALUES (?, ?, ?, ?, 0, NULL)
     ON CONFLICT(user_id) DO UPDATE SET
       code_hash = excluded.code_hash,
       created_at = excluded.created_at,
       expires_at = excluded.expires_at,
       attempts = 0,
       used_at = NULL
     WHERE password_reset_codes.created_at <= ?`,
    [userId, codeHash, createdAt, expiresAt, cooldownCutoff]
  );
  return rowsAffected > 0;
}

export async function consumePasswordResetCode(
  userId: string,
  codeHash: string,
  now: string
): Promise<boolean> {
  const rows = await query(
    `SELECT user_id FROM password_reset_codes
     WHERE user_id = ? AND code_hash = ? AND expires_at > ?
       AND used_at IS NULL AND attempts < 5
     LIMIT 1`,
    [userId, codeHash, now]
  );
  if (!rows.length) {
    await execute(
      `UPDATE password_reset_codes SET attempts = attempts + 1
       WHERE user_id = ? AND used_at IS NULL AND expires_at > ? AND attempts < 5`,
      [userId, now]
    );
    return false;
  }

  const rowsAffected = await execute(
    `UPDATE password_reset_codes SET used_at = ?
     WHERE user_id = ? AND code_hash = ? AND expires_at > ?
       AND used_at IS NULL AND attempts < 5`,
    [now, userId, codeHash, now]
  );
  return rowsAffected === 1;
}

export async function findUserByStudentId(studentId: string): Promise<StoredUser | null> {
  const rows = await query(
    'SELECT * FROM users WHERE LOWER(student_or_employee_id) = LOWER(?) LIMIT 1',
    [studentId.trim()]
  );
  return rows.length ? mapUserRow(rows[0]) : null;
}

export async function findUserById(id: string): Promise<StoredUser | null> {
  const rows = await query('SELECT * FROM users WHERE id = ? LIMIT 1', [id]);
  return rows.length ? mapUserRow(rows[0]) : null;
}

export async function listUsers(): Promise<StoredUser[]> {
  const rows = await query('SELECT * FROM users ORDER BY created_at DESC');
  return rows.map(mapUserRow);
}

export async function createUser(user: StoredUser): Promise<StoredUser> {
  await execute(
    `INSERT INTO users (
      id, username, email, password_hash, full_name, role, department, title,
      student_or_employee_id, section, avatar_url, office_hours, bio, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      user.id,
      user.username,
      user.email,
      user.passwordHash,
      user.fullName,
      user.role,
      user.department,
      user.title,
      user.studentOrEmployeeId,
      user.section,
      user.avatarUrl,
      user.officeHours,
      user.bio,
      user.createdAt,
    ]
  );
  return user;
}

export async function createFirstSuperAdmin(user: StoredUser): Promise<boolean> {
  const transaction = await getClient().transaction('write');
  try {
    const rows = await transaction.execute(
      "SELECT COUNT(*) AS cnt FROM users WHERE role = 'super_admin'"
    );
    if (Number(rows.rows[0]?.cnt ?? 0) > 0) {
      await transaction.rollback();
      return false;
    }

    await transaction.execute({
      sql: `INSERT INTO users (
        id, username, email, password_hash, full_name, role, department, title,
        student_or_employee_id, section, avatar_url, office_hours, bio, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        user.id,
        user.username,
        user.email,
        user.passwordHash,
        user.fullName,
        user.role,
        user.department,
        user.title,
        user.studentOrEmployeeId,
        user.section,
        user.avatarUrl,
        user.officeHours,
        user.bio,
        user.createdAt,
      ],
    });
    await transaction.commit();
    return true;
  } catch (error) {
    if (!transaction.closed) await transaction.rollback();
    throw error;
  }
}

export async function createRegistrationInvite(invite: RegistrationInvite): Promise<boolean> {
  const transaction = await getClient().transaction('write');
  try {
    if (invite.role === 'admin') {
      const countRows = await transaction.execute({
        sql: `SELECT
          (SELECT COUNT(*) FROM users WHERE role = 'admin') +
          (SELECT COUNT(*) FROM registration_invites
           WHERE role = 'admin' AND used_at IS NULL AND expires_at > ?) AS cnt`,
        args: [new Date().toISOString()],
      });
      if (Number(countRows.rows[0]?.cnt ?? 0) >= 10) {
        await transaction.rollback();
        return false;
      }
    }

    await transaction.execute({
      sql: `INSERT INTO registration_invites
        (token_hash, role, department, expires_at, created_at, created_by, used_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL)`,
      args: [
        invite.tokenHash,
        invite.role,
        invite.department,
        invite.expiresAt,
        invite.createdAt,
        invite.createdBy,
      ],
    });
    await transaction.commit();
    return true;
  } catch (error) {
    if (!transaction.closed) await transaction.rollback();
    throw error;
  }
}

export async function isRegistrationInviteAvailable(tokenHash: string): Promise<boolean> {
  const rows = await query(
    'SELECT expires_at, used_at FROM registration_invites WHERE token_hash = ? LIMIT 1',
    [tokenHash]
  );
  const invite = rows[0];
  return Boolean(
    invite &&
    !invite.used_at &&
    Date.parse(text(invite, 'expires_at')) > Date.now()
  );
}

export async function registerUserWithInvite(
  tokenHash: string,
  user: StoredUser
): Promise<InviteRegistrationResult> {
  const transaction = await getClient().transaction('write');
  try {
    const inviteRows = await transaction.execute({
      sql: 'SELECT * FROM registration_invites WHERE token_hash = ? LIMIT 1',
      args: [tokenHash],
    });
    const invite = inviteRows.rows[0];
    if (!invite) {
      await transaction.rollback();
      return 'invalid';
    }
    if (invite.used_at) {
      await transaction.rollback();
      return 'used';
    }
    const department = text(invite, 'department');
    const role = text(invite, 'role') as 'admin' | 'user';
    if (Date.parse(text(invite, 'expires_at')) <= Date.now()) {
      await transaction.rollback();
      return 'expired';
    }
    if (role === 'admin') {
      const countRows = await transaction.execute(
        "SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'"
      );
      if (Number(countRows.rows[0]?.cnt ?? 0) >= 10) {
        await transaction.rollback();
        return 'admin_limit';
      }
    }
    await transaction.execute({
      sql: `INSERT INTO users (
        id, username, email, password_hash, full_name, role, department, title,
        student_or_employee_id, section, avatar_url, office_hours, bio, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        user.id,
        user.username,
        user.email,
        user.passwordHash,
        user.fullName,
        role,
        department,
        role === 'admin' ? `${department} Admin` : user.title,
        user.studentOrEmployeeId,
        user.section,
        user.avatarUrl,
        user.officeHours,
        user.bio,
        user.createdAt,
      ],
    });
    await transaction.execute({
      sql: 'UPDATE registration_invites SET used_at = ? WHERE token_hash = ? AND used_at IS NULL',
      args: [new Date().toISOString(), tokenHash],
    });
    await transaction.commit();
    return 'created';
  } catch (error) {
    if (!transaction.closed) await transaction.rollback();
    throw error;
  }
}

export async function updateUser(
  id: string,
  patch: Partial<Omit<StoredUser, 'id' | 'createdAt'>>
): Promise<StoredUser | null> {
  const existing = await findUserById(id);
  if (!existing) return null;
  const merged: StoredUser = { ...existing, ...patch };
  await execute(
    `UPDATE users SET username = ?, email = ?, password_hash = ?, full_name = ?,
      role = ?, department = ?, title = ?, student_or_employee_id = ?, avatar_url = ?,
      section = ?, office_hours = ?, bio = ? WHERE id = ?`,
    [
      merged.username,
      merged.email,
      merged.passwordHash,
      merged.fullName,
      merged.role,
      merged.department,
      merged.title,
      merged.studentOrEmployeeId,
      merged.avatarUrl,
      merged.section,
      merged.officeHours,
      merged.bio,
      id,
    ]
  );
  return merged;
}

export async function deleteUser(id: string): Promise<boolean> {
  return (await execute('DELETE FROM users WHERE id = ?', [id])) > 0;
}

export async function getSiteSettings(): Promise<SiteSettings> {
  const rows = await query('SELECT * FROM site_settings WHERE id = 1 LIMIT 1');
  return rows.length ? siteSettingsFromRow(rows[0]) : structuredClone(EMPTY_SITE_SETTINGS);
}

export async function saveSiteSettings(settings: SiteSettings): Promise<SiteSettings> {
  await execute(
    `INSERT INTO site_settings (
      id, ptc_banner_url, ptc_banner_caption, mission_text, vision_text, updated_at, updated_by
    ) VALUES (1, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      ptc_banner_url = excluded.ptc_banner_url,
      ptc_banner_caption = excluded.ptc_banner_caption,
      mission_text = excluded.mission_text,
      vision_text = excluded.vision_text,
      updated_at = excluded.updated_at,
      updated_by = excluded.updated_by`,
    [
      settings.ptcBannerUrl,
      settings.ptcBannerCaption,
      settings.missionText,
      settings.visionText,
      settings.updatedAt,
      settings.updatedBy,
    ]
  );
  return settings;
}

export async function listAnnouncements(
  offset: number,
  limit: number
): Promise<{ announcements: AnnouncementItem[]; total: number }> {
  const [rows, countRows] = await Promise.all([
    query('SELECT * FROM announcements ORDER BY published_at DESC LIMIT ? OFFSET ?', [limit, offset]),
    query('SELECT COUNT(*) AS total FROM announcements'),
  ]);
  return {
    announcements: rows.map(mapAnnouncementRow),
    total: Number(countRows[0]?.total ?? 0),
  };
}

export async function createAnnouncement(item: AnnouncementItem): Promise<AnnouncementItem> {
  await execute(
    `INSERT INTO announcements
      (id, title, category, summary, body, image_url, author_id, author_name, published_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      item.id,
      item.title,
      item.category,
      item.summary,
      item.body,
      item.imageUrl,
      item.authorId,
      item.authorName,
      item.publishedAt,
    ]
  );
  return item;
}

export async function findAnnouncementById(id: string): Promise<AnnouncementItem | null> {
  const rows = await query('SELECT * FROM announcements WHERE id = ? LIMIT 1', [id]);
  return rows.length ? mapAnnouncementRow(rows[0]) : null;
}

export async function updateAnnouncement(item: AnnouncementItem): Promise<boolean> {
  return (
    (await execute(
      `UPDATE announcements
       SET title = ?, category = ?, summary = ?, body = ?, image_url = ?
       WHERE id = ?`,
      [item.title, item.category, item.summary, item.body, item.imageUrl, item.id]
    )) > 0
  );
}

export async function deleteAnnouncement(id: string): Promise<boolean> {
  return (await execute('DELETE FROM announcements WHERE id = ?', [id])) > 0;
}

export async function listAppointments(): Promise<ServiceSubmission[]> {
  const rows = await query('SELECT * FROM appointments ORDER BY created_at DESC');
  return rows.map(mapAppointmentRow);
}

export async function findAppointmentById(id: string): Promise<ServiceSubmission | null> {
  const rows = await query('SELECT * FROM appointments WHERE id = ? LIMIT 1', [id]);
  return rows.length ? mapAppointmentRow(rows[0]) : null;
}

export async function createAppointment(item: ServiceSubmission): Promise<ServiceSubmission> {
  await execute(
    `INSERT INTO appointments (
      id, reference_code, division, department, service_name, sub_option, counselor_name,
        applicant_user_id, applicant_name, applicant_email, student_id, applicant_section,
        submitted_by_user_id, submitted_by_name, preferred_date, preferred_time,
      notes, attachment_url, status, admin_notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      item.id,
      item.referenceCode,
      item.division,
      item.department,
      item.serviceName,
      item.subOption,
      item.counselorName,
      item.applicantUserId,
      item.applicantName,
      item.applicantEmail,
      item.studentId,
      item.applicantSection,
      item.submittedByUserId,
      item.submittedByName,
      item.preferredDate,
      item.preferredTime,
      item.notes,
      item.attachmentUrl,
      item.status,
      item.adminNotes,
      item.createdAt,
    ]
  );
  return item;
}

export async function updateAppointmentStatus(
  id: string,
  status: AppointmentStatus,
  adminNotes: string
): Promise<ServiceSubmission | null> {
  await execute('UPDATE appointments SET status = ?, admin_notes = ? WHERE id = ?', [
    status,
    adminNotes,
    id,
  ]);
  return findAppointmentById(id);
}

export async function listMedicines(): Promise<MedicineItem[]> {
  const rows = await query('SELECT * FROM medicines ORDER BY name ASC');
  return rows.map(mapMedicineRow);
}

export async function createMedicine(item: MedicineItem): Promise<MedicineItem> {
  await execute(
    `INSERT INTO medicines
      (id, name, dosage, category, stock_count, unit, notes, updated_at, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      item.id,
      item.name,
      item.dosage,
      item.category,
      item.stockCount,
      item.unit,
      item.notes,
      item.updatedAt,
      item.updatedBy,
    ]
  );
  return item;
}

export async function updateMedicine(
  id: string,
  patch: Partial<Omit<MedicineItem, 'id'>>
): Promise<MedicineItem | null> {
  const rows = await query('SELECT * FROM medicines WHERE id = ? LIMIT 1', [id]);
  if (!rows.length) return null;
  const existing = mapMedicineRow(rows[0]);
  const merged: MedicineItem = { ...existing, ...patch, updatedAt: new Date().toISOString() };
  await execute(
    `UPDATE medicines SET name = ?, dosage = ?, category = ?, stock_count = ?, unit = ?,
      notes = ?, updated_at = ?, updated_by = ? WHERE id = ?`,
    [
      merged.name,
      merged.dosage,
      merged.category,
      merged.stockCount,
      merged.unit,
      merged.notes,
      merged.updatedAt,
      merged.updatedBy,
      id,
    ]
  );
  return merged;
}

export async function deleteMedicine(id: string): Promise<boolean> {
  return (await execute('DELETE FROM medicines WHERE id = ?', [id])) > 0;
}

export async function listPlumagePosts(): Promise<PlumagePost[]> {
  const rows = await query('SELECT * FROM plumage_posts ORDER BY created_at DESC');
  return rows.map(mapPlumageRow);
}

export async function createPlumagePost(post: PlumagePost): Promise<PlumagePost> {
  await execute(
    `INSERT INTO plumage_posts
      (id, post_type, title, content, image_url, author_id, author_name, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      post.id,
      post.postType,
      post.title,
      post.content,
      post.imageUrl,
      post.authorId,
      post.authorName,
      post.status,
      post.createdAt,
    ]
  );
  return post;
}

export async function updatePlumagePostStatus(
  id: string,
  status: PlumagePost['status']
): Promise<PlumagePost | null> {
  await execute('UPDATE plumage_posts SET status = ? WHERE id = ?', [status, id]);
  const rows = await query('SELECT * FROM plumage_posts WHERE id = ? LIMIT 1', [id]);
  return rows.length ? mapPlumageRow(rows[0]) : null;
}

const ALLOWED_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.pdf']);
const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
]);

function validMediaFile(filename: string, contentType: string): boolean {
  return (
    ALLOWED_EXTENSIONS.has(path.extname(filename).toLowerCase()) &&
    ALLOWED_MIME_TYPES.has(contentType)
  );
}

export async function beginMediaUpload(params: {
  filename: string;
  contentType: string;
  folder: string;
  fileSize: number;
  chunkCount: number;
  createdBy: string;
}): Promise<{ uploadId: string; chunkSize: number }> {
  if (!validMediaFile(params.filename, params.contentType)) {
    throw new Error('Only PNG, JPG, WEBP images and PDF documents are permitted.');
  }
  if (
    !Number.isSafeInteger(params.fileSize) ||
    params.fileSize < 1 ||
    params.fileSize > MAX_MEDIA_SIZE ||
    params.chunkCount !== Math.ceil(params.fileSize / MEDIA_CHUNK_SIZE)
  ) {
    throw new Error('File size must be between 1 byte and 8 MB.');
  }

  const safeFolder = params.folder.replace(/[^a-zA-Z0-9_-]/g, '') || 'general';
  const filename = path.basename(params.filename);
  const uploadId = crypto.randomBytes(24).toString('base64url');
  const createdAt = new Date().toISOString();
  const expiredBefore = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const transaction = await getClient().transaction('write');
  try {
    await transaction.execute({
      sql: `DELETE FROM media_upload_chunks
        WHERE upload_id IN (SELECT upload_id FROM media_uploads WHERE created_at < ?)`,
      args: [expiredBefore],
    });
    await transaction.execute({
      sql: 'DELETE FROM media_uploads WHERE created_at < ?',
      args: [expiredBefore],
    });
    await transaction.execute({
      sql: `INSERT INTO media_uploads
        (upload_id, folder, filename, content_type, file_size, chunk_count, created_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        uploadId,
        safeFolder,
        filename,
        params.contentType,
        params.fileSize,
        params.chunkCount,
        params.createdBy,
        createdAt,
      ],
    });
    await transaction.commit();
    return { uploadId, chunkSize: MEDIA_CHUNK_SIZE };
  } catch (error) {
    if (!transaction.closed) await transaction.rollback();
    throw error;
  }
}

export async function saveMediaUploadChunk(params: {
  uploadId: string;
  chunkIndex: number;
  data: Uint8Array;
  createdBy: string;
}): Promise<MediaChunkResult> {
  const uploads = await query(
    'SELECT file_size, chunk_count FROM media_uploads WHERE upload_id = ? AND created_by = ? LIMIT 1',
    [params.uploadId, params.createdBy]
  );
  const upload = uploads[0];
  if (!upload) return 'invalid';

  const fileSize = Number(upload.file_size);
  const chunkCount = Number(upload.chunk_count);
  if (
    !Number.isSafeInteger(params.chunkIndex) ||
    params.chunkIndex < 0 ||
    params.chunkIndex >= chunkCount
  ) {
    return 'invalid';
  }

  const expectedSize = Math.min(
    MEDIA_CHUNK_SIZE,
    fileSize - params.chunkIndex * MEDIA_CHUNK_SIZE
  );
  if (params.data.byteLength !== expectedSize) return 'invalid_chunk';

  await execute(
    `INSERT INTO media_upload_chunks (upload_id, chunk_index, data) VALUES (?, ?, ?)
     ON CONFLICT(upload_id, chunk_index) DO UPDATE SET data = excluded.data`,
    [params.uploadId, params.chunkIndex, params.data]
  );
  return 'stored';
}

export type CompleteMediaUploadResult =
  | { status: 'created'; mediaId: string }
  | { status: 'invalid' }
  | { status: 'incomplete' };

export async function completeMediaUpload(
  uploadId: string,
  createdBy: string
): Promise<CompleteMediaUploadResult> {
  const transaction = await getClient().transaction('write');
  try {
    const uploads = await transaction.execute({
      sql: 'SELECT * FROM media_uploads WHERE upload_id = ? AND created_by = ? LIMIT 1',
      args: [uploadId, createdBy],
    });
    const upload = uploads.rows[0];
    if (!upload) {
      await transaction.rollback();
      return { status: 'invalid' };
    }

    const countRows = await transaction.execute({
      sql: `SELECT COUNT(*) AS chunk_count, COALESCE(SUM(length(data)), 0) AS total_bytes
        FROM media_upload_chunks WHERE upload_id = ?`,
      args: [uploadId],
    });
    const count = countRows.rows[0];
    if (
      Number(count?.chunk_count ?? 0) !== Number(upload.chunk_count) ||
      Number(count?.total_bytes ?? 0) !== Number(upload.file_size)
    ) {
      await transaction.rollback();
      return { status: 'incomplete' };
    }

    const mediaId = crypto.randomBytes(24).toString('base64url');
    await transaction.execute({
      sql: `INSERT INTO media_files
        (id, folder, filename, content_type, file_size, created_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [
        mediaId,
        text(upload, 'folder'),
        text(upload, 'filename'),
        text(upload, 'content_type'),
        Number(upload.file_size),
        createdBy,
        new Date().toISOString(),
      ],
    });
    await transaction.execute({
      sql: `INSERT INTO media_file_chunks (media_id, chunk_index, data)
        SELECT ?, chunk_index, data FROM media_upload_chunks
        WHERE upload_id = ? ORDER BY chunk_index`,
      args: [mediaId, uploadId],
    });
    await transaction.execute({
      sql: 'DELETE FROM media_upload_chunks WHERE upload_id = ?',
      args: [uploadId],
    });
    await transaction.execute({
      sql: 'DELETE FROM media_uploads WHERE upload_id = ?',
      args: [uploadId],
    });
    await transaction.commit();
    return { status: 'created', mediaId };
  } catch (error) {
    if (!transaction.closed) await transaction.rollback();
    throw error;
  }
}

export interface StoredMediaFile {
  contentType: string;
  fileSize: number;
  chunks: Uint8Array[];
}

export async function findMediaFile(id: string): Promise<StoredMediaFile | null> {
  const files = await query(
    'SELECT content_type, file_size FROM media_files WHERE id = ? LIMIT 1',
    [id]
  );
  const file = files[0];
  if (!file) return null;

  const chunkRows = await query(
    'SELECT data FROM media_file_chunks WHERE media_id = ? ORDER BY chunk_index',
    [id]
  );
  const chunks = chunkRows.map((row) => {
    const value = row.data;
    if (value instanceof Uint8Array) return value;
    if (value instanceof ArrayBuffer) return new Uint8Array(value);
    throw new Error('Stored media contains an invalid binary chunk.');
  });
  const totalBytes = chunks.reduce((total, chunk) => total + chunk.byteLength, 0);
  if (totalBytes !== Number(file.file_size)) {
    throw new Error('Stored media is incomplete.');
  }
  return {
    contentType: text(file, 'content_type'),
    fileSize: Number(file.file_size),
    chunks,
  };
}
