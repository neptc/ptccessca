import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';
import { put } from '@vercel/blob';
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

interface LocalDatabase {
  users: StoredUser[];
  siteSettings: SiteSettings;
  announcements: AnnouncementItem[];
  appointments: ServiceSubmission[];
  medicines: MedicineItem[];
  plumagePosts: PlumagePost[];
}

const LOCAL_DB_DIR = path.resolve(process.cwd(), '.local_db');
const LOCAL_DB_FILE = path.join(LOCAL_DB_DIR, 'store.json');
export const LOCAL_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');

const DEFAULT_EMPTY_DB: LocalDatabase = {
  users: [],
  siteSettings: {
    ptcBannerUrl: '',
    ptcBannerCaption: '',
    missionText: '',
    visionText: '',
    updatedAt: '',
    updatedBy: '',
  },
  announcements: [],
  appointments: [],
  medicines: [],
  plumagePosts: [],
};

let pool: mysql.Pool | null = null;
let mysqlReady = false;

function hasMysqlConfig(): boolean {
  return Boolean(process.env.MYSQL_HOST?.trim() && process.env.MYSQL_DATABASE?.trim());
}

function hasBlobToken(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());
}

export function getStorageCapabilities(): {
  storageMode: 'mysql' | 'localhost-file';
  blobMode: 'vercel-blob' | 'localhost-uploads';
} {
  return {
    storageMode: mysqlReady ? 'mysql' : 'localhost-file',
    blobMode: hasBlobToken() ? 'vercel-blob' : 'localhost-uploads',
  };
}

export async function initStorage(): Promise<void> {
  if (!fs.existsSync(LOCAL_UPLOAD_DIR)) {
    fs.mkdirSync(LOCAL_UPLOAD_DIR, { recursive: true });
  }

  if (hasMysqlConfig()) {
    try {
      const host = process.env.MYSQL_HOST!.trim();
      const port = Number(process.env.MYSQL_PORT || 3306);
      const user = process.env.MYSQL_USER?.trim() || 'root';
      const password = process.env.MYSQL_PASSWORD ?? '';
      const database = process.env.MYSQL_DATABASE!.trim();

      const bootstrapConn = await mysql.createConnection({ host, port, user, password });
      await bootstrapConn.query(
        `CREATE DATABASE IF NOT EXISTS \`${database.replace(/[^a-zA-Z0-9_]/g, '')}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
      );
      await bootstrapConn.end();

      pool = mysql.createPool({
        host,
        port,
        user,
        password,
        database,
        waitForConnections: true,
        connectionLimit: 10,
      });

      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id VARCHAR(64) NOT NULL PRIMARY KEY,
          username VARCHAR(80) NOT NULL UNIQUE,
          email VARCHAR(160) NOT NULL UNIQUE,
          password_hash VARCHAR(255) NOT NULL,
          full_name VARCHAR(160) NOT NULL,
          role ENUM('super_admin', 'admin', 'user') NOT NULL DEFAULT 'user',
          department VARCHAR(80) NOT NULL DEFAULT 'All',
          title VARCHAR(120) NOT NULL DEFAULT '',
          student_or_employee_id VARCHAR(64) NOT NULL DEFAULT '',
          avatar_url TEXT NULL,
          office_hours VARCHAR(160) NOT NULL DEFAULT '',
          bio TEXT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS site_settings (
          id TINYINT NOT NULL PRIMARY KEY DEFAULT 1,
          ptc_banner_url TEXT NULL,
          ptc_banner_caption VARCHAR(255) NOT NULL DEFAULT '',
          mission_text TEXT NULL,
          vision_text TEXT NULL,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          updated_by VARCHAR(160) NOT NULL DEFAULT ''
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS announcements (
          id VARCHAR(64) NOT NULL PRIMARY KEY,
          title VARCHAR(255) NOT NULL,
          category VARCHAR(100) NOT NULL,
          summary TEXT NOT NULL,
          body LONGTEXT NOT NULL,
          image_url TEXT NULL,
          author_id VARCHAR(64) NOT NULL,
          author_name VARCHAR(160) NOT NULL,
          published_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS appointments (
          id VARCHAR(64) NOT NULL PRIMARY KEY,
          reference_code VARCHAR(32) NOT NULL UNIQUE,
          division VARCHAR(64) NOT NULL,
          department VARCHAR(80) NOT NULL,
          service_name VARCHAR(120) NOT NULL,
          sub_option VARCHAR(160) NOT NULL DEFAULT '',
          counselor_name VARCHAR(120) NOT NULL DEFAULT '',
          applicant_user_id VARCHAR(64) NULL,
          applicant_name VARCHAR(160) NOT NULL,
          applicant_email VARCHAR(160) NOT NULL,
          student_id VARCHAR(64) NOT NULL DEFAULT '',
          preferred_date VARCHAR(32) NOT NULL DEFAULT '',
          preferred_time VARCHAR(32) NOT NULL DEFAULT '',
          notes TEXT NULL,
          attachment_url TEXT NULL,
          status ENUM('Pending', 'Approved', 'Scheduled', 'Completed', 'Declined') NOT NULL DEFAULT 'Pending',
          admin_notes TEXT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS medicines (
          id VARCHAR(64) NOT NULL PRIMARY KEY,
          name VARCHAR(160) NOT NULL,
          dosage VARCHAR(80) NOT NULL DEFAULT '',
          category VARCHAR(80) NOT NULL DEFAULT '',
          stock_count INT NOT NULL DEFAULT 0,
          unit VARCHAR(40) NOT NULL DEFAULT 'tablets',
          notes TEXT NULL,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          updated_by VARCHAR(160) NOT NULL DEFAULT ''
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS plumage_posts (
          id VARCHAR(64) NOT NULL PRIMARY KEY,
          post_type ENUM('Report / News', 'Contribution') NOT NULL,
          title VARCHAR(255) NOT NULL,
          content LONGTEXT NOT NULL,
          image_url TEXT NULL,
          author_id VARCHAR(64) NULL,
          author_name VARCHAR(160) NOT NULL,
          status ENUM('Published', 'Pending Review', 'Archived') NOT NULL DEFAULT 'Pending Review',
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      mysqlReady = true;
      return;
    } catch (err) {
      console.warn('MySQL connection unavailable; falling back to localhost store:', (err as Error).message);
      mysqlReady = false;
      pool = null;
    }
  }

  if (!fs.existsSync(LOCAL_DB_DIR)) {
    fs.mkdirSync(LOCAL_DB_DIR, { recursive: true });
  }
  if (!fs.existsSync(LOCAL_DB_FILE)) {
    fs.writeFileSync(LOCAL_DB_FILE, JSON.stringify(DEFAULT_EMPTY_DB, null, 2), 'utf8');
  }
}

function readLocalDb(): LocalDatabase {
  if (!fs.existsSync(LOCAL_DB_FILE)) {
    return structuredClone(DEFAULT_EMPTY_DB);
  }
  try {
    const raw = fs.readFileSync(LOCAL_DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalDatabase>;
    return {
      users: parsed.users ?? [],
      siteSettings: parsed.siteSettings ?? structuredClone(DEFAULT_EMPTY_DB.siteSettings),
      announcements: parsed.announcements ?? [],
      appointments: parsed.appointments ?? [],
      medicines: parsed.medicines ?? [],
      plumagePosts: parsed.plumagePosts ?? [],
    };
  } catch {
    return structuredClone(DEFAULT_EMPTY_DB);
  }
}

function writeLocalDb(db: LocalDatabase): void {
  if (!fs.existsSync(LOCAL_DB_DIR)) {
    fs.mkdirSync(LOCAL_DB_DIR, { recursive: true });
  }
  fs.writeFileSync(LOCAL_DB_FILE, JSON.stringify(db, null, 2), 'utf8');
}

function mapUserRow(row: mysql.RowDataPacket): StoredUser {
  return {
    id: String(row.id),
    username: String(row.username),
    email: String(row.email),
    passwordHash: String(row.password_hash),
    fullName: String(row.full_name),
    role: row.role as UserRole,
    department: (row.department || 'All') as AdminDepartment,
    title: String(row.title || ''),
    studentOrEmployeeId: String(row.student_or_employee_id || ''),
    avatarUrl: String(row.avatar_url || ''),
    officeHours: String(row.office_hours || ''),
    bio: String(row.bio || ''),
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export async function countSuperAdmins(): Promise<number> {
  if (mysqlReady && pool) {
    const [rows] = await pool.execute<mysql.RowDataPacket[]>(
      'SELECT COUNT(*) AS cnt FROM users WHERE role = ?',
      ['super_admin']
    );
    return Number(rows[0]?.cnt ?? 0);
  }
  const db = readLocalDb();
  return db.users.filter((u) => u.role === 'super_admin').length;
}

export async function findUserByIdentifier(identifier: string): Promise<StoredUser | null> {
  const norm = identifier.trim().toLowerCase();
  if (mysqlReady && pool) {
    const [rows] = await pool.execute<mysql.RowDataPacket[]>(
      'SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(username) = ? LIMIT 1',
      [norm, norm]
    );
    return rows.length ? mapUserRow(rows[0]) : null;
  }
  const db = readLocalDb();
  return (
    db.users.find(
      (u) => u.email.toLowerCase() === norm || u.username.toLowerCase() === norm
    ) ?? null
  );
}

export async function findUserById(id: string): Promise<StoredUser | null> {
  if (mysqlReady && pool) {
    const [rows] = await pool.execute<mysql.RowDataPacket[]>(
      'SELECT * FROM users WHERE id = ? LIMIT 1',
      [id]
    );
    return rows.length ? mapUserRow(rows[0]) : null;
  }
  const db = readLocalDb();
  return db.users.find((u) => u.id === id) ?? null;
}

export async function listUsers(): Promise<StoredUser[]> {
  if (mysqlReady && pool) {
    const [rows] = await pool.execute<mysql.RowDataPacket[]>(
      'SELECT * FROM users ORDER BY created_at DESC'
    );
    return rows.map(mapUserRow);
  }
  return readLocalDb().users;
}

export async function createUser(user: StoredUser): Promise<StoredUser> {
  if (mysqlReady && pool) {
    await pool.execute(
      `INSERT INTO users (id, username, email, password_hash, full_name, role, department, title, student_or_employee_id, avatar_url, office_hours, bio, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        user.avatarUrl,
        user.officeHours,
        user.bio,
        new Date(user.createdAt),
      ]
    );
    return user;
  }
  const db = readLocalDb();
  db.users.unshift(user);
  writeLocalDb(db);
  return user;
}

export async function updateUser(
  id: string,
  patch: Partial<Omit<StoredUser, 'id' | 'createdAt'>>
): Promise<StoredUser | null> {
  if (mysqlReady && pool) {
    const existing = await findUserById(id);
    if (!existing) return null;
    const merged: StoredUser = { ...existing, ...patch };
    await pool.execute(
      `UPDATE users SET username = ?, email = ?, password_hash = ?, full_name = ?, role = ?, department = ?, title = ?, student_or_employee_id = ?, avatar_url = ?, office_hours = ?, bio = ? WHERE id = ?`,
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
        merged.officeHours,
        merged.bio,
        id,
      ]
    );
    return merged;
  }
  const db = readLocalDb();
  const idx = db.users.findIndex((u) => u.id === id);
  if (idx === -1) return null;
  db.users[idx] = { ...db.users[idx], ...patch };
  writeLocalDb(db);
  return db.users[idx];
}

export async function deleteUser(id: string): Promise<boolean> {
  if (mysqlReady && pool) {
    const [res] = await pool.execute<mysql.ResultSetHeader>('DELETE FROM users WHERE id = ?', [id]);
    return res.affectedRows > 0;
  }
  const db = readLocalDb();
  const next = db.users.filter((u) => u.id !== id);
  if (next.length === db.users.length) return false;
  db.users = next;
  writeLocalDb(db);
  return true;
}

export async function getSiteSettings(): Promise<SiteSettings> {
  if (mysqlReady && pool) {
    const [rows] = await pool.execute<mysql.RowDataPacket[]>(
      'SELECT * FROM site_settings WHERE id = 1 LIMIT 1'
    );
    if (!rows.length) {
      return structuredClone(DEFAULT_EMPTY_DB.siteSettings);
    }
    const row = rows[0];
    return {
      ptcBannerUrl: String(row.ptc_banner_url || ''),
      ptcBannerCaption: String(row.ptc_banner_caption || ''),
      missionText: String(row.mission_text || ''),
      visionText: String(row.vision_text || ''),
      updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : '',
      updatedBy: String(row.updated_by || ''),
    };
  }
  return readLocalDb().siteSettings;
}

export async function saveSiteSettings(settings: SiteSettings): Promise<SiteSettings> {
  if (mysqlReady && pool) {
    await pool.execute(
      `INSERT INTO site_settings (id, ptc_banner_url, ptc_banner_caption, mission_text, vision_text, updated_at, updated_by)
       VALUES (1, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         ptc_banner_url = VALUES(ptc_banner_url),
         ptc_banner_caption = VALUES(ptc_banner_caption),
         mission_text = VALUES(mission_text),
         vision_text = VALUES(vision_text),
         updated_at = VALUES(updated_at),
         updated_by = VALUES(updated_by)`,
      [
        settings.ptcBannerUrl,
        settings.ptcBannerCaption,
        settings.missionText,
        settings.visionText,
        new Date(settings.updatedAt),
        settings.updatedBy,
      ]
    );
    return settings;
  }
  const db = readLocalDb();
  db.siteSettings = settings;
  writeLocalDb(db);
  return settings;
}

export async function listAnnouncements(
  offset: number,
  limit: number
): Promise<{ announcements: AnnouncementItem[]; total: number }> {
  if (mysqlReady && pool) {
    const [rows] = await pool.execute<mysql.RowDataPacket[]>(
      'SELECT * FROM announcements ORDER BY published_at DESC LIMIT ? OFFSET ?',
      [limit, offset]
    );
    const [countRows] = await pool.execute<mysql.RowDataPacket[]>(
      'SELECT COUNT(*) AS total FROM announcements'
    );
    return {
      announcements: rows.map((row) => ({
        id: String(row.id),
        title: String(row.title),
        category: String(row.category),
        summary: String(row.summary),
        body: String(row.body),
        imageUrl: String(row.image_url || ''),
        authorId: String(row.author_id),
        authorName: String(row.author_name),
        publishedAt: new Date(row.published_at).toISOString(),
      })),
      total: Number(countRows[0]?.total ?? 0),
    };
  }
  const announcements = readLocalDb().announcements
    .slice()
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  return {
    announcements: announcements.slice(offset, offset + limit),
    total: announcements.length,
  };
}

export async function createAnnouncement(item: AnnouncementItem): Promise<AnnouncementItem> {
  if (mysqlReady && pool) {
    await pool.execute(
      `INSERT INTO announcements (id, title, category, summary, body, image_url, author_id, author_name, published_at)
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
        new Date(item.publishedAt),
      ]
    );
    return item;
  }
  const db = readLocalDb();
  db.announcements.unshift(item);
  writeLocalDb(db);
  return item;
}

export async function findAnnouncementById(id: string): Promise<AnnouncementItem | null> {
  if (mysqlReady && pool) {
    const [rows] = await pool.execute<mysql.RowDataPacket[]>(
      'SELECT * FROM announcements WHERE id = ? LIMIT 1',
      [id]
    );
    const row = rows[0];
    if (!row) return null;
    return {
      id: String(row.id),
      title: String(row.title),
      category: String(row.category),
      summary: String(row.summary),
      body: String(row.body),
      imageUrl: String(row.image_url || ''),
      authorId: String(row.author_id),
      authorName: String(row.author_name),
      publishedAt: new Date(row.published_at).toISOString(),
    };
  }
  return readLocalDb().announcements.find((item) => item.id === id) ?? null;
}

export async function deleteAnnouncement(id: string): Promise<boolean> {
  if (mysqlReady && pool) {
    const [res] = await pool.execute<mysql.ResultSetHeader>(
      'DELETE FROM announcements WHERE id = ?',
      [id]
    );
    return res.affectedRows > 0;
  }
  const db = readLocalDb();
  const next = db.announcements.filter((a) => a.id !== id);
  if (next.length === db.announcements.length) return false;
  db.announcements = next;
  writeLocalDb(db);
  return true;
}

function mapAppointmentRow(row: mysql.RowDataPacket): ServiceSubmission {
  return {
    id: String(row.id),
    referenceCode: String(row.reference_code),
    division: row.division as ServiceSubmission['division'],
    department: row.department as AdminDepartment,
    serviceName: String(row.service_name),
    subOption: String(row.sub_option || ''),
    counselorName: String(row.counselor_name || ''),
    applicantUserId: row.applicant_user_id ? String(row.applicant_user_id) : null,
    applicantName: String(row.applicant_name),
    applicantEmail: String(row.applicant_email),
    studentId: String(row.student_id || ''),
    preferredDate: String(row.preferred_date || ''),
    preferredTime: String(row.preferred_time || ''),
    notes: String(row.notes || ''),
    attachmentUrl: String(row.attachment_url || ''),
    status: row.status as AppointmentStatus,
    adminNotes: String(row.admin_notes || ''),
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export async function listAppointments(): Promise<ServiceSubmission[]> {
  if (mysqlReady && pool) {
    const [rows] = await pool.execute<mysql.RowDataPacket[]>(
      'SELECT * FROM appointments ORDER BY created_at DESC'
    );
    return rows.map(mapAppointmentRow);
  }
  return readLocalDb().appointments;
}

export async function findAppointmentById(id: string): Promise<ServiceSubmission | null> {
  if (mysqlReady && pool) {
    const [rows] = await pool.execute<mysql.RowDataPacket[]>(
      'SELECT * FROM appointments WHERE id = ? LIMIT 1',
      [id]
    );
    return rows.length ? mapAppointmentRow(rows[0]) : null;
  }
  return readLocalDb().appointments.find((a) => a.id === id) ?? null;
}

export async function createAppointment(item: ServiceSubmission): Promise<ServiceSubmission> {
  if (mysqlReady && pool) {
    await pool.execute(
      `INSERT INTO appointments (id, reference_code, division, department, service_name, sub_option, counselor_name, applicant_user_id, applicant_name, applicant_email, student_id, preferred_date, preferred_time, notes, attachment_url, status, admin_notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        item.preferredDate,
        item.preferredTime,
        item.notes,
        item.attachmentUrl,
        item.status,
        item.adminNotes,
        new Date(item.createdAt),
      ]
    );
    return item;
  }
  const db = readLocalDb();
  db.appointments.unshift(item);
  writeLocalDb(db);
  return item;
}

export async function updateAppointmentStatus(
  id: string,
  status: AppointmentStatus,
  adminNotes: string
): Promise<ServiceSubmission | null> {
  if (mysqlReady && pool) {
    await pool.execute(
      'UPDATE appointments SET status = ?, admin_notes = ? WHERE id = ?',
      [status, adminNotes, id]
    );
    return findAppointmentById(id);
  }
  const db = readLocalDb();
  const idx = db.appointments.findIndex((a) => a.id === id);
  if (idx === -1) return null;
  db.appointments[idx] = { ...db.appointments[idx], status, adminNotes };
  writeLocalDb(db);
  return db.appointments[idx];
}

export async function listMedicines(): Promise<MedicineItem[]> {
  if (mysqlReady && pool) {
    const [rows] = await pool.execute<mysql.RowDataPacket[]>(
      'SELECT * FROM medicines ORDER BY name ASC'
    );
    return rows.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      dosage: String(row.dosage || ''),
      category: String(row.category || ''),
      stockCount: Number(row.stock_count),
      unit: String(row.unit || 'tablets'),
      notes: String(row.notes || ''),
      updatedAt: new Date(row.updated_at).toISOString(),
      updatedBy: String(row.updated_by || ''),
    }));
  }
  return readLocalDb().medicines;
}

export async function createMedicine(item: MedicineItem): Promise<MedicineItem> {
  if (mysqlReady && pool) {
    await pool.execute(
      `INSERT INTO medicines (id, name, dosage, category, stock_count, unit, notes, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        item.id,
        item.name,
        item.dosage,
        item.category,
        item.stockCount,
        item.unit,
        item.notes,
        new Date(item.updatedAt),
        item.updatedBy,
      ]
    );
    return item;
  }
  const db = readLocalDb();
  db.medicines.push(item);
  writeLocalDb(db);
  return item;
}

export async function updateMedicine(
  id: string,
  patch: Partial<Omit<MedicineItem, 'id'>>
): Promise<MedicineItem | null> {
  if (mysqlReady && pool) {
    const all = await listMedicines();
    const existing = all.find((m) => m.id === id);
    if (!existing) return null;
    const merged: MedicineItem = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    await pool.execute(
      `UPDATE medicines SET name = ?, dosage = ?, category = ?, stock_count = ?, unit = ?, notes = ?, updated_at = ?, updated_by = ? WHERE id = ?`,
      [
        merged.name,
        merged.dosage,
        merged.category,
        merged.stockCount,
        merged.unit,
        merged.notes,
        new Date(merged.updatedAt),
        merged.updatedBy,
        id,
      ]
    );
    return merged;
  }
  const db = readLocalDb();
  const idx = db.medicines.findIndex((m) => m.id === id);
  if (idx === -1) return null;
  db.medicines[idx] = { ...db.medicines[idx], ...patch, updatedAt: new Date().toISOString() };
  writeLocalDb(db);
  return db.medicines[idx];
}

export async function deleteMedicine(id: string): Promise<boolean> {
  if (mysqlReady && pool) {
    const [res] = await pool.execute<mysql.ResultSetHeader>('DELETE FROM medicines WHERE id = ?', [id]);
    return res.affectedRows > 0;
  }
  const db = readLocalDb();
  const next = db.medicines.filter((m) => m.id !== id);
  if (next.length === db.medicines.length) return false;
  db.medicines = next;
  writeLocalDb(db);
  return true;
}

export async function listPlumagePosts(): Promise<PlumagePost[]> {
  if (mysqlReady && pool) {
    const [rows] = await pool.execute<mysql.RowDataPacket[]>(
      'SELECT * FROM plumage_posts ORDER BY created_at DESC'
    );
    return rows.map((row) => ({
      id: String(row.id),
      postType: row.post_type as PlumagePost['postType'],
      title: String(row.title),
      content: String(row.content),
      imageUrl: String(row.image_url || ''),
      authorId: row.author_id ? String(row.author_id) : null,
      authorName: String(row.author_name),
      status: row.status as PlumagePost['status'],
      createdAt: new Date(row.created_at).toISOString(),
    }));
  }
  return readLocalDb().plumagePosts;
}

export async function createPlumagePost(post: PlumagePost): Promise<PlumagePost> {
  if (mysqlReady && pool) {
    await pool.execute(
      `INSERT INTO plumage_posts (id, post_type, title, content, image_url, author_id, author_name, status, created_at)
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
        new Date(post.createdAt),
      ]
    );
    return post;
  }
  const db = readLocalDb();
  db.plumagePosts.unshift(post);
  writeLocalDb(db);
  return post;
}

export async function updatePlumagePostStatus(
  id: string,
  status: PlumagePost['status']
): Promise<PlumagePost | null> {
  if (mysqlReady && pool) {
    await pool.execute('UPDATE plumage_posts SET status = ? WHERE id = ?', [status, id]);
    const posts = await listPlumagePosts();
    return posts.find((p) => p.id === id) ?? null;
  }
  const db = readLocalDb();
  const idx = db.plumagePosts.findIndex((p) => p.id === id);
  if (idx === -1) return null;
  db.plumagePosts[idx] = { ...db.plumagePosts[idx], status };
  writeLocalDb(db);
  return db.plumagePosts[idx];
}

const ALLOWED_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.pdf']);
const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
]);

export async function saveUploadedBlob(params: {
  filename: string;
  contentType: string;
  buffer: Buffer;
  folder: string;
}): Promise<{ url: string; mode: 'vercel-blob' | 'localhost-uploads' }> {
  const ext = path.extname(params.filename).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(params.contentType)) {
    throw new Error('Only PNG, JPG, WEBP images and PDF documents are permitted.');
  }
  if (params.buffer.length > 8 * 1024 * 1024) {
    throw new Error('File size exceeds the 8MB limit.');
  }

  const safeFolder = params.folder.replace(/[^a-zA-Z0-9_-]/g, '') || 'general';
  const uniqueName = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
  const blobPath = `ptc-cessca/${safeFolder}/${uniqueName}`;

  if (hasBlobToken()) {
    const blob = await put(blobPath, params.buffer, {
      access: 'public',
      contentType: params.contentType,
      token: process.env.BLOB_READ_WRITE_TOKEN!.trim(),
    });
    return { url: blob.url, mode: 'vercel-blob' };
  }

  const folderDir = path.resolve(LOCAL_UPLOAD_DIR, safeFolder);
  if (!folderDir.startsWith(LOCAL_UPLOAD_DIR + path.sep)) {
    throw new Error('Invalid upload folder path.');
  }
  if (!fs.existsSync(folderDir)) {
    fs.mkdirSync(folderDir, { recursive: true });
  }
  const targetPath = path.resolve(folderDir, uniqueName);
  if (!targetPath.startsWith(folderDir + path.sep)) {
    throw new Error('Invalid target filename.');
  }
  fs.writeFileSync(targetPath, params.buffer);
  return { url: `/uploads/${safeFolder}/${uniqueName}`, mode: 'localhost-uploads' };
}
