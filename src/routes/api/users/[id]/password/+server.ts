import { json, type RequestHandler } from '@sveltejs/kit';
import { db, users } from '$lib/server/db';
import { eq } from 'drizzle-orm';
import { hashPassword, verifyPassword } from '$lib/server/auth';

const MIN_PASSWORD_LENGTH = 8;

interface PasswordChangeRequest {
	currentPassword: string;
	newPassword: string;
}

function validatePassword(password: string): { valid: boolean; error?: string } {
	if (!password) {
		return { valid: false, error: 'New password is required' };
	}

	if (password.length < MIN_PASSWORD_LENGTH) {
		return { valid: false, error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` };
	}

	// Check for at least one uppercase, one lowercase, and one number
	const hasUppercase = /[A-Z]/.test(password);
	const hasLowercase = /[a-z]/.test(password);
	const hasNumber = /[0-9]/.test(password);

	if (!hasUppercase || !hasLowercase || !hasNumber) {
		return {
			valid: false,
			error: 'Password must contain at least one uppercase letter, one lowercase letter, and one number'
		};
	}

	return { valid: true };
}

export const POST: RequestHandler = async ({ locals, params, request }) => {
	// Check authentication
	if (!locals.user) {
		return json({ error: 'Unauthorized - Please log in' }, { status: 401 });
	}

	const userId = params.id;
	if (!userId) {
		return json({ error: 'User ID is required' }, { status: 400 });
	}

	// Only allow users to change their own password, or admins can change any
	const isAdmin = locals.user.role === 'admin';
	const isOwnAccount = userId === locals.user.id;

	if (!isOwnAccount && !isAdmin) {
		return json({ error: 'Forbidden - Can only change your own password' }, { status: 403 });
	}

	let body: PasswordChangeRequest;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Invalid JSON in request body' }, { status: 400 });
	}

	const { currentPassword, newPassword } = body;

	// Current password is required for non-admin users changing their own password
	if (!isAdmin && !currentPassword) {
		return json({ error: 'Current password is required' }, { status: 400 });
	}

	if (!newPassword) {
		return json({ error: 'New password is required' }, { status: 400 });
	}

	// Validate new password
	const validation = validatePassword(newPassword);
	if (!validation.valid) {
		return json({ error: validation.error }, { status: 400 });
	}

	try {
		// Check if user exists and get password hash
		const [existingUser] = await db
			.select({
				id: users.id,
				email: users.email,
				passwordHash: users.passwordHash
			})
			.from(users)
			.where(eq(users.id, userId));

		if (!existingUser) {
			return json({ error: 'User not found' }, { status: 404 });
		}

		// Verify current password (skip for admin changing other users' passwords without current password)
		if (!isAdmin || isOwnAccount) {
			if (!currentPassword) {
				return json({ error: 'Current password is required' }, { status: 400 });
			}

			const passwordValid = await verifyPassword(currentPassword, existingUser.passwordHash);
			if (!passwordValid) {
				return json({ error: 'Current password is incorrect' }, { status: 401 });
			}
		}

		// Hash the new password
		const newPasswordHash = await hashPassword(newPassword);

		// Update the user's password
		await db
			.update(users)
			.set({ passwordHash: newPasswordHash })
			.where(eq(users.id, userId));

		console.log(`[PASSWORD] Password changed for user: ${existingUser.email} by ${locals.user.email}`);

		return json({ success: true, message: 'Password changed successfully' });
	} catch (error) {
		console.error('Error changing password:', error);
		return json({ error: 'Failed to change password' }, { status: 500 });
	}
};
