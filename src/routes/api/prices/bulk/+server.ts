import { json, type RequestHandler } from '@sveltejs/kit';
import { db, prices, users } from '$lib/server/db';
import { eq } from 'drizzle-orm';
import { v4 as uuid } from 'uuid';

interface BulkPriceUpdate {
	stationId: string;
	fuelTypeId: string;
	pricePence: number;
	observedAt: string;
}

export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) {
		return json({ error: 'Authentication required' }, { status: 401 });
	}

	// Only admin and provider roles can bulk edit prices
	if (locals.user.role !== 'admin' && locals.user.role !== 'provider') {
		return json({ error: 'Unauthorized - Provider or Admin access required' }, { status: 403 });
	}

	const body = await request.json();
	const { updates }: { updates: BulkPriceUpdate[] } = body;

	if (!Array.isArray(updates) || updates.length === 0) {
		return json({ error: 'Updates array is required and must not be empty' }, { status: 400 });
	}

	// Validate all updates before processing
	for (const update of updates) {
		if (!update.stationId || !update.fuelTypeId || !update.pricePence || !update.observedAt) {
			return json(
				{ error: 'Each update must have stationId, fuelTypeId, pricePence, and observedAt' },
				{ status: 400 }
			);
		}

		if (Number(update.pricePence) <= 0) {
			return json({ error: 'Price must be greater than 0' }, { status: 400 });
		}

		if (new Date(update.observedAt) > new Date()) {
			return json({ error: 'Observed time cannot be in the future' }, { status: 400 });
		}
	}

	try {
		// Get the user to check their current role
		const user = await db.select().from(users).where(eq(users.id, locals.user.id));
		const userRole = user[0]?.role || 'user';
		const isProvider = userRole === 'provider' || userRole === 'admin';
		const automatedVerified = isProvider;

		const createdPrices = [];
		const now = new Date();

		for (const update of updates) {
			const [newPrice] = await db
				.insert(prices)
				.values({
					id: uuid(),
					stationId: update.stationId,
					fuelTypeId: update.fuelTypeId,
					userId: locals.user.id,
					pricePence: Number(update.pricePence).toString(),
					isOfficial: isProvider,
					automatedVerified,
					submittedByRole: userRole,
					observedAt: new Date(update.observedAt),
					submittedAt: now
				})
				.returning();

			createdPrices.push(newPrice);
		}

		// Update user submission count
		await db
			.update(users)
			.set({ totalSubmissions: (user[0]?.totalSubmissions || 0) + updates.length })
			.where(eq(users.id, locals.user.id));

		console.log(
			`[ANALYTICS] Bulk price submission by user ${locals.user.id}: ${updates.length} prices updated`
		);

		return json(
			{
				prices: createdPrices,
				count: createdPrices.length
			},
			{ status: 201 }
		);
	} catch (error) {
		console.error('Error creating bulk prices:', error);
		return json({ error: 'Failed to create price submissions' }, { status: 500 });
	}
};
