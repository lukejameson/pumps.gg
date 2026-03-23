import { json, type RequestHandler } from '@sveltejs/kit';
import { db, stationGroups, stations } from '$lib/server/db';
import { eq } from 'drizzle-orm';

// PATCH /api/station-groups/[id] - Update group name/description (admin only)
export const PATCH: RequestHandler = async ({ locals, request, params }) => {
	if (!locals.user || locals.user.role !== 'admin') {
		return json({ error: 'Unauthorized' }, { status: 403 });
	}

	const groupId = params.id;
	if (!groupId) {
		return json({ error: 'Group ID is required' }, { status: 400 });
	}

	const body = await request.json();
	const { name, description, isActive } = body;

	try {
		const updates: Record<string, unknown> = { updatedAt: new Date() };
		if (name !== undefined) updates.name = name;
		if (description !== undefined) updates.description = description;
		if (isActive !== undefined) updates.isActive = isActive;

		const [updatedGroup] = await db
			.update(stationGroups)
			.set(updates)
			.where(eq(stationGroups.id, groupId))
			.returning();

		if (!updatedGroup) {
			return json({ error: 'Group not found' }, { status: 404 });
		}

		return json({ group: updatedGroup });
	} catch (error) {
		console.error('Error updating station group:', error);
		return json({ error: 'Failed to update station group' }, { status: 500 });
	}
};

// DELETE /api/station-groups/[id] - Delete group (admin only)
export const DELETE: RequestHandler = async ({ locals, params }) => {
	if (!locals.user || locals.user.role !== 'admin') {
		return json({ error: 'Unauthorized' }, { status: 403 });
	}

	const groupId = params.id;
	if (!groupId) {
		return json({ error: 'Group ID is required' }, { status: 400 });
	}

	try {
		// First, remove group assignment from all stations in this group
		await db
			.update(stations)
			.set({ groupId: null })
			.where(eq(stations.groupId, groupId));

		// Then delete the group
		const [deletedGroup] = await db
			.delete(stationGroups)
			.where(eq(stationGroups.id, groupId))
			.returning();

		if (!deletedGroup) {
			return json({ error: 'Group not found' }, { status: 404 });
		}

		return json({ success: true });
	} catch (error) {
		console.error('Error deleting station group:', error);
		return json({ error: 'Failed to delete station group' }, { status: 500 });
	}
};
