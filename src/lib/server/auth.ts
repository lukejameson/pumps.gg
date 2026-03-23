import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { db, users, sessions, type User, type NewUser } from './db';
import { eq } from 'drizzle-orm';
import { config } from './env';

const BCRYPT_ROUNDS = 12;
const SESSION_COOKIE_NAME = 'session';

export function getSessionCookieName(): string {
	return SESSION_COOKIE_NAME;
}

export async function hashPassword(password: string): Promise<string> {
	return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
	return bcrypt.compare(password, hash);
}

export async function createUser(
	email: string,
	password: string,
	role: 'user' | 'admin' | 'provider' = 'user'
): Promise<User> {
	const passwordHash = await hashPassword(password);
	const [user] = await db
		.insert(users)
		.values({
			email: email.toLowerCase(),
			passwordHash,
			role
		})
		.returning();
	return user;
}

export async function getUserByEmail(email: string): Promise<User | null> {
	const [user] = await db.select().from(users).where(eq(users.email, email.toLowerCase()));
	return user || null;
}

export async function createSession(userId: string): Promise<{ sessionId: string; expiresAt: Date }> {
	const expiresAt = new Date(Date.now() + config.session.maxAge);
	const [session] = await db
		.insert(sessions)
		.values({
			userId,
			expiresAt
		})
		.returning();
	return {
		sessionId: session.id,
		expiresAt: session.expiresAt
	};
}

export async function getSession(
	sessionId: string
): Promise<{ user: Omit<User, 'passwordHash'>; sessionId: string } | null> {
	const [session] = await db
		.select({
			id: sessions.id,
			userId: sessions.userId,
			expiresAt: sessions.expiresAt,
			email: users.email,
			username: users.username,
			role: users.role,
			reputationScore: users.reputationScore,
			totalSubmissions: users.totalSubmissions,
			verifiedSubmissions: users.verifiedSubmissions,
			emailVerified: users.emailVerified,
			bannedAt: users.bannedAt,
			lastLogin: users.lastLogin,
			createdAt: users.createdAt
		})
		.from(sessions)
		.innerJoin(users, eq(sessions.userId, users.id))
		.where(eq(sessions.id, sessionId));

	if (!session) {
		return null;
	}

	// Check if session has expired
	if (new Date() > session.expiresAt) {
		await db.delete(sessions).where(eq(sessions.id, sessionId));
		return null;
	}

	const { id, userId, expiresAt, ...userData } = session;

	return {
		user: {
			id: userId,
			...userData
		} as Omit<User, 'passwordHash'>,
		sessionId
	};
}

export async function deleteSession(sessionId: string): Promise<void> {
	await db.delete(sessions).where(eq(sessions.id, sessionId));
}

export function createSessionCookie(sessionId: string, expiresAt: Date): string {
	const isProduction = process.env.NODE_ENV === 'production';
	return [
		`${SESSION_COOKIE_NAME}=${sessionId}`,
		`Path=/`,
		`HttpOnly`,
		`SameSite=Strict`,
		isProduction ? `Secure` : '',
		`Expires=${expiresAt.toUTCString()}`
	]
		.filter(Boolean)
		.join('; ');
}

export function createLogoutCookie(): string {
	return [
		`${SESSION_COOKIE_NAME}=`,
		`Path=/`,
		`HttpOnly`,
		`SameSite=Strict`,
		`Max-Age=0`
	]
		.filter(Boolean)
		.join('; ');
}

export async function setVerificationCode(userId: string, code: string): Promise<void> {
	const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes
	await db.update(users).set({
		verificationCode: code,
		verificationCodeExpiresAt: expiresAt
	}).where(eq(users.id, userId));
}

export async function verifyEmailCode(userId: string, code: string): Promise<{ success: boolean; error?: string }> {
	const [user] = await db.select().from(users).where(eq(users.id, userId));

	if (!user) {
		return { success: false, error: 'User not found' };
	}

	if (user.emailVerified) {
		return { success: false, error: 'Email already verified' };
	}

	if (!user.verificationCode || !user.verificationCodeExpiresAt) {
		return { success: false, error: 'No verification code found. Please request a new one.' };
	}

	if (new Date() > user.verificationCodeExpiresAt) {
		return { success: false, error: 'Verification code has expired. Please request a new one.' };
	}

	// Timing-safe comparison to prevent timing attacks
	const codeMatch = crypto.timingSafeEqual(
		Buffer.from(user.verificationCode),
		Buffer.from(code.padEnd(6, '0').slice(0, 6))
	);

	if (!codeMatch) {
		return { success: false, error: 'Invalid verification code' };
	}

	await db.update(users).set({
		emailVerified: new Date(),
		verificationCode: null,
		verificationCodeExpiresAt: null
	}).where(eq(users.id, userId));

	return { success: true };
}

export async function markEmailVerified(userId: string): Promise<void> {
	await db.update(users).set({
		emailVerified: new Date(),
		verificationCode: null,
		verificationCodeExpiresAt: null
	}).where(eq(users.id, userId));
}

export async function ensureAdminExists(): Promise<void> {
	const adminUser = await getUserByEmail(config.admin.email);

	if (!adminUser) {
		const tempPassword = crypto.randomBytes(32).toString('hex');
		await createUser(config.admin.email, tempPassword, 'admin');
		console.log(`✓ Admin user created: ${config.admin.email}`);
		console.log(`  Temporary password: ${tempPassword}`);
		console.log(`  Change this immediately in production!`);
	}
}
