import { json, type RequestHandler } from '@sveltejs/kit';
import { db, stationPhotos } from '$lib/server/db';
import { eq, desc } from 'drizzle-orm';
import { promises as fs } from 'fs';
import path from 'path';
import { v4 as uuid } from 'uuid';
import sharp from 'sharp';

const STATION_PHOTO_PATH = '/app/uploads/station-photos';

export const GET: RequestHandler = async ({ params }) => {
	try {
		const photos = await db
			.select()
			.from(stationPhotos)
			.where(eq(stationPhotos.stationId, params.id))
			.orderBy(desc(stationPhotos.isPrimary), desc(stationPhotos.createdAt));

		return json({ photos });
	} catch (error) {
		console.error('Error fetching photos:', error);
		return json({ error: 'Failed to fetch photos' }, { status: 500 });
	}
};

export const POST: RequestHandler = async ({ params, request, locals }) => {
	if (!locals.user || locals.user.role !== 'admin') {
		return json({ error: 'Unauthorized' }, { status: 403 });
	}

	try {
		const formData = await request.formData();
		const photo = formData.get('photo') as File;
		const isPrimary = formData.get('isPrimary') === 'true';

		if (!photo || photo.size === 0) {
			return json({ error: 'No photo provided' }, { status: 400 });
		}

		// Validate file type
		if (!photo.type.startsWith('image/')) {
			return json({ error: 'File must be an image' }, { status: 400 });
		}

		// Validate file size (5MB)
		if (photo.size > 5 * 1024 * 1024) {
			return json({ error: 'File too large (max 5MB)' }, { status: 400 });
		}

		const buffer = Buffer.from(await photo.arrayBuffer());

		// Process image with sharp (resize to max 800x800)
		const processed = await sharp(buffer)
			.resize(800, 800, {
				fit: 'inside',
				withoutEnlargement: true
			})
			.jpeg({ quality: 85 })
			.toBuffer();

		const fileId = uuid();
		const filename = `${fileId}.jpg`;
		const stationDir = path.join(STATION_PHOTO_PATH, params.id);

		await fs.mkdir(stationDir, { recursive: true });
		await fs.writeFile(path.join(stationDir, filename), processed);

		// If this is marked as primary, unset any existing primary photos
		if (isPrimary) {
			await db
				.update(stationPhotos)
				.set({ isPrimary: false })
				.where(eq(stationPhotos.stationId, params.id));
		}

		const [newPhoto] = await db
			.insert(stationPhotos)
			.values({
				stationId: params.id,
				filename,
				originalName: photo.name,
				mimeType: 'image/jpeg',
				size: processed.length,
				isPrimary
			})
			.returning();

		return json({ photo: newPhoto }, { status: 201 });
	} catch (error) {
		console.error('Error uploading photo:', error);
		return json({ error: 'Failed to upload photo' }, { status: 500 });
	}
};
