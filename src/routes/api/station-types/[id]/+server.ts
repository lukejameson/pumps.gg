import { json, type RequestHandler } from '@sveltejs/kit';
import { db, stationTypes, stations } from '$lib/server/db';
import { eq, count } from 'drizzle-orm';

// PATCH /api/station-types/[id] - Update a station type (admin only)
export const PATCH: RequestHandler = async ({ locals, request, params }) => {
	if (!locals.user || locals.user.role !== 'admin') {
		return json({ error: 'Unauthorized' }, { status: 403 });
	}

	const id = params.id;
	if (!id) return json({ error: 'ID is required' }, { status: 400 });

	const body = await request.json();
	const updates: Record<string, unknown> = {};
	if (body.name !== undefined) updates.name = body.name;
	if (body.slug !== undefined) updates.slug = body.slug.toLowerCase().replace(/[^a-z0-9-]/g, '-');
	if (body.isActive !== undefined) updates.isActive = body.isActive;
	if (body.displayOrder !== undefined) updates.displayOrder = body.displayOrder;

	if (Object.keys(updates).length === 0) {
		return json({ error: 'No fields to update' }, { status: 400 });
	}

	try {
		const [updated] = await db
			.update(stationTypes)
			.set(updates)
			.where(eq(stationTypes.id, id))
			.returning();

		if (!updated) return json({ error: 'Station type not found' }, { status: 404 });
		return json({ stationType: updated });
	} catch (error: any) {
		if (error?.code === '23505') {
			return json({ error: 'Name or slug already in use' }, { status: 409 });
		}
		console.error('Error updating station type:', error);
		return json({ error: 'Failed to update station type' }, { status: 500 });
	}
};

// DELETE /api/station-types/[id] - Delete a station type (admin only)
export const DELETE: RequestHandler = async ({ locals, params }) => {
	if (!locals.user || locals.user.role !== 'admin') {
		return json({ error: 'Unauthorized' }, { status: 403 });
	}

	const id = params.id;
	if (!id) return json({ error: 'ID is required' }, { status: 400 });

	try {
		const [{ value: stationCount }] = await db
			.select({ value: count() })
			.from(stations)
			.where(eq(stations.stationTypeId, id));

		if (stationCount > 0) {
			return json(
				{ error: `Cannot delete: ${stationCount} station(s) still use this type` },
				{ status: 409 }
			);
		}

		const [deleted] = await db.delete(stationTypes).where(eq(stationTypes.id, id)).returning();
		if (!deleted) return json({ error: 'Station type not found' }, { status: 404 });
		return json({ success: true });
	} catch (error) {
		console.error('Error deleting station type:', error);
		return json({ error: 'Failed to delete station type' }, { status: 500 });
	}
};
