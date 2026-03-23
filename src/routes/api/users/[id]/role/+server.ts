import { json, type RequestHandler } from '@sveltejs/kit';
import { db, users } from '$lib/server/db';
import { eq } from 'drizzle-orm';

const VALID_ROLES = ['user', 'provider', 'admin'] as const;
type ValidRole = typeof VALID_ROLES[number];

export const PATCH: RequestHandler = async ({ locals, params, request }) => {
	// Only admins can change user roles
	if (!locals.user || locals.user.role !== 'admin') {
		return json({ error: 'Unauthorized - Admin access required' }, { status: 403 });
	}

	const userId = params.id;
	if (!userId) {
		return json({ error: 'User ID is required' }, { status: 400 });
	}

	// Prevent admins from changing their own role (safety measure)
	if (userId === locals.user.id) {
		return json({ error: 'Cannot change your own role' }, { status: 400 });
	}

	const body = await request.json();
	const { role } = body;

	if (!role) {
		return json({ error: 'Role is required' }, { status: 400 });
	}

	if (!VALID_ROLES.includes(role as ValidRole)) {
		return json(
			{ error: `Invalid role. Must be one of: ${VALID_ROLES.join(', ')}` },
			{ status: 400 }
		);
	}

	try {
		// Check if user exists
		const existingUser = await db.select().from(users).where(eq(users.id, userId));

		if (existingUser.length === 0) {
			return json({ error: 'User not found' }, { status: 404 });
		}

		// Update the user's role
		const [updatedUser] = await db
			.update(users)
			.set({ role: role as ValidRole })
			.where(eq(users.id, userId))
			.returning({
				id: users.id,
				email: users.email,
				role: users.role
			});

		console.log(`[ADMIN] User role updated: ${updatedUser.email} changed to ${updatedUser.role} by ${locals.user.email}`);

		return json({ user: updatedUser });
	} catch (error) {
		console.error('Error updating user role:', error);
		return json({ error: 'Failed to update user role' }, { status: 500 });
	}
};
