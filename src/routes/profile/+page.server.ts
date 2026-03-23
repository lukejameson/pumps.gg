import type { PageServerLoad, Actions } from './$types';
import { redirect, fail } from '@sveltejs/kit';

export const load: PageServerLoad = async ({ locals, fetch }) => {
	if (!locals.user) {
		redirect(302, '/auth/login');
	}

	try {
		const pricesRes = await fetch('/api/prices?limit=20');
		const pricesData = await pricesRes.json();

		return {
			user: locals.user,
			submissions: pricesData.prices || []
		};
	} catch (error) {
		console.error('Error loading profile:', error);
		return {
			user: locals.user,
			submissions: []
		};
	}
};

export const actions: Actions = {
	updateUsername: async ({ request, fetch, locals }) => {
		if (!locals.user) {
			return fail(401, { error: 'Unauthorized' });
		}

		const formData = await request.formData();
		const username = formData.get('username') as string;

		if (!username || username.trim().length === 0) {
			return fail(400, { error: 'Username is required', field: 'username' });
		}

		try {
			const response = await fetch(`/api/users/${locals.user.id}/profile`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ username: username.trim() })
			});

			const data = await response.json();

			if (!response.ok) {
				return fail(response.status, {
					error: data.error || 'Failed to update username',
					field: 'username'
				});
			}

			return {
				success: true,
				message: 'Username updated successfully',
				user: data.user
			};
		} catch (error) {
			console.error('Error updating username:', error);
			return fail(500, { error: 'Failed to update username', field: 'username' });
		}
	},

	changePassword: async ({ request, fetch, locals }) => {
		if (!locals.user) {
			return fail(401, { error: 'Unauthorized' });
		}

		const formData = await request.formData();
		const currentPassword = formData.get('currentPassword') as string;
		const newPassword = formData.get('newPassword') as string;
		const confirmPassword = formData.get('confirmPassword') as string;

		if (!currentPassword) {
			return fail(400, { error: 'Current password is required', field: 'currentPassword' });
		}

		if (!newPassword) {
			return fail(400, { error: 'New password is required', field: 'newPassword' });
		}

		if (newPassword !== confirmPassword) {
			return fail(400, { error: 'Passwords do not match', field: 'confirmPassword' });
		}

		try {
			const response = await fetch(`/api/users/${locals.user.id}/password`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ currentPassword, newPassword })
			});

			const data = await response.json();

			if (!response.ok) {
				return fail(response.status, {
					error: data.error || 'Failed to change password',
					field: response.status === 401 ? 'currentPassword' : 'newPassword'
				});
			}

			return {
				success: true,
				message: 'Password changed successfully'
			};
		} catch (error) {
			console.error('Error changing password:', error);
			return fail(500, { error: 'Failed to change password', field: 'newPassword' });
		}
	}
};
