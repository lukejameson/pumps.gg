import { json, type RequestHandler } from '@sveltejs/kit';
import { db, stations } from '$lib/server/db';
import { eq } from 'drizzle-orm';

// PATCH /api/stations/[id]/type - Update station type (admin only)
export const PATCH: RequestHandler = async ({ locals, request, params }) => {
	if (!locals.user || locals.user.role !== 'admin') {
		return json({ error: 'Unauthorized' }, { status: 403 });
	}

	const stationId = params.id;
	if (!stationId) {
		return json({ error: 'Station ID is required' }, { status: 400 });
	}

	const body = await request.json();
	const { stationTypeId } = body;

	if (!stationTypeId) {
		return json({ error: 'stationTypeId is required' }, { status: 400 });
	}

	try {
		const [updatedStation] = await db
			.update(stations)
			.set({ stationTypeId, updatedAt: new Date() })
			.where(eq(stations.id, stationId))
			.returning();

		if (!updatedStation) {
			return json({ error: 'Station not found' }, { status: 404 });
		}

		return json({ station: updatedStation });
	} catch (error) {
		console.error('Error updating station type:', error);
		return json({ error: 'Failed to update station type' }, { status: 500 });
	}
};
