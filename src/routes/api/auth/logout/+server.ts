import { json, type RequestHandler } from '@sveltejs/kit';
import { deleteSession } from '$lib/server/auth';

export const POST: RequestHandler = async ({ locals, cookies }) => {
	if (locals.sessionId) {
		await deleteSession(locals.sessionId);
	}

	cookies.delete('session', { path: '/' });

	return json({ success: true });
};
