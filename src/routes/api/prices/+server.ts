import { json, type RequestHandler } from '@sveltejs/kit';
import { db, prices, users, fuelTypes } from '$lib/server/db';
import { eq, desc, and, type SQL } from 'drizzle-orm';
import { checkRateLimit, getRateLimitHeaders, RATE_LIMITS } from '$lib/server/ratelimit';
import { v4 as uuid } from 'uuid';

export const GET: RequestHandler = async ({ url }) => {
	try {
		const stationId = url.searchParams.get('stationId');
		const fuelTypeId = url.searchParams.get('fuelTypeId');
		const limit = Math.min(parseInt(url.searchParams.get('limit') || '50'), 100);
		const latest = url.searchParams.get('latest') === 'true';

		const conditions: SQL[] = [];
		if (stationId) {
			conditions.push(eq(prices.stationId, stationId));
		}
		if (fuelTypeId) {
			conditions.push(eq(prices.fuelTypeId, fuelTypeId));
		}

		const results = await db
			.select({
				id: prices.id,
				stationId: prices.stationId,
				fuelTypeId: prices.fuelTypeId,
				fuelTypeName: fuelTypes.name,
				userId: prices.userId,
				pricePence: prices.pricePence,
				isOfficial: prices.isOfficial,
				automatedVerified: prices.automatedVerified,
				verifiedByVotes: prices.verifiedByVotes,
				observedAt: prices.observedAt,
				submittedAt: prices.submittedAt,
				photoOriginalUrl: prices.photoOriginalUrl,
				photoThumbnailUrl: prices.photoThumbnailUrl,
				photoVerified: prices.photoVerified,
				metadataVerified: prices.metadataVerified,
				verifyVoteCount: prices.verifyVoteCount,
				flagVoteCount: prices.flagVoteCount,
				submittedByRole: prices.submittedByRole,
				createdAt: prices.createdAt
			})
			.from(prices)
			.innerJoin(fuelTypes, eq(prices.fuelTypeId, fuelTypes.id))
			.where(conditions.length > 0 ? and(...conditions) : undefined)
			.orderBy(desc(prices.submittedAt))
			.limit(limit);

		// If latest=true and stationId is provided, return only the most recent price per fuel type
		let pricesData = results;
		if (latest && stationId) {
			const seenFuelTypes = new Map<string, typeof results[0]>();
			for (const price of results) {
				if (!seenFuelTypes.has(price.fuelTypeId)) {
					seenFuelTypes.set(price.fuelTypeId, price);
				}
			}
			pricesData = Array.from(seenFuelTypes.values());
		}

		return json({ prices: pricesData });
	} catch (error) {
		console.error('Error fetching prices:', error);
		return json({ error: 'Failed to fetch prices' }, { status: 500 });
	}
};

export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) {
		return json({ error: 'Authentication required' }, { status: 401 });
	}

	const isAdminOrProvider = locals.user.role === 'admin' || locals.user.role === 'provider';
	const headers: Record<string, string> = {};

	if (!isAdminOrProvider) {
		const rateLimitKey = `price:submit:${locals.user.id}`;
		const rateLimitResult = checkRateLimit(rateLimitKey, RATE_LIMITS.priceSubmit);
		Object.assign(headers, getRateLimitHeaders(rateLimitResult));
		if (!rateLimitResult.allowed) {
			return json(
				{ error: 'Price submission limit reached. Please try again later.' },
				{ status: 429, headers }
			);
		}
	}

	const body = await request.json();
	let { stationId, fuelTypeId, pricePence, observedAt } = body;

	if (!stationId || !fuelTypeId || !pricePence || !observedAt) {
		return json({ error: 'Missing required fields' }, { status: 400, headers });
	}

	pricePence = Number(pricePence);

	if (pricePence <= 0) {
		return json({ error: 'Price must be greater than 0' }, { status: 400, headers });
	}

	if (new Date(observedAt) > new Date()) {
		return json({ error: 'Observed time cannot be in the future' }, { status: 400, headers });
	}

	try {
		const user = await db.select().from(users).where(eq(users.id, locals.user.id));

		const isProvider = user[0]?.role === 'provider' || user[0]?.role === 'admin';
		const automatedVerified = isProvider;

		const [newPrice] = await db
			.insert(prices)
			.values({
				id: uuid(),
				stationId,
				fuelTypeId,
				userId: locals.user.id,
				pricePence,
				isOfficial: isProvider,
				automatedVerified,
				submittedByRole: user[0]?.role || 'user',
				observedAt: new Date(observedAt),
				submittedAt: new Date()
			})
			.returning();

		// Update user submission count
		await db
			.update(users)
			.set({ totalSubmissions: (user[0]?.totalSubmissions || 0) + 1 })
			.where(eq(users.id, locals.user.id));

		// Track price submission (analytics tracking typically happens client-side)
		// This is logged server-side for audit purposes
		console.log(`[ANALYTICS] Price submitted by user ${locals.user.id}: £${pricePence / 100} for fuel type ${fuelTypeId}`);

		return json({ price: newPrice }, { status: 201, headers });
	} catch (error) {
		console.error('Error creating price:', error);
		return json({ error: 'Failed to create price submission' }, { status: 500, headers });
	}
};
