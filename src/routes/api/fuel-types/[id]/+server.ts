import { json, type RequestHandler } from '@sveltejs/kit';
import { db, fuelTypes } from '$lib/server/db';
import { eq } from 'drizzle-orm';

export const PATCH: RequestHandler = async ({ locals, params, request }) => {
	if (!locals.user || locals.user.role !== 'admin') {
		return json({ error: 'Unauthorized' }, { status: 403 });
	}

	const { name, abbreviation } = await request.json();

	if (!name?.trim() && !abbreviation?.trim()) {
		return json({ error: 'Nothing to update' }, { status: 400 });
	}

	const updates: Record<string, string> = {};
	if (name?.trim()) updates.name = name.trim();
	if (abbreviation?.trim()) updates.abbreviation = abbreviation.trim();

	try {
		const [updated] = await db
			.update(fuelTypes)
			.set(updates)
			.where(eq(fuelTypes.id, params.id!))
			.returning();

		if (!updated) return json({ error: 'Fuel type not found' }, { status: 404 });

		return json({ fuelType: updated });
	} catch (error) {
		console.error('Error updating fuel type:', error);
		return json({ error: 'Failed to update fuel type' }, { status: 500 });
	}
};
