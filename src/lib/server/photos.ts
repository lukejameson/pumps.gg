import sharp from 'sharp';
import { promises as fs } from 'fs';
import path from 'path';
import { v4 as uuid } from 'uuid';
import { config } from './env';

export async function processPhoto(
	buffer: Buffer
): Promise<{ original: Buffer; thumbnail: Buffer }> {
	const pipeline = sharp(buffer);
	const metadata = await pipeline.metadata();

	// Resize to max 800x800 preserving aspect ratio
	const original = await pipeline
		.resize(800, 800, {
			fit: 'inside',
			withoutEnlargement: true
		})
		.jpeg({ quality: 85 })
		.toBuffer();

	// Thumbnail: 400x400
	const thumbnail = await sharp(buffer)
		.resize(400, 400, {
			fit: 'inside',
			withoutEnlargement: true
		})
		.jpeg({ quality: 80 })
		.toBuffer();

	return { original, thumbnail };
}

export async function savePhoto(
	originalBuffer: Buffer,
	thumbnailBuffer: Buffer
): Promise<{ original: string; thumbnail: string }> {
	const fileId = uuid();
	const originalFilename = `orig_${fileId}.jpg`;
	const thumbnailFilename = `thumb_${fileId}.jpg`;

	try {
		// Ensure directory exists
		await fs.mkdir(config.photos.storagePath, { recursive: true });

		// Save files
		await Promise.all([
			fs.writeFile(path.join(config.photos.storagePath, originalFilename), originalBuffer),
			fs.writeFile(path.join(config.photos.storagePath, thumbnailFilename), thumbnailBuffer)
		]);

		return {
			original: `/uploads/pump-photos/${originalFilename}`,
			thumbnail: `/uploads/pump-photos/${thumbnailFilename}`
		};
	} catch (error) {
		console.error('Error saving photo:', error);
		throw new Error('Failed to save photo');
	}
}

export async function validatePhotoSize(buffer: Buffer): Promise<boolean> {
	return buffer.length <= config.photos.maxSize;
}
