import { json, type RequestHandler } from '@sveltejs/kit';
import { db, prices, fuelTypes } from '$lib/server/db';
import { eq, gte, lt, and, avg } from 'drizzle-orm';

export const GET: RequestHandler = async () => {
	try {
		const now = new Date();
		const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
		const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

		const [currentWeek, previousWeek] = await Promise.all([
			db
				.select({
					stationId: prices.stationId,
					fuelTypeId: prices.fuelTypeId,
					fuelTypeName: fuelTypes.name,
					avgPrice: avg(prices.pricePence)
				})
				.from(prices)
				.innerJoin(fuelTypes, eq(prices.fuelTypeId, fuelTypes.id))
				.where(gte(prices.observedAt, sevenDaysAgo))
				.groupBy(prices.stationId, prices.fuelTypeId, fuelTypes.name),

			db
				.select({
					stationId: prices.stationId,
					fuelTypeId: prices.fuelTypeId,
					avgPrice: avg(prices.pricePence)
				})
				.from(prices)
				.where(
					and(
						gte(prices.observedAt, fourteenDaysAgo),
						lt(prices.observedAt, sevenDaysAgo)
					)
				)
				.groupBy(prices.stationId, prices.fuelTypeId)
		]);

		// Build lookup: stationId+fuelTypeId → previous avg
		const prevMap = new Map<string, number>();
		for (const row of previousWeek) {
			const key = `${row.stationId}__${row.fuelTypeId}`;
			prevMap.set(key, Number(row.avgPrice));
		}

		// Build trends grouped by stationId
		const stationTrendsMap = new Map<string, {
			fuelTypeId: string;
			fuelTypeName: string;
			currentPrice: number;
			previousPrice: number | null;
			percentChange: number | null;
			direction: 'up' | 'down' | 'same' | 'new';
		}[]>();

		for (const row of currentWeek) {
			const current = Number(row.avgPrice);
			const key = `${row.stationId}__${row.fuelTypeId}`;
			const previous = prevMap.get(key) ?? null;

			let percentChange: number | null = null;
			let direction: 'up' | 'down' | 'same' | 'new' = 'new';

			if (previous !== null) {
				percentChange = ((current - previous) / previous) * 100;
				if (Math.abs(percentChange) < 0.1) {
					direction = 'same';
				} else if (current > previous) {
					direction = 'up';
				} else {
					direction = 'down';
				}
			}

			if (!stationTrendsMap.has(row.stationId)) {
				stationTrendsMap.set(row.stationId, []);
			}
			stationTrendsMap.get(row.stationId)!.push({
				fuelTypeId: row.fuelTypeId,
				fuelTypeName: row.fuelTypeName,
				currentPrice: current,
				previousPrice: previous,
				percentChange: percentChange !== null ? Math.round(percentChange * 10) / 10 : null,
				direction
			});
		}

		const trends = Array.from(stationTrendsMap.entries()).map(([stationId, items]) => ({
			stationId,
			trends: items
		}));

		return json({ trends });
	} catch (error) {
		console.error('Error fetching price trends:', error);
		return json({ error: 'Failed to fetch trends' }, { status: 500 });
	}
};
