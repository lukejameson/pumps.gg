import { json, type RequestHandler } from '@sveltejs/kit';
import { db, stationPhotos } from '$lib/server/db';
import { eq, and } from 'drizzle-orm';
import { promises as fs } from 'fs';
import path from 'path';

const STATION_PHOTO_PATH = '/app/uploads/station-photos';

export const GET: RequestHandler = async ({ params }) => {
	try {
		const [photo] = await db
			.select()
			.from(stationPhotos)
			.where(and(
				eq(stationPhotos.id, params.photoId),
				eq(stationPhotos.stationId, params.id)
			));

		if (!photo) {
			return json({ error: 'Photo not found' }, { status: 404 });
		}

		const filePath = path.join(STATION_PHOTO_PATH, params.id, photo.filename);
		const buffer = await fs.readFile(filePath);

		return new Response(buffer, {
			headers: {
				'Content-Type': photo.mimeType,
				'Cache-Control': 'public, max-age=86400'
			}
		});
	} catch (error) {
		console.error('Error serving photo:', error);
		return json({ error: 'Failed to serve photo' }, { status: 500 });
	}
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
	if (!locals.user || locals.user.role !== 'admin') {
		return json({ error: 'Unauthorized' }, { status: 403 });
	}

	try {
		const [photo] = await db
			.select()
			.from(stationPhotos)
			.where(and(
				eq(stationPhotos.id, params.photoId),
				eq(stationPhotos.stationId, params.id)
			));

		if (!photo) {
			return json({ error: 'Photo not found' }, { status: 404 });
		}

		// Delete file
		const filePath = path.join(STATION_PHOTO_PATH, params.id, photo.filename);
		await fs.unlink(filePath).catch(() => {});

		// Delete database record
		await db
			.delete(stationPhotos)
			.where(eq(stationPhotos.id, params.photoId));

		return json({ success: true });
	} catch (error) {
		console.error('Error deleting photo:', error);
		return json({ error: 'Failed to delete photo' }, { status: 500 });
	}
};
