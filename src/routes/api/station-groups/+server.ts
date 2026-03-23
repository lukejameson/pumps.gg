import { json, type RequestHandler } from '@sveltejs/kit';
import { db, stationGroups, stations } from '$lib/server/db';
import { eq, asc, sql } from 'drizzle-orm';
import { v4 as uuid } from 'uuid';

// GET /api/station-groups - List all groups with their stations
export const GET: RequestHandler = async () => {
	try {
		const groups = await db
			.select({
				id: stationGroups.id,
				name: stationGroups.name,
				description: stationGroups.description,
				isActive: stationGroups.isActive,
				createdAt: stationGroups.createdAt,
				updatedAt: stationGroups.updatedAt,
				stationCount: sql<number>`count(${stations.id})::int`.as('station_count')
			})
			.from(stationGroups)
			.leftJoin(stations, eq(stations.groupId, stationGroups.id))
			.groupBy(stationGroups.id)
			.orderBy(asc(stationGroups.name));

		// Get stations for each group
		const groupsWithStations = await Promise.all(
			groups.map(async (group) => {
				const groupStations = await db
					.select({
						id: stations.id,
						name: stations.name,
						address: stations.address,
						isActive: stations.isActive
					})
					.from(stations)
					.where(eq(stations.groupId, group.id));

				return {
					...group,
					stations: groupStations
				};
			})
		);

		return json({ groups: groupsWithStations });
	} catch (error) {
		console.error('Error fetching station groups:', error);
		return json({ error: 'Failed to fetch station groups' }, { status: 500 });
	}
};

// POST /api/station-groups - Create a new group (admin only)
export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.user || locals.user.role !== 'admin') {
		return json({ error: 'Unauthorized' }, { status: 403 });
	}

	const body = await request.json();
	const { name, description } = body;

	if (!name) {
		return json({ error: 'Name is required' }, { status: 400 });
	}

	try {
		const [newGroup] = await db
			.insert(stationGroups)
			.values({
				id: uuid(),
				name,
				description,
				isActive: true
			})
			.returning();

		return json({ group: newGroup }, { status: 201 });
	} catch (error) {
		console.error('Error creating station group:', error);
		return json({ error: 'Failed to create station group' }, { status: 500 });
	}
};
