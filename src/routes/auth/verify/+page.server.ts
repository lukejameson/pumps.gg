import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) {
		throw redirect(302, '/auth/login');
	}

	if (locals.user.emailVerified) {
		throw redirect(302, '/');
	}

	return {
		email: locals.user.email
	};
};
