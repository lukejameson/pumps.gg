import postgres from 'postgres';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL required');

const client = postgres(connectionString);

// Prices extracted from image (pence per litre)
// Station name as it appears in image | UL95 | SU97 | SU99 | Diesel
const imageData: { name: string; ul95?: number; su97?: number; su99?: number; diesel?: number }[] = [
	{ name: 'Whiteway',            ul95: 158.9,                         diesel: 149.9 },
	{ name: 'Perelle',             ul95: 158.9,                         diesel: 149.9 },
	{ name: 'Northern Motor',      ul95: 161.9,                         diesel: 151.9 },
	{ name: 'Coop Halfway',        ul95: 158.9,                         diesel: 149.9 },
	{ name: 'Vale',                ul95: 161.9,                         diesel: 151.9 },
	{ name: 'Cobo',                ul95: 161.9,                         diesel: 151.9 },
	{ name: 'Doyle',               ul95: 158.9,                         diesel: 149.9 },
	{ name: "Jeffrey",             ul95: 161.9,                         diesel: 151.9 },
	{ name: 'Channel Islands Fuel',ul95: 155.9, su97: 165.9,            diesel: 146.9 },
	{ name: "St Martin",           ul95: 161.9,                         diesel: 151.9 },
	{ name: 'ATF',                 ul95: 158.9,                         diesel: 149.9 },
	{ name: "Coop L'Aumone",       ul95: 158.9,                         diesel: 149.9 },
	{ name: 'Coop Forest',         ul95: 158.9,                         diesel: 149.9 },
	{ name: 'Gaudion',             ul95: 162.9, su97: 172.9,            diesel: 155.9 },
];

function fuzzyMatch(imageName: string, dbName: string): number {
	const a = imageName.toLowerCase();
	const b = dbName.toLowerCase();
	if (b.includes(a) || a.includes(b)) return 1;
	const aWords = a.split(/\s+/);
	const bWords = b.split(/\s+/);
	const matches = aWords.filter(w => w.length > 2 && bWords.some(bw => bw.includes(w) || w.includes(bw)));
	return matches.length / Math.max(aWords.length, bWords.length);
}

async function main() {
	// Fetch stations and fuel types from DB
	const stations = await client`SELECT id, name FROM stations WHERE is_active = true`;
	const fuelTypes = await client`SELECT id, name, category FROM fuel_types WHERE is_active = true`;

	const ul95 = fuelTypes.find(f => f.name.toLowerCase().includes('95'));
	const su97 = fuelTypes.find(f => f.name.toLowerCase().includes('97'));
	const diesel = fuelTypes.find(f => f.category === 'diesel');

	if (!ul95 || !diesel) throw new Error('Required fuel types not found');

	console.log('\nFuel type IDs:');
	console.log('  UL95:', ul95.id, '-', ul95.name);
	console.log('  SU97:', su97?.id, '-', su97?.name);
	console.log('  Diesel:', diesel.id, '-', diesel.name);

	const observedAt = new Date(Date.now() - 5000);
	const submittedAt = new Date();
	let inserted = 0;
	let skipped = 0;

	console.log('\nMatching and importing:');

	for (const row of imageData) {
		// Find best matching station
		let best = { station: stations[0], score: 0 };
		for (const station of stations) {
			const score = fuzzyMatch(row.name, station.name);
			if (score > best.score) best = { station, score };
		}

		if (best.score < 0.2) {
			console.log(`  ✗ NO MATCH for "${row.name}" (best: ${best.station.name} @ ${best.score.toFixed(2)})`);
			skipped++;
			continue;
		}

		console.log(`  ✓ "${row.name}" → "${best.station.name}" (score: ${best.score.toFixed(2)})`);

		const entries: { fuelTypeId: string; price: number; name: string }[] = [];
		if (row.ul95 && ul95)   entries.push({ fuelTypeId: ul95.id,   price: row.ul95,   name: ul95.name });
		if (row.su97 && su97)   entries.push({ fuelTypeId: su97.id,   price: row.su97,   name: su97.name });
		if (row.diesel && diesel) entries.push({ fuelTypeId: diesel.id, price: row.diesel, name: diesel.name });

		for (const entry of entries) {
			try {
				await client`
					INSERT INTO prices (id, station_id, fuel_type_id, user_id, price_pence, is_official, automated_verified, observed_at, submitted_at)
					VALUES (
						gen_random_uuid(),
						${best.station.id},
						${entry.fuelTypeId},
						(SELECT id FROM users WHERE role = 'admin' LIMIT 1),
						${entry.price},
						true,
						true,
						${observedAt},
						${submittedAt}
					)
				`;
				console.log(`      + ${entry.name}: ${entry.price}p`);
				inserted++;
			} catch (err: any) {
				console.log(`      ✗ ${entry.name}: ${err.message}`);
				skipped++;
			}
		}
	}

	console.log(`\nDone: ${inserted} prices inserted, ${skipped} skipped.`);
	await client.end();
}

main().catch(e => { console.error(e); process.exit(1); });
