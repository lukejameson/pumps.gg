import { json, type RequestHandler } from '@sveltejs/kit';
import { getUserByEmail, createUser, createSession, setVerificationCode, markEmailVerified } from '$lib/server/auth';
import { checkRateLimit, getRateLimitHeaders, RATE_LIMITS } from '$lib/server/ratelimit';
import { generateVerificationCode, sendVerificationEmail } from '$lib/server/email';
import { config } from '$lib/server/env';

export const POST: RequestHandler = async ({ request, getClientAddress, cookies }) => {
	const body = await request.json();
	const { email, password } = body;

	if (!email || !password) {
		return json({ error: 'Email and password are required' }, { status: 400 });
	}

	if (password.length < 8) {
		return json({ error: 'Password must be at least 8 characters' }, { status: 400 });
	}

	const ipAddress = getClientAddress();
	const rateLimitKey = `auth:register:${ipAddress}`;
	const rateLimitResult = checkRateLimit(rateLimitKey, RATE_LIMITS.authRegister);

	const headers = { ...getRateLimitHeaders(rateLimitResult) };

	if (!rateLimitResult.allowed) {
		return json({ error: 'Too many registration attempts. Please try again later.' }, { status: 429, headers });
	}

	const existingUser = await getUserByEmail(email);

	if (existingUser) {
		return json({ error: 'Email already registered' }, { status: 400, headers });
	}

	const user = await createUser(email, password, 'user');
	const { sessionId } = await createSession(user.id);

	cookies.set('session', sessionId, {
		path: '/',
		httpOnly: true,
		sameSite: 'strict',
		secure: process.env.NODE_ENV === 'production',
		maxAge: 30 * 24 * 60 * 60
	});

	let emailVerified = false;

	if (config.email.verificationEnabled) {
		const verificationCode = generateVerificationCode();
		await setVerificationCode(user.id, verificationCode);

		const emailResult = await sendVerificationEmail(email.toLowerCase().trim(), verificationCode);
		if (!emailResult.success) {
			console.error('Failed to send verification email:', emailResult.error);
		}
	} else {
		await markEmailVerified(user.id);
		emailVerified = true;
	}

	return json(
		{
			user: {
				id: user.id,
				email: user.email,
				role: user.role,
				emailVerified
			},
			requiresVerification: config.email.verificationEnabled && !emailVerified
		},
		{ status: 201, headers }
	);
};
