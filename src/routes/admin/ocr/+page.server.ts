import type { PageServerLoad } from './$types';
import { env } from '$env/dynamic/private';
import { redirect } from '@sveltejs/kit';

const OCR_URL = (env.OCR_SERVICE_URL ?? 'http://localhost:3001').replace(/\/$/, '');

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user || locals.user.role !== 'admin') {
		redirect(302, '/login');
	}

	let jobs: any[] = [];
	let serviceOnline = false;

	try {
		const res = await fetch(`${OCR_URL}/health`, { signal: AbortSignal.timeout(3000) });
		if (res.ok) {
			serviceOnline = true;
			const jobsRes = await fetch(`${OCR_URL}/jobs`);
			if (jobsRes.ok) jobs = await jobsRes.json();
		}
	} catch {
		serviceOnline = false;
	}

	return { jobs, serviceOnline };
};
