import { json, type RequestHandler } from '@sveltejs/kit';
import { getUserByEmail, verifyPassword, createSession, createSessionCookie } from '$lib/server/auth';
import { checkRateLimit, getRateLimitHeaders, RATE_LIMITS } from '$lib/server/ratelimit';

export const POST: RequestHandler = async ({ request, getClientAddress, cookies }) => {
	const body = await request.json();
	const { email, password } = body;

	if (!email || !password) {
		return json({ error: 'Email and password are required' }, { status: 400 });
	}

	const ipAddress = getClientAddress();
	const rateLimitKey = `auth:login:${ipAddress}`;
	const rateLimitResult = checkRateLimit(rateLimitKey, RATE_LIMITS.authLogin);

	const headers = { ...getRateLimitHeaders(rateLimitResult) };

	if (!rateLimitResult.allowed) {
		return json({ error: 'Too many login attempts. Please try again later.' }, { status: 429, headers });
	}

	const user = await getUserByEmail(email);

	if (!user) {
		return json({ error: 'Invalid email or password' }, { status: 401, headers });
	}

	if (user.bannedAt) {
		return json({ error: 'This account has been banned' }, { status: 403, headers });
	}

	const passwordValid = await verifyPassword(password, user.passwordHash);

	if (!passwordValid) {
		return json({ error: 'Invalid email or password' }, { status: 401, headers });
	}

	const { sessionId, expiresAt } = await createSession(user.id);

	cookies.set('session', sessionId, {
		path: '/',
		httpOnly: true,
		sameSite: 'strict',
		secure: process.env.NODE_ENV === 'production',
		maxAge: 30 * 24 * 60 * 60 // 30 days
	});

	const { passwordHash, ...userWithoutPassword } = user;

	// Track login event
	const response = json({ user: userWithoutPassword }, { status: 200, headers });
	// Note: Analytics tracking happens client-side, you can also add server-side logging here

	return response;
};
