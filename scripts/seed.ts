import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { eq } from 'drizzle-orm';
import { fuelTypes, users, stationGroups, stations, prices } from '../src/lib/server/db/schema.js';
import bcrypt from 'bcrypt';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Placeholder coordinates for Guernsey centre — update per-station as needed
const DEFAULT_LAT = '49.45740';
const DEFAULT_LNG = '-2.53540';

interface StationRow {
	group: string;
	name: string;
	address: string;
	phone: string;
}

function parseCSV(): StationRow[] {
	const csvPath = path.join(__dirname, '..', 'stations.csv');
	const content = fs.readFileSync(csvPath, 'utf-8');
	const lines = content.trim().split('\n');

	// Skip header
	const data: StationRow[] = [];
	for (let i = 1; i < lines.length; i++) {
		const line = lines[i].trim();
		if (!line) continue;

		// Parse CSV handling quoted fields
		const parts: string[] = [];
		let current = '';
		let inQuotes = false;
		for (const char of line) {
			if (char === '"') {
				inQuotes = !inQuotes;
			} else if (char === ',' && !inQuotes) {
				parts.push(current.trim());
				current = '';
			} else {
				current += char;
			}
		}
		parts.push(current.trim());

		if (parts.length >= 4) {
			data.push({
				group: parts[0],
				name: parts[1],
				address: parts[2],
				phone: parts[3]
			});
		}
	}
	return data;
}

async function seedDatabase() {
	console.log('Initializing seed process...');
	const connectionString = process.env.DATABASE_URL;
	console.log('DATABASE_URL:', connectionString ? 'Set (hidden)' : 'NOT SET');
	if (!connectionString) {
		throw new Error('DATABASE_URL environment variable is required');
	}

	console.log('Connecting to database...');
	let client;
	let db;
	try {
		client = postgres(connectionString);
		db = drizzle(client);
		console.log('Database connection established');
	} catch (connError) {
		console.error('Failed to connect to database:', connError);
		throw connError;
	}

	console.log('Starting database seed...');

	try {
		// Seed fuel types
		const fuelTypesList = [
			{ name: 'Unleaded 95', category: 'petrol' as const, abbreviation: 'UL95' },
			{ name: 'Super 97', category: 'petrol' as const, abbreviation: 'SU97' },
			{ name: 'Super 99', category: 'petrol' as const, abbreviation: 'SU99' },
			{ name: 'Diesel', category: 'diesel' as const, abbreviation: 'DIES' }
		];

		for (const fuelType of fuelTypesList) {
			const existing = await db.select().from(fuelTypes).where(eq(fuelTypes.name, fuelType.name));
			if (existing.length === 0) {
				await db.insert(fuelTypes).values(fuelType);
				console.log(`✓ Created fuel type: ${fuelType.name}`);
			}
		}

		// Seed official user
		const officialEmail = 'official@pumps.gg';
		const existingUser = await db.select().from(users).where(eq(users.email, officialEmail));
		if (existingUser.length === 0) {
			const passwordHash = await bcrypt.hash('guernsey-fuel-official-2024', 10);
			await db.insert(users).values({
				email: officialEmail,
				username: 'Guernsey Fuel & Oil Watch',
				passwordHash,
				role: 'admin',
				reputationScore: 100,
				emailVerified: new Date()
			});
			console.log(`✓ Created official user: ${officialEmail}`);
		}

		// Clear existing prices, stations and groups
		console.log('\nClearing existing prices, stations and groups...');
		try {
			await db.delete(prices);
			console.log('✓ Deleted all prices');
		} catch (e) {
			console.error('Failed to delete prices:', e);
			throw e;
		}
		try {
			await db.delete(stations);
			console.log('✓ Deleted all stations');
		} catch (e) {
			console.error('Failed to delete stations:', e);
			throw e;
		}
		try {
			await db.delete(stationGroups);
			console.log('✓ Deleted all station groups');
		} catch (e) {
			console.error('Failed to delete station groups:', e);
			throw e;
		}

		// Parse station data from CSV
		const stationData = parseCSV();
		console.log(`\nLoaded ${stationData.length} stations from CSV`);

		// Seed station groups
		const groupNames = [...new Set(stationData.filter((s) => s.group !== 'N/A').map((s) => s.group))];
		const groupMap = new Map<string, string>();

		for (const name of groupNames) {
			const [group] = await db.insert(stationGroups).values({ name }).returning({ id: stationGroups.id });
			groupMap.set(name, group.id);
			console.log(`✓ Created station group: ${name}`);
		}

		// Seed stations
		for (const row of stationData) {
			const groupId = row.group !== 'N/A' ? (groupMap.get(row.group) ?? null) : null;
			await db.insert(stations).values({
				name: row.name,
				address: row.address,
				latitude: DEFAULT_LAT,
				longitude: DEFAULT_LNG,
				groupId,
				phoneNumber: row.phone || null
			});
			console.log(`✓ Created station: ${row.name} (${row.group}) - ${row.phone || 'no phone'}`);
		}

		// Seed dummy fuel prices
		console.log('\nSeeding dummy fuel prices...');

		// Get the official user ID
		const officialUser = await db.select().from(users).where(eq(users.email, officialEmail));
		const officialUserId = officialUser[0]?.id;

		// Get all fuel types with IDs
		const dbFuelTypes = await db.select().from(fuelTypes);

		// Get all stations with IDs and their groups
		const allStations = await db.select().from(stations);

		// Identify stations with 97/99 — only 2-3 CIF stations sell premium grades
		const premiumStations = allStations
			.filter(s => s.groupId && (groupMap.get('CIF') === s.groupId))
			.slice(0, 3);
		const premiumStationIds = new Set(premiumStations.map(s => s.id));

		// Pick 2-3 different stations for Bio (can overlap with premium)
		const bioStations = allStations
			.filter(s => s.groupId && (groupMap.get('Coop') === s.groupId))
			.slice(0, 3);
		const bioStationIds = new Set(bioStations.map(s => s.id));

		// Pricing tier configuration (most expensive to least expensive)
		// Tier 1: Coop (highest prices, most volatile)
		// Tier 2: CIF (Channel Island Fuel) - 3-6% more expensive than independents
		// Tier 3: ATF (3rd most expensive)
		// Tier 4: Independent stations (N/A group - cheapest)
		const pricingTiers: Record<string, number> = {
			'Coop': 1.04,    // 4% premium (highest)
			'CIF': 1.035,    // 3.5% premium (3-6% range)
			'ATF': 1.015,    // 1.5% premium (3rd)
			'Independent': 1.0  // Baseline (cheapest)
		};

		// Base prices represent independent station prices (baseline)
		const basePrices: Record<string, number> = {
			'Unleaded 95': 142.9,
			'Super 97': 148.5,
			'Diesel': 146.2,
		};

		// Reverse map group IDs to names for quick lookup
		const groupIdToName = new Map<string, string>();
		for (const [name, id] of groupMap) {
			groupIdToName.set(id, name);
		}

		// Generate 6 months of weekly price history
		const weeksToGenerate = 26; // 6 months
		const now = new Date();
		const priceHistory: { stationId: string; fuelTypeId: string; userId: string; pricePence: string; isOfficial: boolean; observedAt: Date; submittedByRole: 'admin' | 'user' | 'provider' }[] = [];

		// Historical price trend simulation:
		// - 6 months ago (week 26): 160-170p range
		// - Gradual decline to: 140-150p (weeks 3-20)
		// - Past 3 weeks (weeks 0-2): Sharp spike to 150-180p (Coop on extreme end)

		function getHistoricalBasePrice(fuelTypeName: string, weeksAgo: number): number {
			const basePrice = basePrices[fuelTypeName] ?? 145.0;
			const dieselOffset = fuelTypeName.toLowerCase().includes('diesel') ? 2 : 0;
			const superOffset = fuelTypeName.includes('97') || fuelTypeName.includes('99') ? 5 : 0;

			// Phase 1: 6 months ago - High prices (160-170p)
			// Phase 2: Weeks 3-20 - Lower prices (140-150p)
			// Phase 3: Last 3 weeks - Spike (150-180p)
			let trendMultiplier: number;
			let spikeFactor = 0;

			if (weeksAgo >= 20) {
				// 6 months ago: higher prices (160-170p range)
				const progress = (weeksAgo - 20) / 6; // 0 to 1
				trendMultiplier = 1.12 + (progress * 0.03); // 1.12 to 1.15
			} else if (weeksAgo >= 3) {
				// Middle period: gradual decline then stable low
				const progress = (20 - weeksAgo) / 17; // 0 to 1
				trendMultiplier = 1.12 - (progress * 0.08); // 1.12 down to 1.04
			} else {
				// Last 3 weeks: sharp spike
				const spikeProgress = (3 - weeksAgo) / 3; // 0 to 1 (week 3 = 0, week 0 = 1)
				// Exponential spike in final weeks
				spikeFactor = Math.pow(spikeProgress, 2) * 0.18; // Up to 18% spike at extreme
				trendMultiplier = 1.04 + spikeFactor;
			}

			return basePrice * trendMultiplier + dieselOffset + superOffset;
		}

		// Get tier multiplier for a station
		function getStationTierMultiplier(groupName: string | null): number {
			if (!groupName || groupName === 'N/A') return pricingTiers['Independent'];
			return pricingTiers[groupName] ?? pricingTiers['Independent'];
		}

		// Calculate weekly volatility based on tier
		function getTierVolatility(groupName: string | null): number {
			switch (groupName) {
				case 'Coop': return 0.8;  // Highest volatility (drives price movements)
				case 'CIF': return 0.5;   // Medium-high volatility
				case 'ATF': return 0.4;   // Medium volatility
				default: return 1.2;      // Independents have highest random variance
			}
		}

		// Pre-calculate prices for each week
		const pricesByWeek = new Map<string, Map<string, Map<string, number>>>(); // week -> stationId -> fuelTypeId -> price
		const priceTrends = new Map<string, number>(); // For trend continuity

		for (let week = weeksToGenerate; week >= 0; week--) {
			const weekKey = week.toString();
			pricesByWeek.set(weekKey, new Map());

			// Calculate prices for each station
			for (const station of allStations) {
				const groupName = station.groupId ? (groupIdToName.get(station.groupId) ?? null) : null;
				const tierMultiplier = getStationTierMultiplier(groupName);
				const volatility = getTierVolatility(groupName);

				const stationPrices = pricesByWeek.get(weekKey)!;
				stationPrices.set(station.id, new Map());

				// Calculate prices for each fuel type
				for (const fuelType of dbFuelTypes) {
					const historicalBase = getHistoricalBasePrice(fuelType.name, week);

					// Apply tier premium
					let price = historicalBase * tierMultiplier;

					// Add trend continuity
					const trendKey = `${station.id}-${fuelType.id}`;
					let currentTrend = priceTrends.get(trendKey) || 0;

					// Calculate trend-based movement
					const trendCont = currentTrend * 0.6;
					const randomFluctuation = (Math.random() * 4 - 2) * volatility;
					const weeklyChange = trendCont + randomFluctuation;

					// Update trend for next week (mean reversion)
					currentTrend = currentTrend * 0.7 + (weeklyChange / 5) * 0.3;
					currentTrend = Math.max(-3, Math.min(3, currentTrend));
					priceTrends.set(trendKey, currentTrend);

					// Add cumulative drift from previous weeks
					let drift = 0;
					for (let w = weeksToGenerate; w > week; w--) {
						drift += (priceTrends.get(`${station.id}-${fuelType.id}`) || 0) * 0.4;
					}

					// Final price with all components
					price += weeklyChange + drift;

					// Clamp to realistic bounds
					const minPrice = fuelType.category === 'heating' ? 45 : 110;
					const maxPrice = fuelType.category === 'heating' ? 95 : 190;
					price = Math.max(minPrice, Math.min(maxPrice, price));

					// Coop gets extra volatility during spike weeks (0-2)
					if (groupName === 'Coop' && week <= 2) {
						const spikeBoost = (2 - week) * 1.5; // Extra 1.5-3p for Coop during spike
						price += spikeBoost;
					}

					stationPrices.get(station.id)!.set(fuelType.id, price);
				}
			}
		}

		// Debug: Log group identification
		console.log('\n=== Station Group Assignment ===');
		const coopStations = allStations.filter(s => s.groupId && groupIdToName.get(s.groupId) === 'Coop');
		const atfStations = allStations.filter(s => s.groupId && groupIdToName.get(s.groupId) === 'ATF');
		const cifStations = allStations.filter(s => s.groupId && groupIdToName.get(s.groupId) === 'CIF');
		const independentStations = allStations.filter(s => !s.groupId || groupIdToName.get(s.groupId) === undefined);
		console.log(`Coop stations (${coopStations.length}):`, coopStations.map(s => s.name).join(', '));
		console.log(`ATF stations (${atfStations.length}):`, atfStations.map(s => s.name).join(', '));
		console.log(`CIF stations (${cifStations.length}):`, cifStations.map(s => s.name).join(', '));
		console.log(`Independent stations (${independentStations.length}):`, independentStations.slice(0, 3).map(s => s.name).join(', ') + '...');

		// Debug: Log sample prices for week 0 (most recent) - the spike
		console.log('\n=== Sample Prices for Week 0 (Most Recent - Spike Period) ===');
		const sampleWeekKey = '0';
		const dieselFuelType = dbFuelTypes.find(f => f.name === 'Diesel');
		const ul95FuelType = dbFuelTypes.find(f => f.name === 'Unleaded 95');

		if (dieselFuelType && coopStations[0]) {
			const coopDieselPrice = pricesByWeek.get(sampleWeekKey)?.get(coopStations[0].id)?.get(dieselFuelType.id);
			console.log(`Coop Diesel (week 0): ${coopDieselPrice?.toFixed(1)}p (highest tier)`);
		}
		if (dieselFuelType && cifStations[0]) {
			const cifDieselPrice = pricesByWeek.get(sampleWeekKey)?.get(cifStations[0].id)?.get(dieselFuelType.id);
			console.log(`CIF Diesel (week 0): ${cifDieselPrice?.toFixed(1)}p (2nd tier)`);
		}
		if (dieselFuelType && atfStations[0]) {
			const atfDieselPrice = pricesByWeek.get(sampleWeekKey)?.get(atfStations[0].id)?.get(dieselFuelType.id);
			console.log(`ATF Diesel (week 0): ${atfDieselPrice?.toFixed(1)}p (3rd tier)`);
		}
		if (dieselFuelType && independentStations[0]) {
			const indDieselPrice = pricesByWeek.get(sampleWeekKey)?.get(independentStations[0].id)?.get(dieselFuelType.id);
			console.log(`Independent Diesel (week 0): ${indDieselPrice?.toFixed(1)}p (cheapest)`);
		}

		// Debug: Show historical trend (week 26, 13, 0)
		console.log('\n=== Price Trend Over Time (Coop Unleaded 95) ===');
		if (ul95FuelType && coopStations[0]) {
			const week26 = pricesByWeek.get('26')?.get(coopStations[0].id)?.get(ul95FuelType.id);
			const week13 = pricesByWeek.get('13')?.get(coopStations[0].id)?.get(ul95FuelType.id);
			const week0 = pricesByWeek.get('0')?.get(coopStations[0].id)?.get(ul95FuelType.id);
			console.log(`Week 26 (6 months ago): ${week26?.toFixed(1)}p (160-170 range)`);
			console.log(`Week 13 (3 months ago): ${week13?.toFixed(1)}p (140-150 range)`);
			console.log(`Week 0 (current): ${week0?.toFixed(1)}p (150-180 spike)`);
		}

		// Generate price history using pre-calculated prices
		for (let week = weeksToGenerate; week >= 0; week--) {
			const observedAt = new Date(now.getTime() - week * 7 * 24 * 60 * 60 * 1000);
			const weekKey = week.toString();

			for (const station of allStations) {
				const isPremiumStation = premiumStationIds.has(station.id);
				const isBioStation = bioStationIds.has(station.id);

				for (const fuelType of dbFuelTypes) {
					// Skip 97 and 99 for non-premium stations
					if (!isPremiumStation && (fuelType.name.includes('97') || fuelType.name.includes('99'))) {
						continue;
					}

					// Skip Bio for non-bio stations
					if (!isBioStation && fuelType.name.toLowerCase().includes('bio')) {
						continue;
					}

					const pricePence = pricesByWeek.get(weekKey)?.get(station.id)?.get(fuelType.id);
					if (pricePence === undefined) {
						console.error(`ERROR: Missing price for ${station.name} ${fuelType.name} week ${week}`);
						continue;
					}

					priceHistory.push({
						stationId: station.id,
						fuelTypeId: fuelType.id,
						userId: officialUserId,
						pricePence: pricePence.toFixed(1),
						isOfficial: true,
						observedAt: observedAt,
						submittedByRole: 'admin'
					});
				}
			}
		}

		// Insert all prices in batches
		const batchSize = 500;
		for (let i = 0; i < priceHistory.length; i += batchSize) {
			const batch = priceHistory.slice(i, i + batchSize);
			await db.insert(prices).values(batch);
			console.log(`✓ Inserted batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(priceHistory.length / batchSize)} (${batch.length} prices)`);
		}

		console.log(`\n✓ Created ${priceHistory.length} historical prices (26 weeks for ${allStations.length} stations)`);
		console.log('\n✓ Database seeding complete');
	} finally {
		await client.end();
	}
}

seedDatabase().catch((error: unknown) => {
	console.error('Seed error:', error);
	if (error instanceof Error) {
		console.error('Error name:', error.name);
		console.error('Error message:', error.message);
		console.error('Stack trace:', error.stack);
	}
	// postgres.js specific error handling
	if (error && typeof error === 'object') {
		const pgError = error as Record<string, unknown>;
		if (pgError.severity) console.error('PG severity:', pgError.severity);
		if (pgError.code) console.error('PG code:', pgError.code);
		if (pgError.detail) console.error('PG detail:', pgError.detail);
		if (pgError.hint) console.error('PG hint:', pgError.hint);
		if (pgError.position) console.error('PG position:', pgError.position);
		if (pgError.schema) console.error('PG schema:', pgError.schema);
		if (pgError.table) console.error('PG table:', pgError.table);
		if (pgError.column) console.error('PG column:', pgError.column);
		if (pgError.constraint) console.error('PG constraint:', pgError.constraint);
		console.error('Full error object:');
		try {
			console.error(JSON.stringify(error, Object.getOwnPropertyNames(error), 2));
		} catch {
			console.error('Could not stringify error');
		}
	}
	process.exit(1);
});
