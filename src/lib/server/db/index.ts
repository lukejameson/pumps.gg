import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';
import { env } from '$env/dynamic/private';

// Lazy initialization to avoid errors during build-time
let _client: ReturnType<typeof postgres> | null = null;
let _db: ReturnType<typeof drizzle<typeof schema>> | null = null;

function getClient() {
	if (!_client) {
		const connectionString = env.DATABASE_URL;
		if (!connectionString) {
			throw new Error('DATABASE_URL environment variable is required');
		}
		_client = postgres(connectionString, {
			max: 30,
			idle_timeout: 60 * 10,
			connect_timeout: 30,
			max_lifetime: 60 * 60
		});
	}
	return _client;
}

function getDb() {
	if (!_db) {
		_db = drizzle(getClient(), { schema });
	}
	return _db;
}

/**
 * Execute database query with retry logic for connection failures
 */
async function executeWithRetry<T>(
	operation: () => Promise<T>,
	maxRetries = 3
): Promise<T> {
	let lastError: Error | null = null;

	for (let attempt = 1; attempt <= maxRetries; attempt++) {
		try {
			return await operation();
		} catch (error) {
			lastError = error as Error;
			const errorMessage = lastError.message?.toLowerCase() || '';

			const isConnectionError =
				errorMessage.includes('connection') ||
				errorMessage.includes('closed') ||
				errorMessage.includes('terminated') ||
				errorMessage.includes('timeout') ||
				errorMessage.includes('network') ||
				errorMessage.includes('econnreset') ||
				errorMessage.includes('socket');

			if (!isConnectionError || attempt === maxRetries) {
				throw error;
			}

			console.warn(
				`[DB] Connection error on attempt ${attempt}/${maxRetries}, retrying...`,
				errorMessage
			);

			await new Promise((resolve) => setTimeout(resolve, 100 * Math.pow(2, attempt - 1)));
			_client = null;
			_db = null;
		}
	}

	throw lastError;
}

/**
 * Recursive proxy wrapping all function calls with retry logic
 */
function createRetryProxy<T extends object>(target: T): T {
	return new Proxy(target, {
		get(obj, prop) {
			const value = (obj as any)[prop];

			if (typeof value === 'function') {
				return (...args: any[]) => {
					const result = value.apply(obj, args);

					if (result !== null && typeof result === 'object') {
						return createRetryProxy(result);
					}

					return result;
				};
			}

			if (value && typeof value.then === 'function') {
				return executeWithRetry(() => value);
			}

			return value;
		}
	});
}

/**
 * Database proxy with automatic retry logic
 */
export const db = new Proxy({} as ReturnType<typeof drizzle<typeof schema>>, {
	get(_target, prop) {
		const dbInstance = getDb();
		const value = (dbInstance as any)[prop];

		if (typeof value === 'function') {
			return (...args: any[]) => {
				const result = value.apply(dbInstance, args);

				if (result !== null && typeof result === 'object') {
					return createRetryProxy(result);
				}

				return executeWithRetry(() => result);
			};
		}

		return value;
	}
});

export * from './schema';
