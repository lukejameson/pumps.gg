import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch }) => {
	try {
		const [stationsRes, fuelTypesRes, groupsRes, trendsRes, stationTypesRes] = await Promise.all([
			fetch('/api/stations'),
			fetch('/api/fuel-types'),
			fetch('/api/station-groups'),
			fetch('/api/prices/trends'),
			fetch('/api/station-types')
		]);
		const stationsData = await stationsRes.json();
		const fuelTypesData = await fuelTypesRes.json();
		const groupsData = await groupsRes.json();
		const trendsData = trendsRes.ok ? await trendsRes.json() : { trends: [] };
		const stationTypesData = stationTypesRes.ok ? await stationTypesRes.json() : { stationTypes: [] };

		// Build a lookup: stationId → Map<fuelTypeId, trend>
		const trendsMap: Record<string, Record<string, { percentChange: number | null; direction: string }>> = {};
		for (const entry of (trendsData.trends ?? [])) {
			trendsMap[entry.stationId] = {};
			for (const t of entry.trends) {
				trendsMap[entry.stationId][t.fuelTypeId] = {
					percentChange: t.percentChange,
					direction: t.direction
				};
			}
		}

		return {
			stations: stationsData.stations || [],
			fuelTypes: fuelTypesData.fuelTypes || [],
			groups: groupsData.groups || [],
			trendsMap,
			stationTypes: stationTypesData.stationTypes || []
		};
	} catch (error) {
		console.error('Error loading stations:', error);
		return { stations: [], fuelTypes: [], groups: [], trendsMap: {}, stationTypes: [] };
	}
};
