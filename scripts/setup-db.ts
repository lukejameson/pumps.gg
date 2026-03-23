import postgres from 'postgres';

async function setupDatabase() {
	const connectionString = process.env.DATABASE_URL;
	if (!connectionString) {
		throw new Error('DATABASE_URL environment variable is required');
	}

	const client = postgres(connectionString);

	try {
		console.log('Setting up database extensions...');
		await client`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`;
		console.log('✓ Database extensions created');
	} catch (error) {
		console.error('Database setup error:', error);
		throw error;
	} finally {
		await client.end();
	}
}

setupDatabase().catch((error) => {
	console.error('Failed to setup database:', error);
	process.exit(1);
});
