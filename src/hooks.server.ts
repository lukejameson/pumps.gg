import type { Handle } from '@sveltejs/kit';
import { getSession, getSessionCookieName, ensureAdminExists } from '$lib/server/auth';
import { dev } from '$app/environment';
import { validateConfig } from '$lib/server/env';

let initialized = false;

async function initialize() {
	if (initialized) return;
	initialized = true;

	try {
		const configErrors = validateConfig();
		if (configErrors.length > 0) {
			console.error('Configuration errors:');
			configErrors.forEach((err) => console.error(`  - ${err}`));
			throw new Error('Invalid configuration');
		}

		await ensureAdminExists();
		console.log('✓ Server initialized');
	} catch (error) {
		console.error('Initialization error:', error);
		throw error;
	}
}

function getSecurityHeaders(): Record<string, string> {
	return {
		'X-Frame-Options': 'DENY',
		'X-Content-Type-Options': 'nosniff',
		'X-XSS-Protection': '1; mode=block',
		'Referrer-Policy': 'strict-origin-when-cross-origin',
		'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self), interest-cohort=()',
		...(dev ? {} : { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' })
	};
}

function isValidOrigin(request: Request, url: URL): boolean {
	const origin = request.headers.get('origin');
	const referer = request.headers.get('referer');

	if (request.method === 'GET' || request.method === 'HEAD' || request.method === 'OPTIONS') {
		return true;
	}

	if (dev) {
		return true;
	}

	if (origin) {
		try {
			const originUrl = new URL(origin);
			return originUrl.host === url.host;
		} catch {
			return false;
		}
	}

	if (referer) {
		try {
			const refererUrl = new URL(referer);
			return refererUrl.host === url.host;
		} catch {
			return false;
		}
	}

	return !url.pathname.startsWith('/api/');
}

export const handle: Handle = async ({ event, resolve }) => {
	await initialize();

	if (!isValidOrigin(event.request, event.url)) {
		return new Response(JSON.stringify({ error: 'Invalid request origin' }), {
			status: 403,
			headers: {
				'Content-Type': 'application/json',
				...getSecurityHeaders()
			}
		});
	}

	const sessionId = event.cookies.get(getSessionCookieName());

	if (sessionId) {
		const sessionData = await getSession(sessionId);
		if (sessionData) {
			event.locals.user = sessionData.user;
			event.locals.sessionId = sessionId;
		} else {
			event.locals.user = null;
			event.locals.sessionId = null;
		}
	} else {
		event.locals.user = null;
		event.locals.sessionId = null;
	}

	const response = await resolve(event);

	const securityHeaders = getSecurityHeaders();
	for (const [key, value] of Object.entries(securityHeaders)) {
		response.headers.set(key, value);
	}

	return response;
};
