interface RateLimitConfig {
	windowMs: number;
	maxRequests: number;
}

interface RateLimitResult {
	allowed: boolean;
	remaining: number;
	resetAt: Date;
}

interface RateLimitStore {
	[key: string]: {
		requests: number;
		resetAt: number;
	};
}

const store: RateLimitStore = {};

const RATE_LIMITS = {
	priceSubmit: { windowMs: 3600000, maxRequests: 10 }, // 10 per hour
	vote: { windowMs: 3600000, maxRequests: 50 }, // 50 per hour
	authLogin: { windowMs: 900000, maxRequests: 5 }, // 5 per 15 min
	authRegister: { windowMs: 3600000, maxRequests: 3 }, // 3 per hour
	passwordReset: { windowMs: 3600000, maxRequests: 3 } // 3 per hour
};

export function checkRateLimit(
	key: string,
	config: RateLimitConfig
): RateLimitResult {
	const now = Date.now();
	const entry = store[key];

	if (!entry || now > entry.resetAt) {
		// New window or expired
		store[key] = {
			requests: 1,
			resetAt: now + config.windowMs
		};
		return {
			allowed: true,
			remaining: config.maxRequests - 1,
			resetAt: new Date(store[key].resetAt)
		};
	}

	entry.requests++;
	const allowed = entry.requests <= config.maxRequests;

	return {
		allowed,
		remaining: Math.max(0, config.maxRequests - entry.requests),
		resetAt: new Date(entry.resetAt)
	};
}

export function getRateLimitHeaders(result: RateLimitResult): Record<string, string> {
	return {
		'X-RateLimit-Remaining': result.remaining.toString(),
		'X-RateLimit-Reset': Math.floor(result.resetAt.getTime() / 1000).toString(),
		'Retry-After': result.remaining === 0 ? Math.ceil((result.resetAt.getTime() - Date.now()) / 1000).toString() : '0'
	};
}

export { RATE_LIMITS };
