import type { RequestEvent } from '@sveltejs/kit';
import { db, prices, stations, fuelTypes } from '$lib/server/db';
import { eq, gte, and, avg, min, max, count, sql } from 'drizzle-orm';

export async function load({ url }: RequestEvent) {
	const stationId = url.searchParams.get('stationId') ?? null;
	const fuelTypeId = url.searchParams.get('fuelTypeId') ?? null;
	const range = url.searchParams.get('range') ?? '30';
	const days = Math.min(Math.max(parseInt(range) || 30, 7), 365);

	const startDate = new Date();
	startDate.setDate(startDate.getDate() - days);

	try {
		const [allStations, allFuelTypes] = await Promise.all([
			db
				.select({ id: stations.id, name: stations.name })
				.from(stations)
				.where(eq(stations.isActive, true))
				.orderBy(stations.name),
			db
				.select({ id: fuelTypes.id, name: fuelTypes.name, category: fuelTypes.category, abbreviation: fuelTypes.abbreviation })
				.from(fuelTypes)
				.where(eq(fuelTypes.isActive, true))
				.orderBy(fuelTypes.name)
		]);

		// Build conditions for historical query
		const conditions = [gte(prices.observedAt, startDate)];
		if (stationId) conditions.push(eq(prices.stationId, stationId));
		if (fuelTypeId) conditions.push(eq(prices.fuelTypeId, fuelTypeId));

		// Daily aggregated history
		const history = await db
			.select({
				date: sql<string>`DATE(${prices.observedAt})`.as('date'),
				stationId: prices.stationId,
				stationName: stations.name,
				fuelTypeId: prices.fuelTypeId,
				fuelTypeName: fuelTypes.name,
				avgPrice: avg(prices.pricePence),
				minPrice: min(prices.pricePence),
				maxPrice: max(prices.pricePence),
				observationCount: count(prices.id)
			})
			.from(prices)
			.innerJoin(stations, eq(prices.stationId, stations.id))
			.innerJoin(fuelTypes, eq(prices.fuelTypeId, fuelTypes.id))
			.where(and(...conditions))
			.groupBy(
				sql`DATE(${prices.observedAt})`,
				prices.stationId,
				stations.name,
				prices.fuelTypeId,
				fuelTypes.name
			)
			.orderBy(sql`DATE(${prices.observedAt})`);

		// Average per station for selected fuel type (comparison chart)
		const stationAvgConditions = [gte(prices.observedAt, startDate)];
		if (fuelTypeId) stationAvgConditions.push(eq(prices.fuelTypeId, fuelTypeId));

		const stationAverages = await db
			.select({
				stationId: prices.stationId,
				stationName: stations.name,
				fuelTypeId: prices.fuelTypeId,
				fuelTypeName: fuelTypes.name,
				avgPrice: avg(prices.pricePence)
			})
			.from(prices)
			.innerJoin(stations, eq(prices.stationId, stations.id))
			.innerJoin(fuelTypes, eq(prices.fuelTypeId, fuelTypes.id))
			.where(and(...stationAvgConditions))
			.groupBy(prices.stationId, stations.name, prices.fuelTypeId, fuelTypes.name)
			.orderBy(stations.name);

		return {
			allStations,
			allFuelTypes,
			history: history.map((h) => ({
				date: h.date,
				stationId: h.stationId,
				stationName: h.stationName,
				fuelTypeId: h.fuelTypeId,
				fuelTypeName: h.fuelTypeName,
				avgPrice: Number(h.avgPrice),
				minPrice: Number(h.minPrice),
				maxPrice: Number(h.maxPrice),
				observationCount: h.observationCount
			})),
			stationAverages: stationAverages.map((s) => ({
				stationId: s.stationId,
				stationName: s.stationName,
				fuelTypeId: s.fuelTypeId,
				fuelTypeName: s.fuelTypeName,
				avgPrice: Number(s.avgPrice)
			})),
			filters: { stationId, fuelTypeId, days }
		};
	} catch (error) {
		console.error('Error loading stats:', error);
		return {
			allStations: [],
			allFuelTypes: [],
			history: [],
			stationAverages: [],
			filters: { stationId, fuelTypeId, days }
		};
	}
};
