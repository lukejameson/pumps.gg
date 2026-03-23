import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { db, users } from '$lib/server/db';
import { desc } from 'drizzle-orm';

export const load: PageServerLoad = async ({ locals, fetch }) => {
	if (!locals.user || locals.user.role !== 'admin') {
		redirect(302, '/');
	}

	try {
		const [stationsRes, fuelTypesRes, groupsRes, stationTypesRes, usersList] = await Promise.all([
			fetch('/api/stations'),
			fetch('/api/fuel-types'),
			fetch('/api/station-groups'),
			fetch('/api/station-types'),
			db.select({
				id: users.id,
				email: users.email,
				role: users.role,
				totalSubmissions: users.totalSubmissions,
				reputationScore: users.reputationScore,
				createdAt: users.createdAt
			}).from(users).orderBy(desc(users.createdAt))
		]);

		const stationsData = await stationsRes.json();
		const fuelTypesData = await fuelTypesRes.json();
		const groupsData = await groupsRes.json();
		const stationTypesData = await stationTypesRes.json();

		return {
			user: locals.user,
			stations: stationsData.stations || [],
			fuelTypes: fuelTypesData.fuelTypes || [],
			groups: groupsData.groups || [],
			stationTypes: stationTypesData.stationTypes || [],
			users: usersList
		};
	} catch (error) {
		console.error('Error loading admin data:', error);
		return {
			user: locals.user,
			stations: [],
			fuelTypes: [],
			users: []
		};
	}
};
