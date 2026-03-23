import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { verifyEmailCode, setVerificationCode } from '$lib/server/auth';
import { checkRateLimit, RATE_LIMITS, getRateLimitHeaders } from '$lib/server/ratelimit';
import { generateVerificationCode, sendVerificationEmail } from '$lib/server/email';
import { db, users } from '$lib/server/db';
import { eq } from 'drizzle-orm';

// Verify email with code
export const POST: RequestHandler = async ({ request, locals, getClientAddress }) => {
	const ip = getClientAddress();

	const rateLimit = checkRateLimit(`verify:${ip}`, RATE_LIMITS.authLogin);
	if (!rateLimit.allowed) {
		return json(
			{ error: 'Too many verification attempts. Please try again later.' },
			{ status: 429, headers: getRateLimitHeaders(rateLimit) }
		);
	}

	if (!locals.user) {
		throw error(401, 'Please log in first');
	}

	let body;
	try {
		body = await request.json();
	} catch {
		throw error(400, 'Invalid request body');
	}

	const { code } = body;

	if (!code || typeof code !== 'string') {
		throw error(400, 'Verification code is required');
	}

	const cleanCode = code.replace(/\s/g, '').slice(0, 6);

	if (!/^\d{6}$/.test(cleanCode)) {
		throw error(400, 'Invalid verification code format. Please enter a 6-digit code.');
	}

	const result = await verifyEmailCode(locals.user.id, cleanCode);

	if (!result.success) {
		return json({ error: result.error }, { status: 400 });
	}

	return json({ success: true, message: 'Email verified successfully' });
};

// Resend verification email
export const PUT: RequestHandler = async ({ locals, getClientAddress }) => {
	const ip = getClientAddress();

	const rateLimit = checkRateLimit(`resend-verify:${ip}`, RATE_LIMITS.passwordReset);
	if (!rateLimit.allowed) {
		return json(
			{ error: 'Too many resend attempts. Please try again later.' },
			{ status: 429, headers: getRateLimitHeaders(rateLimit) }
		);
	}

	if (!locals.user) {
		throw error(401, 'Please log in first');
	}

	const [user] = await db.select().from(users).where(eq(users.id, locals.user.id));

	if (!user) {
		throw error(404, 'User not found');
	}

	if (user.emailVerified) {
		return json({ error: 'Email is already verified' }, { status: 400 });
	}

	const verificationCode = generateVerificationCode();
	await setVerificationCode(locals.user.id, verificationCode);

	const emailResult = await sendVerificationEmail(user.email, verificationCode);

	if (!emailResult.success) {
		console.error('Failed to resend verification email:', emailResult.error);
		return json({ error: 'Failed to send verification email. Please try again.' }, { status: 500 });
	}

	return json({ success: true, message: 'Verification email sent' });
};
