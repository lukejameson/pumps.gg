import { json, type RequestHandler } from '@sveltejs/kit';
import { db, stationTypes, stationTypeFuelTypes, fuelTypes, stations } from '$lib/server/db';
import { eq, asc, sql } from 'drizzle-orm';
import { v4 as uuid } from 'uuid';

// GET /api/station-types - List all station types with assigned fuel types
export const GET: RequestHandler = async () => {
	try {
		const types = await db
			.select({
				id: stationTypes.id,
				name: stationTypes.name,
				slug: stationTypes.slug,
				isActive: stationTypes.isActive,
				displayOrder: stationTypes.displayOrder,
				createdAt: stationTypes.createdAt,
				stationCount: sql<number>`count(distinct ${stations.id})::int`.as('station_count')
			})
			.from(stationTypes)
			.leftJoin(stations, eq(stations.stationTypeId, stationTypes.id))
			.groupBy(stationTypes.id)
			.orderBy(asc(stationTypes.displayOrder), asc(stationTypes.name));

		const typesWithFuels = await Promise.all(
			types.map(async (t) => {
				const assignments = await db
					.select({
						id: fuelTypes.id,
						name: fuelTypes.name,
						abbreviation: fuelTypes.abbreviation,
						category: fuelTypes.category
					})
					.from(stationTypeFuelTypes)
					.innerJoin(fuelTypes, eq(stationTypeFuelTypes.fuelTypeId, fuelTypes.id))
					.where(eq(stationTypeFuelTypes.stationTypeId, t.id));
				return { ...t, fuelTypes: assignments };
			})
		);

		return json({ stationTypes: typesWithFuels });
	} catch (error) {
		console.error('Error fetching station types:', error);
		return json({ error: 'Failed to fetch station types' }, { status: 500 });
	}
};

// POST /api/station-types - Create a new station type (admin only)
export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.user || locals.user.role !== 'admin') {
		return json({ error: 'Unauthorized' }, { status: 403 });
	}

	const body = await request.json();
	const { name, slug, displayOrder } = body;

	if (!name || !slug) {
		return json({ error: 'Name and slug are required' }, { status: 400 });
	}

	try {
		const [newType] = await db
			.insert(stationTypes)
			.values({
				id: uuid(),
				name,
				slug: slug.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
				displayOrder: displayOrder ?? 0,
				isActive: true
			})
			.returning();

		return json({ stationType: newType }, { status: 201 });
	} catch (error: any) {
		if (error?.code === '23505') {
			return json({ error: 'A station type with that name or slug already exists' }, { status: 409 });
		}
		console.error('Error creating station type:', error);
		return json({ error: 'Failed to create station type' }, { status: 500 });
	}
};
