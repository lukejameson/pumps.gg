import { json, type RequestHandler } from '@sveltejs/kit';
import { db, stationGroups, stations, prices, fuelTypes } from '$lib/server/db';
import { eq, and, desc } from 'drizzle-orm';
import { v4 as uuid } from 'uuid';

// GET /api/station-groups/[id]/prices - Get latest prices for all stations in group
export const GET: RequestHandler = async ({ params }) => {
	const groupId = params.id;
	if (!groupId) {
		return json({ error: 'Group ID is required' }, { status: 400 });
	}

	try {
		// Get all stations in the group
		const groupStations = await db
			.select({ id: stations.id })
			.from(stations)
			.where(eq(stations.groupId, groupId));

		if (groupStations.length === 0) {
			return json({ prices: [] });
		}

		const stationIds = groupStations.map(s => s.id);

		// Get latest prices for each fuel type across all stations in the group
		const latestPrices = await db
			.select({
				id: prices.id,
				stationId: prices.stationId,
				fuelTypeId: prices.fuelTypeId,
				pricePence: prices.pricePence,
				isOfficial: prices.isOfficial,
				submittedAt: prices.submittedAt,
				fuelTypeName: fuelTypes.name
			})
			.from(prices)
			.innerJoin(fuelTypes, eq(prices.fuelTypeId, fuelTypes.id))
			.where(and(
				eq(prices.stationId, stationIds[0]),
				eq(fuelTypes.isActive, true)
			))
			.orderBy(desc(prices.submittedAt));

		return json({ prices: latestPrices });
	} catch (error) {
		console.error('Error fetching group prices:', error);
		return json({ error: 'Failed to fetch group prices' }, { status: 500 });
	}
};

// POST /api/station-groups/[id]/prices - Submit price for entire group
export const POST: RequestHandler = async ({ locals, request, params }) => {
	if (!locals.user) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}

	const groupId = params.id;
	if (!groupId) {
		return json({ error: 'Group ID is required' }, { status: 400 });
	}

	const body = await request.json();
	const { fuelTypeId, pricePence, observedAt } = body;

	if (!fuelTypeId || !pricePence) {
		return json({ error: 'Fuel type and price are required' }, { status: 400 });
	}

	try {
		// Get all stations in the group
		const groupStations = await db
			.select({ id: stations.id })
			.from(stations)
			.where(eq(stations.groupId, groupId));

		if (groupStations.length === 0) {
			return json({ error: 'No stations in this group' }, { status: 400 });
		}

		// Submit price for each station in the group
		const submittedAt = new Date();
		const priceObservedAt = observedAt ? new Date(observedAt) : submittedAt;

		const priceEntries = await Promise.all(
			groupStations.map(async (station) => {
				const [price] = await db
					.insert(prices)
					.values({
						id: uuid(),
						stationId: station.id,
						fuelTypeId,
						userId: locals.user!.id,
						pricePence: pricePence.toString(),
						isOfficial: locals.user!.role === 'admin' || locals.user!.role === 'provider',
						observedAt: priceObservedAt,
						submittedAt,
						submittedByRole: locals.user!.role
					})
					.returning();
				return price;
			})
		);

		return json({ prices: priceEntries }, { status: 201 });
	} catch (error) {
		console.error('Error submitting group prices:', error);
		return json({ error: 'Failed to submit group prices' }, { status: 500 });
	}
};
