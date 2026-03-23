import { env as privateEnv } from '$env/dynamic/private';
import { env as publicEnv } from '$env/dynamic/public';

export const config = {
	database: {
		url: privateEnv.DATABASE_URL || ''
	},
	session: {
		secret: privateEnv.SESSION_SECRET || '',
		maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days
	},
	photos: {
		maxSize: Number(privateEnv.PHOTO_UPLOAD_MAX_SIZE) || 5242880,
		storagePath: privateEnv.PHOTO_STORAGE_PATH || './uploads'
	},
	admin: {
		email: privateEnv.ADMIN_EMAIL || 'admin@pumps.gg'
	},
	site: {
		url: publicEnv.PUBLIC_SITE_URL || 'http://localhost:5173'
	},
	email: {
		resendApiKey: privateEnv.RESEND_API_KEY || '',
		fromAddress: privateEnv.EMAIL_FROM_ADDRESS || 'noreply@pumps.gg',
		fromName: privateEnv.EMAIL_FROM_NAME || 'pumps.gg',
		verificationEnabled: privateEnv.EMAIL_VERIFICATION_ENABLED !== 'false'
	},
	ocr: {
		serviceUrl: privateEnv.OCR_SERVICE_URL ?? 'http://localhost:3001'
	}
};

export function validateConfig(): string[] {
	const errors: string[] = [];

	if (!config.database.url) {
		errors.push('DATABASE_URL is required');
	}
	if (!config.session.secret || config.session.secret.length < 32) {
		errors.push('SESSION_SECRET is required and must be at least 32 characters');
	}

	return errors;
}
