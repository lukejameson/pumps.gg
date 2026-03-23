import { json, type RequestHandler } from '@sveltejs/kit';
import { db, stations } from '$lib/server/db';
import { eq } from 'drizzle-orm';

export const PATCH: RequestHandler = async ({ locals, request, params }) => {
	if (!locals.user || locals.user.role !== 'admin') {
		return json({ error: 'Unauthorized' }, { status: 403 });
	}

	const stationId = params.id;
	if (!stationId) {
		return json({ error: 'Station ID is required' }, { status: 400 });
	}

	const body = await request.json();

	const updates: Record<string, unknown> = { updatedAt: new Date() };
	if (body.name !== undefined) updates.name = body.name;
	if (body.address !== undefined) updates.address = body.address;
	if (body.latitude !== undefined) updates.latitude = body.latitude.toString();
	if (body.longitude !== undefined) updates.longitude = body.longitude.toString();
	if (body.phoneNumber !== undefined) updates.phoneNumber = body.phoneNumber || null;
	if (body.openingHours !== undefined) updates.openingHours = body.openingHours || null;
	if (body.groupId !== undefined) updates.groupId = body.groupId || null;
	if (body.stationTypeId !== undefined) updates.stationTypeId = body.stationTypeId || null;

	try {
		const [updatedStation] = await db
			.update(stations)
			.set(updates)
			.where(eq(stations.id, stationId))
			.returning();

		if (!updatedStation) {
			return json({ error: 'Station not found' }, { status: 404 });
		}

		return json({ station: updatedStation });
	} catch (error) {
		console.error('Error updating station:', error);
		return json({ error: 'Failed to update station' }, { status: 500 });
	}
};
