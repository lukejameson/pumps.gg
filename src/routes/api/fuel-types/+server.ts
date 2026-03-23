import { json, type RequestHandler } from '@sveltejs/kit';
import { db, fuelTypes } from '$lib/server/db';
import { eq } from 'drizzle-orm';
import { v4 as uuid } from 'uuid';

export const GET: RequestHandler = async () => {
	try {
		const types = await db.select().from(fuelTypes).where(eq(fuelTypes.isActive, true));
		return json({ fuelTypes: types });
	} catch (error) {
		console.error('Error fetching fuel types:', error);
		return json({ error: 'Failed to fetch fuel types' }, { status: 500 });
	}
};

export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.user || locals.user.role !== 'admin') {
		return json({ error: 'Unauthorized' }, { status: 403 });
	}

	const body = await request.json();
	const { name, category, abbreviation } = body;

	if (!name || !category || !abbreviation) {
		return json({ error: 'Missing required fields' }, { status: 400 });
	}

	try {
		const [newFuelType] = await db
			.insert(fuelTypes)
			.values({
				id: uuid(),
				name,
				category,
				abbreviation,
				isActive: true
			})
			.returning();

		return json({ fuelType: newFuelType }, { status: 201 });
	} catch (error) {
		console.error('Error creating fuel type:', error);
		return json({ error: 'Failed to create fuel type' }, { status: 500 });
	}
};
