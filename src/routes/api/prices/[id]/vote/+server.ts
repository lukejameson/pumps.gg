import { json, type RequestHandler } from '@sveltejs/kit';
import { db, votes, prices, users } from '$lib/server/db';
import { eq, and } from 'drizzle-orm';
import { checkRateLimit, getRateLimitHeaders, RATE_LIMITS } from '$lib/server/ratelimit';
import { v4 as uuid } from 'uuid';

export const POST: RequestHandler = async ({ locals, request, params }) => {
	if (!locals.user) {
		return json({ error: 'Authentication required' }, { status: 401 });
	}

	const rateLimitKey = `vote:${locals.user.id}`;
	const rateLimitResult = checkRateLimit(rateLimitKey, RATE_LIMITS.vote);

	const headers = { ...getRateLimitHeaders(rateLimitResult) };

	if (!rateLimitResult.allowed) {
		return json(
			{ error: 'Vote limit reached. Please try again later.' },
			{ status: 429, headers }
		);
	}

	const body = await request.json();
	const { voteType } = body;
	const priceId = params.id;

	if (!voteType || (voteType !== 'verify' && voteType !== 'flag')) {
		return json({ error: 'Invalid vote type' }, { status: 400, headers });
	}

	try {
		// Check if user already voted
		const existingVote = await db
			.select()
			.from(votes)
			.where(
				and(
					eq(votes.priceId, priceId),
					eq(votes.userId, locals.user.id)
				)
			);

		if (existingVote.length > 0) {
			return json({ error: 'You have already voted on this submission' }, { status: 400, headers });
		}

		// Create vote
		const [newVote] = await db
			.insert(votes)
			.values({
				id: uuid(),
				priceId,
				userId: locals.user.id,
				voteType
			})
			.returning();

		// Track vote event (client-side Umami tracking)
		console.log(`[ANALYTICS] Vote ${voteType} submitted by user ${locals.user.id} on price ${priceId}`);

		// Update price vote counts
		const price = await db.select().from(prices).where(eq(prices.id, priceId));

		if (price.length === 0) {
			return json({ error: 'Price not found' }, { status: 404, headers });
		}

		const currentPrice = price[0];
		const updateData: Record<string, any> = {};

		if (voteType === 'verify') {
			updateData.verifyVoteCount = (currentPrice.verifyVoteCount || 0) + 1;
		} else {
			updateData.flagVoteCount = (currentPrice.flagVoteCount || 0) + 1;
		}

		// Check if verified by votes (3+ verify votes)
		if (updateData.verifyVoteCount >= 3) {
			updateData.verifiedByVotes = true;
		}

		await db.update(prices).set(updateData).where(eq(prices.id, priceId));

		return json({ vote: newVote }, { status: 201, headers });
	} catch (error) {
		console.error('Error creating vote:', error);
		return json({ error: 'Failed to create vote' }, { status: 500, headers });
	}
};
