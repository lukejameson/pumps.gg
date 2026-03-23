import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, fetch, locals }) => {
	try {
		const [stationsRes, pricesRes, photosRes] = await Promise.all([
			fetch(`/api/stations`),
			fetch(`/api/prices?stationId=${params.id}&latest=true&limit=50`),
			fetch(`/api/stations/${params.id}/photos`)
		]);

		const stationsData = await stationsRes.json();
		const pricesData = await pricesRes.json();

		let photos = [];
		try {
			const photosData = await photosRes.json();
			photos = photosData.photos || [];
		} catch {
			// Photos endpoint might not exist yet or fail
			photos = [];
		}

		const station = stationsData.stations?.find((s: any) => s.id === params.id);

		if (!station) {
			return { station: null, prices: [], photos: [], user: locals.user };
		}

		return {
			station,
			prices: pricesData.prices || [],
			photos,
			user: locals.user
		};
	} catch (error) {
		console.error('Error loading station:', error);
		return { station: null, prices: [], photos: [], user: locals.user };
	}
};
