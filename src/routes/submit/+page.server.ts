import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';

export const load: PageServerLoad = async ({ locals, fetch }) => {
	if (!locals.user) {
		redirect(302, '/auth/login');
	}

	try {
		const [stationsRes, fuelTypesRes] = await Promise.all([
			fetch('/api/stations'),
			fetch('/api/fuel-types')
		]);

		const stationsData = await stationsRes.json();
		const fuelTypesData = await fuelTypesRes.json();

		return {
			user: locals.user,
			stations: stationsData.stations || [],
			fuelTypes: fuelTypesData.fuelTypes || []
		};
	} catch (error) {
		console.error('Error loading submit page:', error);
		return {
			user: locals.user,
			stations: [],
			fuelTypes: []
		};
	}
};
