import { json, type RequestHandler } from '@sveltejs/kit';
import { db, users } from '$lib/server/db';
import { eq, ne, and } from 'drizzle-orm';

const USERNAME_REGEX = /^[a-zA-Z0-9_-]+$/;
const MIN_USERNAME_LENGTH = 3;
const MAX_USERNAME_LENGTH = 30;

interface ProfileUpdateRequest {
	username?: string;
}

function validateUsername(username: string): { valid: boolean; error?: string } {
	if (!username) {
		return { valid: false, error: 'Username is required' };
	}

	if (username.length < MIN_USERNAME_LENGTH) {
		return { valid: false, error: `Username must be at least ${MIN_USERNAME_LENGTH} characters` };
	}

	if (username.length > MAX_USERNAME_LENGTH) {
		return { valid: false, error: `Username must be no more than ${MAX_USERNAME_LENGTH} characters` };
	}

	if (!USERNAME_REGEX.test(username)) {
		return { valid: false, error: 'Username can only contain letters, numbers, underscores, and hyphens' };
	}

	return { valid: true };
}

export const PATCH: RequestHandler = async ({ locals, params, request }) => {
	// Check authentication
	if (!locals.user) {
		return json({ error: 'Unauthorized - Please log in' }, { status: 401 });
	}

	const userId = params.id;
	if (!userId) {
		return json({ error: 'User ID is required' }, { status: 400 });
	}

	// Only allow users to update their own profile, or admins can update any
	if (userId !== locals.user.id && locals.user.role !== 'admin') {
		return json({ error: 'Forbidden - Can only update your own profile' }, { status: 403 });
	}

	let body: ProfileUpdateRequest;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Invalid JSON in request body' }, { status: 400 });
	}

	const { username } = body;

	if (!username) {
		return json({ error: 'Username is required' }, { status: 400 });
	}

	// Validate username format
	const validation = validateUsername(username);
	if (!validation.valid) {
		return json({ error: validation.error }, { status: 400 });
	}

	const normalizedUsername = username.toLowerCase().trim();

	try {
		// Check if user exists
		const existingUser = await db.select().from(users).where(eq(users.id, userId));

		if (existingUser.length === 0) {
			return json({ error: 'User not found' }, { status: 404 });
		}

		// Check for username uniqueness (case-insensitive, excluding current user)
		const duplicateUser = await db
			.select()
			.from(users)
			.where(
				and(
					eq(users.username, normalizedUsername),
					ne(users.id, userId)
				)
			);

		if (duplicateUser.length > 0) {
			return json({ error: 'Username is already taken' }, { status: 409 });
		}

		// Update the user's profile
		const [updatedUser] = await db
			.update(users)
			.set({ username: normalizedUsername })
			.where(eq(users.id, userId))
			.returning({
				id: users.id,
				email: users.email,
				username: users.username,
				role: users.role,
				reputationScore: users.reputationScore,
				totalSubmissions: users.totalSubmissions,
				verifiedSubmissions: users.verifiedSubmissions,
				emailVerified: users.emailVerified,
				createdAt: users.createdAt
			});

		console.log(`[PROFILE] User profile updated: ${updatedUser.email} changed username to ${updatedUser.username} by ${locals.user.email}`);

		return json({ user: updatedUser });
	} catch (error) {
		console.error('Error updating user profile:', error);
		return json({ error: 'Failed to update user profile' }, { status: 500 });
	}
};
