import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  sendNewRequestNotification,
  sendPasswordResetCode,
  sendRequestConfirmation,
  sendRequestStatusUpdate,
  sendStudentRegistrationConfirmation,
} from './server/email.ts';
import {
  hashPassword,
  hashPasswordResetCode,
  sanitizeImageUrl,
  signSessionToken,
  toPublicUser,
  verifyPassword,
  verifySessionToken,
  type StoredUser,
} from './server/auth.ts';
import {
  countSuperAdmins,
  createAnnouncement,
  createAppointment,
  createFirstSuperAdmin,
  createMedicine,
  createPlumagePost,
  createPasswordResetCode,
  createRegistrationInvite,
  createUser,
  beginMediaUpload,
  completeMediaUpload,
  consumePasswordResetCode,
  deleteAnnouncement,
  deleteMedicine,
  deleteUser,
  findAnnouncementById,
  findAppointmentById,
  findMediaFile,
  findUserByEmail,
  findUserByStudentId,
  isRegistrationInviteAvailable,
  findUserById,
  findUserByIdentifier,
  getSuperAdminEmail,
  getSiteSettings,
  initStorage,
  listAnnouncements,
  listAppointments,
  listMedicines,
  listPlumagePosts,
  listUsers,
  registerUserWithInvite,
  saveSiteSettings,
  MEDIA_CHUNK_SIZE,
  saveMediaUploadChunk,
  updateAppointmentStatus,
  updateAnnouncement,
  updateMedicine,
  updatePlumagePostStatus,
  updateUser,
} from './server/storage.ts';
import {
  ADMIN_DEPARTMENTS,
  type AnnouncementItem,
  type AdminDepartment,
  type AppointmentStatus,
  type PlumagePost,
  type ServiceSubmission,
  type UserRole,
  canManageAnnouncementCategory,
  isAvailableAppointmentTime,
  isInstitutionalEmail,
} from './src/types/portal.ts';

dotenv.config();

const PASSWORD_RESET_CODE_TTL_MS = 10 * 60 * 1000;
const PASSWORD_RESET_RESEND_COOLDOWN_MS = 60 * 1000;
const PASSWORD_RESET_GENERIC_MESSAGE =
  'If a student account exists for that institutional email, a verification code has been sent.';

interface AuthedRequest extends Request {
  authUser?: StoredUser;
}

async function attachOptionalUser(req: AuthedRequest, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    const payload = verifySessionToken(token);
    if (payload) {
      const user = await findUserById(payload.uid);
      if (user) {
        req.authUser = user;
      }
    }
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  next();
}

function requireAdminOrSuper(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.authUser || (req.authUser.role !== 'admin' && req.authUser.role !== 'super_admin')) {
    res.status(403).json({ error: 'Admin or Super Admin access required.' });
    return;
  }
  next();
}

function requireSuperAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.authUser || req.authUser.role !== 'super_admin') {
    res.status(403).json({ error: 'CESSCA Super Admin access required.' });
    return;
  }
  next();
}

function canManageDepartment(user: StoredUser, department: AdminDepartment): boolean {
  if (user.role === 'super_admin') return true;
  if (user.role !== 'admin') return false;
  return user.department !== 'All' && user.department === department;
}

export async function createApiApp() {
  if (process.env.VERCEL === '1' && (process.env.SESSION_SECRET?.trim().length ?? 0) < 32) {
    throw new Error('Vercel requires SESSION_SECRET to contain at least 32 characters.');
  }
  await initStorage();

  const app = express();
  app.use(express.json({ limit: '12mb' }));
  app.use(attachOptionalUser);

  // Bootstrap & storage mode status
  app.get('/api/bootstrap/status', async (_req, res) => {
    const superAdminCount = await countSuperAdmins();
    res.json({ hasSuperAdmin: superAdminCount > 0 });
  });

  app.get('/api/auth/login-profiles', async (_req, res) => {
    const users = await listUsers();
    const departmentAdmins = users
      .filter((user) => user.role === 'admin')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(0, 10)
      .map(({ fullName, role, department }) => ({ fullName, role, department }));

    res.json({ profiles: departmentAdmins });
  });

  // One-time Super Admin claim (locks once first CESSCA Super Admin exists)
  app.post('/api/auth/claim-super-admin', async (req, res) => {
    const { fullName, username, email, password, title } = req.body ?? {};
    if (
      typeof fullName !== 'string' ||
      typeof username !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !fullName.trim() ||
      !username.trim() ||
      !email.trim() ||
      password.length < 8
    ) {
      res.status(400).json({ error: 'Provide full name, username, valid email, and password (min 8 chars).' });
      return;
    }

    const existing = await findUserByIdentifier(email);
    const existingUsername = await findUserByIdentifier(username);
    if (existing || existingUsername) {
      res.status(409).json({ error: 'Email or username already exists.' });
      return;
    }

    const user: StoredUser = {
      id: `usr_${crypto.randomUUID()}`,
      username: username.trim(),
      email: email.trim().toLowerCase(),
      passwordHash: hashPassword(password),
      fullName: fullName.trim(),
      role: 'super_admin',
      department: 'All',
      title: typeof title === 'string' && title.trim() ? title.trim() : 'CESSCA Super Administrator',
      studentOrEmployeeId: 'CESSCA-001',
      section: '',
      avatarUrl: '',
      officeHours: 'Mon–Fri, 8:00 AM – 5:00 PM',
      bio: 'Center for Student Services, Sports, Culture, and the Arts — Pateros Technological College.',
      createdAt: new Date().toISOString(),
    };

    const claimed = await createFirstSuperAdmin(user);
    if (!claimed) {
      res.status(409).json({ error: 'CESSCA Super Admin account is already claimed. Please sign in.' });
      return;
    }
    const token = signSessionToken(user);
    res.status(201).json({ token, user: toPublicUser(user) });
  });

  app.post('/api/registration-invites', requireSuperAdmin, async (req: AuthedRequest, res) => {
    const { role, department } = req.body ?? {};
    if (role !== 'admin' && role !== 'user') {
      res.status(400).json({ error: 'Invite role must be Admin or User.' });
      return;
    }
    if (role === 'admin' && (!ADMIN_DEPARTMENTS.includes(department) || department === 'All')) {
      res.status(400).json({ error: 'Choose one specific department for the Admin invite.' });
      return;
    }

    const inviteCode = crypto.randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const created = await createRegistrationInvite({
      tokenHash: crypto.createHash('sha256').update(inviteCode).digest('hex'),
      role,
      department: role === 'admin' ? department : 'All',
      expiresAt,
      createdAt: new Date().toISOString(),
      createdBy: req.authUser!.id,
      usedAt: null,
    });
    if (!created) {
      res.status(409).json({ error: 'All 10 Admin accounts or invitations are already allocated.' });
      return;
    }
    res.status(201).json({ inviteCode, expiresAt });
  });

  app.get('/api/registration-invites/:inviteCode/status', async (req, res) => {
    const inviteCode = String(req.params.inviteCode);
    if (!/^[A-Za-z0-9_-]{40,50}$/.test(inviteCode)) {
      res.status(400).json({ error: 'Invalid invitation code.' });
      return;
    }
    const tokenHash = crypto.createHash('sha256').update(inviteCode).digest('hex');
    res.set('Cache-Control', 'no-store');
    res.json({ available: await isRegistrationInviteAvailable(tokenHash) });
  });

  app.post('/api/auth/register-invite', async (req, res) => {
    const { inviteCode, fullName, username, email, password, studentOrEmployeeId, section } = req.body ?? {};
    if (
      typeof inviteCode !== 'string' ||
      !/^[A-Za-z0-9_-]{40,50}$/.test(inviteCode) ||
      typeof fullName !== 'string' ||
      !fullName.trim() ||
      typeof username !== 'string' ||
      !username.trim() ||
      typeof email !== 'string' ||
      !email.trim() ||
      typeof password !== 'string' ||
      password.length < 8
    ) {
      res.status(400).json({
        error: 'Invite code, name, username, email, and a password of at least 8 characters are required.',
      });
      return;
    }

    const existing = await findUserByIdentifier(email);
    const existingUsername = await findUserByIdentifier(username);
    if (existing || existingUsername) {
      res.status(409).json({ error: 'Email or username already exists.' });
      return;
    }

    const user: StoredUser = {
      id: `usr_${crypto.randomUUID()}`,
      username: username.trim(),
      email: email.trim().toLowerCase(),
      passwordHash: hashPassword(password),
      fullName: fullName.trim(),
      role: 'user',
      department: 'All',
      title: 'PTC Student / Applicant',
      studentOrEmployeeId:
        typeof studentOrEmployeeId === 'string' ? studentOrEmployeeId.trim() : '',
      section: typeof section === 'string' ? section.trim() : '',
      avatarUrl: '',
      officeHours: '',
      bio: '',
      createdAt: new Date().toISOString(),
    };
    const result = await registerUserWithInvite(
      crypto.createHash('sha256').update(inviteCode).digest('hex'),
      user
    );
    if (result !== 'created') {
      const messages = {
        invalid: 'This registration link is invalid.',
        expired: 'This registration link has expired. Ask the Super Admin for a new one.',
        used: 'This registration link has already been used.',
        admin_limit: 'All 10 Admin accounts are already in use.',
      };
      res.status(result === 'admin_limit' ? 409 : 400).json({ error: messages[result] });
      return;
    }

    const createdUser = await findUserByIdentifier(user.email);
    if (!createdUser) {
      res.status(500).json({ error: 'Account was created but could not be loaded. Please contact the Super Admin.' });
      return;
    }
    const token = signSessionToken(createdUser);
    res.status(201).json({ token, user: toPublicUser(createdUser) });
  });

  // Open student registration
  app.post('/api/auth/register', async (req, res) => {
    const { fullName, section, email, password, studentOrEmployeeId } = req.body ?? {};
    if (
      typeof fullName !== 'string' ||
      typeof section !== 'string' ||
      typeof studentOrEmployeeId !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !fullName.trim() ||
      !section.trim() ||
      !studentOrEmployeeId.trim() ||
      !email.trim() ||
      password.length < 8 ||
      fullName.trim().length > 160 ||
      section.trim().length > 80 ||
      studentOrEmployeeId.trim().length > 64 ||
      email.trim().length > 254 ||
      !isInstitutionalEmail(email)
    ) {
      res.status(400).json({
        error: 'Provide your full name, section, institutional email ending in @paterostechnologicalcollege.edu.ph, Student ID, and a password of at least 8 characters.',
      });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedStudentId = studentOrEmployeeId.trim();
    const [existingAccount, existingStudentId] = await Promise.all([
      findUserByIdentifier(normalizedEmail),
      findUserByStudentId(normalizedStudentId),
    ]);
    if (existingAccount || existingStudentId) {
      res.status(409).json({
        error: existingStudentId
          ? 'An account with that Student ID already exists.'
          : 'An account with that email already exists.',
      });
      return;
    }

    const user: StoredUser = {
      id: `usr_${crypto.randomUUID()}`,
      username: normalizedEmail,
      email: normalizedEmail,
      passwordHash: hashPassword(password),
      fullName: fullName.trim(),
      role: 'user',
      department: 'All',
      title: 'PTC Student / Applicant',
      studentOrEmployeeId: normalizedStudentId,
      section: section.trim(),
      avatarUrl: '',
      officeHours: '',
      bio: '',
      createdAt: new Date().toISOString(),
    };

    await createUser(user);
    const emailNotification = await sendStudentRegistrationConfirmation(user);
    const token = signSessionToken(user);
    res.status(201).json({ token, user: toPublicUser(user), emailNotification });
  });

  // Sign In
  app.post('/api/auth/login', async (req, res) => {
    const { identifier, password } = req.body ?? {};
    if (typeof identifier !== 'string' || typeof password !== 'string' || !identifier.trim() || !password) {
      res.status(400).json({ error: 'Username or email and password are required.' });
      return;
    }

    const user = await findUserByIdentifier(identifier);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    const token = signSessionToken(user);
    res.json({ token, user: toPublicUser(user) });
  });

  app.post('/api/auth/password-reset/request', async (req, res) => {
    const { email } = req.body ?? {};
    if (
      typeof email !== 'string' ||
      email.trim().length > 254 ||
      !isInstitutionalEmail(email)
    ) {
      res.status(400).json({
        error: 'Enter your institutional email ending in @paterostechnologicalcollege.edu.ph.',
      });
      return;
    }

    const user = await findUserByEmail(email);
    if (user?.role === 'user') {
      const now = new Date();
      const createdAt = now.toISOString();
      const code = String(crypto.randomInt(100_000, 1_000_000));
      const created = await createPasswordResetCode(
        user.id,
        hashPasswordResetCode(user.id, code),
        createdAt,
        new Date(now.getTime() + PASSWORD_RESET_CODE_TTL_MS).toISOString(),
        new Date(now.getTime() - PASSWORD_RESET_RESEND_COOLDOWN_MS).toISOString()
      );
      if (created) {
        const notification = await sendPasswordResetCode(user.email, code);
        if (!notification.sent) {
          console.error('Password reset email could not be sent:', notification.message);
        }
      }
    }

    res.json({ message: PASSWORD_RESET_GENERIC_MESSAGE });
  });

  app.post('/api/auth/password-reset/confirm', async (req, res) => {
    const { email, code, newPassword, confirmPassword } = req.body ?? {};
    if (
      typeof email !== 'string' ||
      email.trim().length > 254 ||
      !isInstitutionalEmail(email) ||
      typeof code !== 'string' ||
      !/^\d{6}$/.test(code) ||
      typeof newPassword !== 'string' ||
      newPassword.length < 8 ||
      newPassword.length > 256 ||
      typeof confirmPassword !== 'string'
    ) {
      res.status(400).json({
        error: 'Enter your institutional email, six-digit code, and a password of 8 to 256 characters.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'The new passwords do not match.' });
      return;
    }

    const user = await findUserByEmail(email);
    const validCode = user?.role === 'user'
      ? await consumePasswordResetCode(
          user.id,
          hashPasswordResetCode(user.id, code),
          new Date().toISOString()
        )
      : false;
    if (!validCode || !user) {
      res.status(400).json({
        error: 'The code is invalid or expired. Request a new code and try again.',
      });
      return;
    }

    const updated = await updateUser(user.id, { passwordHash: hashPassword(newPassword) });
    if (!updated) {
      res.status(500).json({ error: 'The password could not be updated. Request a new code and try again.' });
      return;
    }
    res.json({ message: 'Password updated. You can now sign in.' });
  });

  // Current user profile
  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: toPublicUser(req.authUser!) });
  });

  // Update own profile (User, Admin, Super Admin)
  app.patch('/api/profile', requireAuth, async (req: AuthedRequest, res) => {
    const current = req.authUser!;
    const {
      fullName,
      email,
      title,
      studentOrEmployeeId,
      section,
      avatarUrl,
      officeHours,
      bio,
      currentPassword,
      newPassword,
    } = req.body ?? {};

    const patch: Partial<StoredUser> = {};
    if (typeof fullName === 'string' && fullName.trim()) {
      if (fullName.trim().length > 160) {
        res.status(400).json({ error: 'Full name must be 160 characters or fewer.' });
        return;
      }
      patch.fullName = fullName.trim();
    }
    if (email !== undefined) {
      const emailIsValid =
        typeof email === 'string' &&
        email.trim().length <= 254 &&
        (current.role === 'user'
          ? isInstitutionalEmail(email)
          : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()));
      if (
        !emailIsValid
      ) {
        res.status(400).json({
          error: current.role === 'user'
            ? 'Use your institutional email ending in @paterostechnologicalcollege.edu.ph.'
            : 'Enter a valid email address (maximum 254 characters).',
        });
        return;
      }
      const normalizedEmail = email.trim().toLowerCase();
      const existingEmail = await findUserByEmail(normalizedEmail);
      if (existingEmail && existingEmail.id !== current.id) {
        res.status(409).json({ error: 'That email address is already associated with another account.' });
        return;
      }
      patch.email = normalizedEmail;
    }
    if (typeof title === 'string') patch.title = title.trim();
    if (typeof studentOrEmployeeId === 'string') {
      if (studentOrEmployeeId.trim().length > 64) {
        res.status(400).json({ error: 'Student or employee ID must be 64 characters or fewer.' });
        return;
      }
      const normalizedStudentId = studentOrEmployeeId.trim();
      if (normalizedStudentId) {
        const existingStudent = await findUserByStudentId(normalizedStudentId);
        if (existingStudent && existingStudent.id !== current.id) {
          res.status(409).json({ error: 'That student or employee ID is already associated with another account.' });
          return;
        }
      }
      patch.studentOrEmployeeId = normalizedStudentId;
    }
    if (typeof section === 'string') {
      if (section.trim().length > 80) {
        res.status(400).json({ error: 'Section must be 80 characters or fewer.' });
        return;
      }
      patch.section = section.trim();
    }
    if (typeof officeHours === 'string') patch.officeHours = officeHours.trim();
    if (typeof bio === 'string') patch.bio = bio.trim();
    if (typeof avatarUrl === 'string') {
      patch.avatarUrl = avatarUrl.trim() ? sanitizeImageUrl(avatarUrl) : '';
    }

    if (typeof newPassword === 'string' && newPassword.length > 0) {
      if (newPassword.length < 6) {
        res.status(400).json({ error: 'New password must be at least 6 characters.' });
        return;
      }
      if (typeof currentPassword !== 'string' || !verifyPassword(currentPassword, current.passwordHash)) {
        res.status(400).json({ error: 'Current password is incorrect.' });
        return;
      }
      patch.passwordHash = hashPassword(newPassword);
    }

    const updated = await updateUser(current.id, patch);
    if (!updated) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    res.json({ user: toPublicUser(updated) });
  });

  // Super Admin: manage Admins & Users
  app.get('/api/users', requireSuperAdmin, async (_req, res) => {
    const all = await listUsers();
    res.json({ users: all.map(toPublicUser) });
  });

  app.post('/api/users', requireSuperAdmin, async (req, res) => {
    const {
      fullName,
      username,
      email,
      password,
      role,
      department,
      title,
      studentOrEmployeeId,
      section,
      officeHours,
    } =
      req.body ?? {};

    if (
      typeof fullName !== 'string' ||
      typeof username !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !fullName.trim() ||
      !username.trim() ||
      !email.trim() ||
      password.length < 6
    ) {
      res.status(400).json({ error: 'Provide full name, username, email, and password (min 6 chars).' });
      return;
    }

    const validRole: UserRole =
      role === 'super_admin' || role === 'admin' || role === 'user' ? role : 'admin';
    if (
      validRole === 'admin' &&
      (!ADMIN_DEPARTMENTS.includes(department) || department === 'All')
    ) {
      res.status(400).json({ error: 'Assign each Department Admin to one specific department.' });
      return;
    }
    const validDept: AdminDepartment = ADMIN_DEPARTMENTS.includes(department) ? department : 'All';

    const byEmail = await findUserByIdentifier(email);
    const byUsername = await findUserByIdentifier(username);
    if (byEmail || byUsername) {
      res.status(409).json({ error: 'Email or username already exists.' });
      return;
    }

    const currentUsers = await listUsers();
    if (validRole === 'admin' && currentUsers.filter((item) => item.role === 'admin').length >= 10) {
      res.status(409).json({ error: 'All 10 Department Admin profile slots are in use.' });
      return;
    }
    if (
      validRole === 'super_admin' &&
      currentUsers.some((item) => item.role === 'super_admin')
    ) {
      res.status(409).json({ error: 'The CESSCA Super Admin profile slot is already in use.' });
      return;
    }

    const newUser: StoredUser = {
      id: `usr_${crypto.randomUUID()}`,
      username: username.trim(),
      email: email.trim().toLowerCase(),
      passwordHash: hashPassword(password),
      fullName: fullName.trim(),
      role: validRole,
      department: validDept,
      title: typeof title === 'string' ? title.trim() : validRole === 'admin' ? `${validDept} Admin` : 'Student',
      studentOrEmployeeId: typeof studentOrEmployeeId === 'string' ? studentOrEmployeeId.trim() : '',
      section: typeof section === 'string' ? section.trim() : '',
      avatarUrl: '',
      officeHours: typeof officeHours === 'string' ? officeHours.trim() : '',
      bio: '',
      createdAt: new Date().toISOString(),
    };

    await createUser(newUser);
    res.status(201).json({ user: toPublicUser(newUser) });
  });

  app.delete('/api/users/:id', requireSuperAdmin, async (req: AuthedRequest, res) => {
    const targetId = String(req.params.id);
    if (targetId === req.authUser!.id) {
      res.status(400).json({ error: 'You cannot delete your own active Super Admin account.' });
      return;
    }
    const ok = await deleteUser(targetId);
    if (!ok) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.patch('/api/users/:id/password', requireSuperAdmin, async (req: AuthedRequest, res) => {
    const target = await findUserById(String(req.params.id));
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (target.role === 'super_admin') {
      res.status(403).json({ error: 'Super Admin passwords must be changed from that account’s profile.' });
      return;
    }

    const { newPassword } = req.body ?? {};
    if (typeof newPassword !== 'string' || newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }

    const updated = await updateUser(target.id, { passwordHash: hashPassword(newPassword) });
    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ updated: true });
  });

  // Site Settings (PTC Banner Picture, Mission, Vision)
  app.get('/api/site', async (_req, res) => {
    const settings = await getSiteSettings();
    res.json({ settings });
  });

  app.put('/api/site', requireSuperAdmin, async (req: AuthedRequest, res) => {
    const { ptcBannerUrl, ptcBannerCaption, missionText, visionText } = req.body ?? {};
    const existing = await getSiteSettings();
    const next = await saveSiteSettings({
      ptcBannerUrl:
        typeof ptcBannerUrl === 'string'
          ? ptcBannerUrl.trim()
            ? sanitizeImageUrl(ptcBannerUrl)
            : ''
          : existing.ptcBannerUrl,
      ptcBannerCaption:
        typeof ptcBannerCaption === 'string' ? ptcBannerCaption.trim() : existing.ptcBannerCaption,
      missionText: typeof missionText === 'string' ? missionText.trim() : existing.missionText,
      visionText: typeof visionText === 'string' ? visionText.trim() : existing.visionText,
      updatedAt: new Date().toISOString(),
      updatedBy: req.authUser!.fullName,
    });
    res.json({ settings: next });
  });

  // Announcements
  app.get('/api/announcements', async (req, res) => {
    const limit = req.query.limit === undefined ? 12 : Number(req.query.limit);
    const offset = req.query.offset === undefined ? 0 : Number(req.query.offset);
    if (
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 50 ||
      !Number.isSafeInteger(offset) ||
      offset < 0
    ) {
      res.status(400).json({ error: 'Announcement limit or offset is invalid.' });
      return;
    }

    const result = await listAnnouncements(offset, limit);
    res.json({
      ...result,
      hasMore: offset + result.announcements.length < result.total,
    });
  });

  app.post('/api/announcements', requireAdminOrSuper, async (req: AuthedRequest, res) => {
    const { title, category, summary, body, imageUrl } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim() || typeof summary !== 'string' || !summary.trim()) {
      res.status(400).json({ error: 'Title and summary are required.' });
      return;
    }
    const resolvedCategory =
      typeof category === 'string' && category.trim() ? category.trim() : 'CESSCA Advisory';
    if (
      !canManageAnnouncementCategory(
        req.authUser!.role,
        req.authUser!.department,
        resolvedCategory
      )
    ) {
      res.status(403).json({ error: 'You can only publish announcements for your assigned category.' });
      return;
    }
    const item = await createAnnouncement({
      id: `ann_${crypto.randomUUID()}`,
      title: title.trim(),
      category: resolvedCategory,
      summary: summary.trim(),
      body: typeof body === 'string' ? body.trim() : summary.trim(),
      imageUrl: typeof imageUrl === 'string' && imageUrl.trim() ? sanitizeImageUrl(imageUrl) : '',
      authorId: req.authUser!.id,
      authorName: req.authUser!.fullName,
      publishedAt: new Date().toISOString(),
    });
    res.status(201).json({ announcement: item });
  });

  app.patch('/api/announcements/:id', requireAdminOrSuper, async (req: AuthedRequest, res) => {
    const existing = await findAnnouncementById(String(req.params.id));
    if (!existing) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }

    const { title, category, summary, body, imageUrl } = req.body ?? {};
    if (
      typeof title !== 'string' ||
      !title.trim() ||
      typeof summary !== 'string' ||
      !summary.trim()
    ) {
      res.status(400).json({ error: 'Title and summary are required.' });
      return;
    }

    const resolvedCategory =
      typeof category === 'string' && category.trim() ? category.trim() : existing.category;
    if (
      !canManageAnnouncementCategory(
        req.authUser!.role,
        req.authUser!.department,
        existing.category
      ) ||
      !canManageAnnouncementCategory(
        req.authUser!.role,
        req.authUser!.department,
        resolvedCategory
      )
    ) {
      res.status(403).json({ error: 'You can only edit announcements for your assigned category.' });
      return;
    }

    const updated: AnnouncementItem = {
      ...existing,
      title: title.trim(),
      category: resolvedCategory,
      summary: summary.trim(),
      body: typeof body === 'string' ? body.trim() : summary.trim(),
      imageUrl:
        typeof imageUrl === 'string' && imageUrl.trim()
          ? sanitizeImageUrl(imageUrl)
          : '',
    };
    if (!(await updateAnnouncement(updated))) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }
    res.json({ announcement: updated });
  });

  app.delete('/api/announcements/:id', requireAdminOrSuper, async (req: AuthedRequest, res) => {
    if (req.authUser!.role !== 'super_admin') {
      const announcement = await findAnnouncementById(String(req.params.id));
      if (!announcement) {
        res.status(404).json({ error: 'Announcement not found.' });
        return;
      }
      if (
        !canManageAnnouncementCategory(
          req.authUser!.role,
          req.authUser!.department,
          announcement.category
        )
      ) {
        res.status(403).json({ error: 'You cannot delete announcements for this category.' });
        return;
      }
    }
    const ok = await deleteAnnouncement(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  // Appointments & Service Submissions
  app.get('/api/appointments', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const all = await listAppointments();
    if (user.role === 'super_admin') {
      res.json({ appointments: all });
      return;
    }
    if (user.role === 'admin') {
      if (user.department === 'All' || !ADMIN_DEPARTMENTS.includes(user.department)) {
        res.status(403).json({ error: 'This Admin account must be assigned to one department.' });
        return;
      }
      res.json({
        appointments: all.filter((item) => item.department === user.department),
      });
      return;
    }
    res.json({
      appointments: all.filter((item) => item.applicantUserId === user.id),
    });
  });

  app.post('/api/appointments', requireAuth, async (req: AuthedRequest, res) => {
    const {
      division,
      department,
      serviceName,
      subOption,
      counselorName,
      applicantName,
      applicantEmail,
      studentId,
      applicantSection,
      submitForStudent,
      preferredDate,
      preferredTime,
      notes,
      attachmentUrl,
    } = req.body ?? {};

    if (
      typeof serviceName !== 'string' ||
      !serviceName.trim() ||
      typeof applicantName !== 'string' ||
      !applicantName.trim() ||
      typeof applicantEmail !== 'string' ||
      !applicantEmail.trim() ||
      typeof preferredTime !== 'string' ||
      !preferredTime.trim()
    ) {
      res.status(400).json({
        error: 'Service name, applicant name, email, and an available appointment time are required.',
      });
      return;
    }

    const normalizedApplicantEmail = applicantEmail.trim().toLowerCase();
    if (
      normalizedApplicantEmail.length > 254 ||
      !isInstitutionalEmail(normalizedApplicantEmail)
    ) {
      res.status(400).json({
        error: 'Use the student’s institutional email ending in @paterostechnologicalcollege.edu.ph so we can send request updates.',
      });
      return;
    }
    const normalizedPreferredTime = preferredTime.trim();
    if (!isAvailableAppointmentTime(normalizedPreferredTime)) {
      res.status(400).json({
        error: 'Choose an appointment time between 8:00 AM and 5:00 PM.',
      });
      return;
    }

    const cesscaEmail = await getSuperAdminEmail();
    const validDivision: ServiceSubmission['division'] =
      division === 'CESSCA Services' ||
      division === 'Sports' ||
      division === 'Culture and the Arts' ||
      division === 'Other Services'
        ? division
        : 'CESSCA Services';

    const validDept: AdminDepartment = ADMIN_DEPARTMENTS.includes(department) ? department : 'All';
    const user = req.authUser!;
    if (user.role === 'admin' && !canManageDepartment(user, validDept)) {
      res.status(403).json({ error: 'You can only submit requests for your assigned department.' });
      return;
    }

    const submittedForStudent = submitForStudent === true;
    if (
      submittedForStudent &&
      user.role !== 'admin' &&
      user.role !== 'super_admin'
    ) {
      res.status(403).json({ error: 'Only service administrators can submit for a student.' });
      return;
    }
    if (user.role === 'admin' && !submittedForStudent) {
      res.status(400).json({ error: 'Select “Submit for a student” and enter the student details.' });
      return;
    }

    const student = submittedForStudent
      ? {
          fullName: typeof applicantName === 'string' ? applicantName.trim() : '',
          email: typeof applicantEmail === 'string' ? applicantEmail.trim().toLowerCase() : '',
          studentId: typeof studentId === 'string' ? studentId.trim() : '',
          section: typeof applicantSection === 'string' ? applicantSection.trim() : '',
        }
      : {
          fullName: user.fullName,
          email: user.email,
          studentId: user.studentOrEmployeeId,
          section: user.section,
        };
    if (!student.fullName || !student.email || !student.studentId || !student.section) {
      res.status(400).json({
        error: 'Complete the student name, section, institutional email, and Student ID before submitting.',
      });
      return;
    }
    if (
      student.fullName.length > 160 ||
      student.email.length > 254 ||
      student.studentId.length > 64 ||
      student.section.length > 80 ||
      !isInstitutionalEmail(student.email)
    ) {
      res.status(400).json({ error: 'Check the student details and provide valid information.' });
      return;
    }

    const registeredStudent = submittedForStudent
      ? await findUserByStudentId(student.studentId)
      : user;
    if (submittedForStudent && registeredStudent && registeredStudent.role !== 'user') {
      res.status(404).json({
        error: 'That Student ID belongs to a non-student account. Verify the student details.',
      });
      return;
    }
    if (registeredStudent && registeredStudent.role === 'user' && (
      registeredStudent.email.toLowerCase() !== student.email ||
      registeredStudent.fullName.trim().toLowerCase() !== student.fullName.toLowerCase() ||
      (registeredStudent.section.trim() &&
        registeredStudent.section.trim().toLowerCase() !== student.section.toLowerCase())
    )) {
      res.status(409).json({
        error: 'Student details do not match the registered profile. Ask the student to update their profile first.',
      });
      return;
    }
    const applicant = registeredStudent && registeredStudent.role === 'user'
      ? { ...registeredStudent, section: registeredStudent.section.trim() || student.section }
      : student;

    const refCode = `PTC-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const created = await createAppointment({
      id: `apt_${crypto.randomUUID()}`,
      referenceCode: refCode,
      division: validDivision,
      department: validDept,
      serviceName: serviceName.trim(),
      subOption: typeof subOption === 'string' ? subOption.trim() : '',
      counselorName: typeof counselorName === 'string' ? counselorName.trim() : '',
      applicantUserId: registeredStudent?.role === 'user' ? registeredStudent.id : null,
      applicantName: applicant.fullName,
      applicantEmail: applicant.email,
      studentId: 'studentOrEmployeeId' in applicant ? applicant.studentOrEmployeeId : applicant.studentId,
      applicantSection: applicant.section,
      submittedByUserId: submittedForStudent ? user.id : '',
      submittedByName: submittedForStudent ? user.fullName : '',
      preferredDate: typeof preferredDate === 'string' ? preferredDate.trim() : '',
      preferredTime: normalizedPreferredTime,
      notes: typeof notes === 'string' ? notes.trim() : '',
      attachmentUrl:
        typeof attachmentUrl === 'string' && attachmentUrl.trim() ? sanitizeImageUrl(attachmentUrl) : '',
      status: 'Pending',
      adminNotes: '',
      createdAt: new Date().toISOString(),
    });

    const [emailNotification, cesscaEmailNotification] = await Promise.all([
      sendRequestConfirmation(created),
      cesscaEmail
        ? sendNewRequestNotification(created, cesscaEmail)
        : Promise.resolve({
            sent: false,
            message: 'Request saved, but no CESSCA Super Admin email is configured.',
          }),
    ]);
    if (!cesscaEmail) {
      console.error('Unable to notify CESSCA: no Super Admin email is configured.');
    }
    res.status(201).json({ appointment: created, emailNotification, cesscaEmailNotification });
  });

  app.patch('/api/appointments/:id', requireAdminOrSuper, async (req: AuthedRequest, res) => {
    const target = await findAppointmentById(String(req.params.id));
    if (!target) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }
    if (!canManageDepartment(req.authUser!, target.department)) {
      res.status(403).json({ error: 'You do not have permission for this department.' });
      return;
    }

    const { status, adminNotes } = req.body ?? {};
    const validStatuses: AppointmentStatus[] = ['Pending', 'Approved', 'Scheduled', 'Completed', 'Declined'];
    const nextStatus: AppointmentStatus = validStatuses.includes(status) ? status : target.status;
    const nextNotes = typeof adminNotes === 'string' ? adminNotes.trim() : target.adminNotes;

    const updated = await updateAppointmentStatus(target.id, nextStatus, nextNotes);
    if (!updated) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }
    const emailNotification =
      updated.status !== target.status ? await sendRequestStatusUpdate(updated) : null;
    res.json({ appointment: updated, emailNotification });
  });

  // Clinic Center — Medicines Inventory
  app.get('/api/medicines', async (_req, res) => {
    const medicines = await listMedicines();
    res.json({ medicines });
  });

  app.post('/api/medicines', requireAdminOrSuper, async (req: AuthedRequest, res) => {
    if (!canManageDepartment(req.authUser!, 'Clinic Center')) {
      res.status(403).json({ error: 'Clinic Center Admin or Super Admin access required.' });
      return;
    }
    const { name, dosage, category, stockCount, unit, notes } = req.body ?? {};
    if (typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'Medicine name is required.' });
      return;
    }
    const item = await createMedicine({
      id: `med_${crypto.randomUUID()}`,
      name: name.trim(),
      dosage: typeof dosage === 'string' ? dosage.trim() : '',
      category: typeof category === 'string' ? category.trim() : 'General',
      stockCount: Math.max(0, Number(stockCount) || 0),
      unit: typeof unit === 'string' && unit.trim() ? unit.trim() : 'tablets',
      notes: typeof notes === 'string' ? notes.trim() : '',
      updatedAt: new Date().toISOString(),
      updatedBy: req.authUser!.fullName,
    });
    res.status(201).json({ medicine: item });
  });

  app.patch('/api/medicines/:id', requireAdminOrSuper, async (req: AuthedRequest, res) => {
    if (!canManageDepartment(req.authUser!, 'Clinic Center')) {
      res.status(403).json({ error: 'Clinic Center Admin or Super Admin access required.' });
      return;
    }
    const { name, dosage, category, stockCount, unit, notes } = req.body ?? {};
    const updated = await updateMedicine(String(req.params.id), {
      ...(typeof name === 'string' && name.trim() ? { name: name.trim() } : {}),
      ...(typeof dosage === 'string' ? { dosage: dosage.trim() } : {}),
      ...(typeof category === 'string' ? { category: category.trim() } : {}),
      ...(stockCount !== undefined ? { stockCount: Math.max(0, Number(stockCount) || 0) } : {}),
      ...(typeof unit === 'string' ? { unit: unit.trim() } : {}),
      ...(typeof notes === 'string' ? { notes: notes.trim() } : {}),
      updatedBy: req.authUser!.fullName,
    });
    if (!updated) {
      res.status(404).json({ error: 'Medicine not found.' });
      return;
    }
    res.json({ medicine: updated });
  });

  app.delete('/api/medicines/:id', requireAdminOrSuper, async (req: AuthedRequest, res) => {
    if (!canManageDepartment(req.authUser!, 'Clinic Center')) {
      res.status(403).json({ error: 'Clinic Center Admin or Super Admin access required.' });
      return;
    }
    const ok = await deleteMedicine(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Medicine not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  // Plumage — Contributions & Report / News
  app.get('/api/plumage', async (req: AuthedRequest, res) => {
    const all = await listPlumagePosts();
    const user = req.authUser;
    if (user && canManageDepartment(user, 'Plumage')) {
      res.json({ posts: all });
      return;
    }
    res.json({
      posts: all.filter(
        (p) => p.status === 'Published' || (user && p.authorId === user.id)
      ),
    });
  });

  app.post('/api/plumage', requireAuth, async (req: AuthedRequest, res) => {
    const { postType, title, content, imageUrl, authorName } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim() || typeof content !== 'string' || !content.trim()) {
      res.status(400).json({ error: 'Title and content are required.' });
      return;
    }
    const user = req.authUser;
    const isPlumageManager = user ? canManageDepartment(user, 'Plumage') : false;
    const resolvedType: PlumagePost['postType'] =
      postType === 'Report / News' && isPlumageManager ? 'Report / News' : 'Contribution';

    const created = await createPlumagePost({
      id: `plm_${crypto.randomUUID()}`,
      postType: resolvedType,
      title: title.trim(),
      content: content.trim(),
      imageUrl: typeof imageUrl === 'string' && imageUrl.trim() ? sanitizeImageUrl(imageUrl) : '',
      authorId: user?.id ?? null,
      authorName:
        user?.fullName || (typeof authorName === 'string' && authorName.trim() ? authorName.trim() : 'PTC Contributor'),
      status: isPlumageManager ? 'Published' : 'Pending Review',
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ post: created });
  });

  app.patch('/api/plumage/:id', requireAdminOrSuper, async (req: AuthedRequest, res) => {
    if (!canManageDepartment(req.authUser!, 'Plumage')) {
      res.status(403).json({ error: 'Plumage Admin or Super Admin access required.' });
      return;
    }
    const { status } = req.body ?? {};
    const validStatus: PlumagePost['status'] =
      status === 'Published' || status === 'Pending Review' || status === 'Archived'
        ? status
        : 'Published';
    const updated = await updatePlumagePostStatus(String(req.params.id), validStatus);
    if (!updated) {
      res.status(404).json({ error: 'Plumage item not found.' });
      return;
    }
    res.json({ post: updated });
  });

  // Upload chunks separately to stay within Vercel's request-size limit.
  app.post('/api/upload', requireAuth, async (req: AuthedRequest, res) => {
    const folder = typeof req.body?.folder === 'string' ? req.body.folder : 'media';
    const user = req.authUser!;
    if (
      !['avatars', 'attachments', 'announcements', 'plumage', 'ptc-banner'].includes(folder) ||
      (folder === 'announcements' && user.role !== 'admin' && user.role !== 'super_admin') ||
      (folder === 'plumage' &&
        user.role === 'admin' &&
        !canManageDepartment(user, 'Plumage')) ||
      (folder === 'ptc-banner' && user.role !== 'super_admin')
    ) {
      res.status(403).json({ error: 'You do not have permission to upload files for this feature.' });
      return;
    }

    const { filename, contentType, fileSize } = req.body ?? {};
    const allowedExtensions = new Set(['.png', '.jpg', '.jpeg', '.webp', '.pdf']);
    const allowedMimeTypes = new Set(['image/png', 'image/jpeg', 'image/webp', 'application/pdf']);
    if (
      typeof filename !== 'string' ||
      typeof contentType !== 'string' ||
      !allowedExtensions.has(path.extname(filename).toLowerCase()) ||
      !allowedMimeTypes.has(contentType)
    ) {
      res.status(400).json({ error: 'Only PNG, JPG, WEBP images and PDF documents are permitted.' });
      return;
    }
    if (
      !Number.isSafeInteger(fileSize) ||
      fileSize < 1 ||
      fileSize > 8 * 1024 * 1024
    ) {
      res.status(400).json({ error: 'File size must be between 1 byte and 8 MB.' });
      return;
    }

    try {
      const upload = await beginMediaUpload({
        filename,
        contentType,
        folder,
        fileSize,
        chunkCount: Math.ceil(fileSize / MEDIA_CHUNK_SIZE),
        createdBy: user.id,
      });
      res.status(201).json(upload);
    } catch (error) {
      console.error('Unable to start media upload:', error);
      res.status(500).json({ error: 'Unable to start media upload in Turso.' });
    }
  });

  app.put('/api/upload/:uploadId/:chunkIndex', requireAuth, async (req: AuthedRequest, res) => {
    const { uploadId } = req.params;
    const chunkIndex = Number(req.params.chunkIndex);
    const { base64Data } = req.body ?? {};
    if (
      !/^[A-Za-z0-9_-]{32}$/.test(uploadId) ||
      !/^\d+$/.test(req.params.chunkIndex) ||
      !Number.isSafeInteger(chunkIndex) ||
      typeof base64Data !== 'string' ||
      base64Data.length > Math.ceil(MEDIA_CHUNK_SIZE / 3) * 4
    ) {
      res.status(400).json({ error: 'Invalid media chunk.' });
      return;
    }

    const data = Buffer.from(base64Data, 'base64');
    if (!data.length || data.toString('base64') !== base64Data) {
      res.status(400).json({ error: 'Media chunk must be valid base64 data.' });
      return;
    }

    try {
      const result = await saveMediaUploadChunk({
        uploadId,
        chunkIndex,
        data,
        createdBy: req.authUser!.id,
      });
      if (result === 'invalid') {
        res.status(404).json({ error: 'Media upload was not found.' });
        return;
      }
      if (result === 'invalid_chunk') {
        res.status(400).json({ error: 'Media chunk has an invalid size.' });
        return;
      }
      res.json({ stored: true });
    } catch (error) {
      console.error('Unable to store media chunk:', error);
      res.status(500).json({ error: 'Unable to store media in Turso.' });
    }
  });

  app.post('/api/upload/:uploadId/complete', requireAuth, async (req: AuthedRequest, res) => {
    const { uploadId } = req.params;
    if (!/^[A-Za-z0-9_-]{32}$/.test(uploadId)) {
      res.status(400).json({ error: 'Invalid media upload.' });
      return;
    }

    try {
      const result = await completeMediaUpload(uploadId, req.authUser!.id);
      if (result.status === 'invalid') {
        res.status(404).json({ error: 'Media upload was not found.' });
        return;
      }
      if (result.status === 'incomplete') {
        res.status(409).json({ error: 'Some media chunks are missing or incomplete.' });
        return;
      }
      res.status(201).json({ url: `/api/media/${result.mediaId}`, mode: 'turso' });
    } catch (error) {
      console.error('Unable to finalize media upload:', error);
      res.status(500).json({ error: 'Unable to save media to Turso.' });
    }
  });

  app.get('/api/media/:id', async (req, res) => {
    const { id } = req.params;
    if (!/^[A-Za-z0-9_-]{32}$/.test(id)) {
      res.status(404).end();
      return;
    }

    try {
      const media = await findMediaFile(id);
      if (!media) {
        res.status(404).end();
        return;
      }
      res.status(200).set({
        'Content-Type': media.contentType,
        'Content-Length': String(media.fileSize),
        'Content-Disposition': 'inline',
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      });
      for (const chunk of media.chunks) res.write(chunk);
      res.end();
    } catch (error) {
      console.error('Unable to read media from Turso:', error);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Unable to read media from Turso.' });
      } else {
        res.end();
      }
    }
  });

  return app;
}

async function startServer() {
  const app = await createApiApp();

  // Vite middleware for localhost development or static build in production
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist'));
  if (isProd) {
    app.use(express.static(path.resolve(process.cwd(), 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(process.cwd(), 'dist/index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PTC CESSCA localhost portal running at http://localhost:${PORT}`);
  });
}

if (
  process.env.VERCEL !== '1' &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  void startServer();
}
