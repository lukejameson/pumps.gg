import { json, type RequestHandler } from '@sveltejs/kit';
import { db, stationTypeFuelTypes, fuelTypes, stationTypes } from '$lib/server/db';
import { eq } from 'drizzle-orm';

// GET /api/station-types/[id]/fuel-types - List assigned fuel types
export const GET: RequestHandler = async ({ params }) => {
	const id = params.id;
	if (!id) return json({ error: 'ID is required' }, { status: 400 });

	try {
		const assignments = await db
			.select({
				id: fuelTypes.id,
				name: fuelTypes.name,
				abbreviation: fuelTypes.abbreviation,
				category: fuelTypes.category
			})
			.from(stationTypeFuelTypes)
			.innerJoin(fuelTypes, eq(stationTypeFuelTypes.fuelTypeId, fuelTypes.id))
			.where(eq(stationTypeFuelTypes.stationTypeId, id));

		return json({ fuelTypes: assignments });
	} catch (error) {
		console.error('Error fetching fuel types for station type:', error);
		return json({ error: 'Failed to fetch fuel types' }, { status: 500 });
	}
};

// PUT /api/station-types/[id]/fuel-types - Replace all fuel type assignments (admin only)
export const PUT: RequestHandler = async ({ locals, request, params }) => {
	if (!locals.user || locals.user.role !== 'admin') {
		return json({ error: 'Unauthorized' }, { status: 403 });
	}

	const id = params.id;
	if (!id) return json({ error: 'ID is required' }, { status: 400 });

	const body = await request.json();
	const { fuelTypeIds } = body;
	if (!Array.isArray(fuelTypeIds)) {
		return json({ error: 'fuelTypeIds must be an array' }, { status: 400 });
	}

	try {
		// Verify station type exists
		const [existing] = await db
			.select({ id: stationTypes.id })
			.from(stationTypes)
			.where(eq(stationTypes.id, id));
		if (!existing) return json({ error: 'Station type not found' }, { status: 404 });

		// Delete all existing assignments
		await db.delete(stationTypeFuelTypes).where(eq(stationTypeFuelTypes.stationTypeId, id));

		// Insert new assignments
		if (fuelTypeIds.length > 0) {
			await db.insert(stationTypeFuelTypes).values(
				fuelTypeIds.map((fuelTypeId: string) => ({ stationTypeId: id, fuelTypeId }))
			);
		}

		// Return updated assignments
		const assignments = await db
			.select({
				id: fuelTypes.id,
				name: fuelTypes.name,
				abbreviation: fuelTypes.abbreviation,
				category: fuelTypes.category
			})
			.from(stationTypeFuelTypes)
			.innerJoin(fuelTypes, eq(stationTypeFuelTypes.fuelTypeId, fuelTypes.id))
			.where(eq(stationTypeFuelTypes.stationTypeId, id));

		return json({ fuelTypes: assignments });
	} catch (error) {
		console.error('Error updating fuel type assignments:', error);
		return json({ error: 'Failed to update fuel type assignments' }, { status: 500 });
	}
};
