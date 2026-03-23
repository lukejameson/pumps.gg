import { json, type RequestHandler } from '@sveltejs/kit';
import { db, stations, prices, fuelTypes, stationGroups, stationTypes } from '$lib/server/db';
import { eq, desc, and } from 'drizzle-orm';
import { v4 as uuid } from 'uuid';

export const GET: RequestHandler = async () => {
	try {
		// Get all active stations with their group info
		const allStations = await db
			.select({
				id: stations.id,
				name: stations.name,
				address: stations.address,
				latitude: stations.latitude,
				longitude: stations.longitude,
				phoneNumber: stations.phoneNumber,
				amenities: stations.amenities,
				openingHours: stations.openingHours,
				isActive: stations.isActive,
				createdAt: stations.createdAt,
				updatedAt: stations.updatedAt,
				groupId: stations.groupId,
				groupName: stationGroups.name,
				stationTypeId: stations.stationTypeId,
				stationTypeName: stationTypes.name,
				stationTypeSlug: stationTypes.slug
			})
			.from(stations)
			.leftJoin(stationGroups, eq(stations.groupId, stationGroups.id))
			.leftJoin(stationTypes, eq(stations.stationTypeId, stationTypes.id))
			.where(eq(stations.isActive, true));

		// Get all prices per station, sorted by submitted date (newest first)
		const stationsWithPrices = await Promise.all(
			allStations.map(async (station) => {
				const allPrices = await db
					.select({
						id: prices.id,
						fuelTypeId: prices.fuelTypeId,
						pricePence: prices.pricePence,
						isOfficial: prices.isOfficial,
						submittedAt: prices.submittedAt,
						fuelTypeName: fuelTypes.name
					})
					.from(prices)
					.innerJoin(fuelTypes, eq(prices.fuelTypeId, fuelTypes.id))
					.where(
						and(
							eq(prices.stationId, station.id),
							eq(fuelTypes.isActive, true)
						)
					)
					.orderBy(desc(prices.submittedAt))
					.limit(100);

				return {
					...station,
					prices: allPrices,
					cheapestPrice: allPrices.length > 0 ? Math.min(...allPrices.map(p => Number(p.pricePence))) : null
				};
			})
		);

		// Sort stations by cheapest price
		stationsWithPrices.sort((a, b) => {
			const aPrice = a.cheapestPrice;
			const bPrice = b.cheapestPrice;
			if (aPrice === null && bPrice === null) return 0;
			if (aPrice === null) return 1;
			if (bPrice === null) return -1;
			return aPrice - bPrice;
		});

		return json({ stations: stationsWithPrices });
	} catch (error) {
		console.error('Error fetching stations:', error);
		return json({ error: 'Failed to fetch stations' }, { status: 500 });
	}
};

export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.user || locals.user.role !== 'admin') {
		return json({ error: 'Unauthorized' }, { status: 403 });
	}

	const body = await request.json();
	const { name, stationTypeId, groupId } = body;

	if (!name || !groupId) {
		return json({ error: 'Missing required fields: name, groupId' }, { status: 400 });
	}

	try {
		const [newStation] = await db
			.insert(stations)
			.values({
				id: uuid(),
				name,
				address: body.address || '',
				latitude: body.latitude?.toString() || '0',
				longitude: body.longitude?.toString() || '0',
				phoneNumber: body.phoneNumber || null,
				amenities: body.amenities || null,
				openingHours: body.openingHours || null,
				groupId: groupId || null,
				isActive: true,
				stationTypeId: stationTypeId || null
			})
			.returning();

		return json({ station: newStation }, { status: 201 });
	} catch (error) {
		console.error('Error creating station:', error);
		return json({ error: 'Failed to create station' }, { status: 500 });
	}
};
