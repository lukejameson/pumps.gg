import sharp from 'sharp';
import * as fs from 'fs/promises';
import * as path from 'path';

export async function preprocessImage(inputPath: string, outputDir: string): Promise<string> {
  const filename = path.basename(inputPath, path.extname(inputPath)) + '_processed.png';
  const outputPath = path.join(outputDir, filename);

  await sharp(inputPath)
    .resize({ width: 2400, withoutEnlargement: false })
    .grayscale()
    .sharpen()
    .normalize()
    .png()
    .toFile(outputPath);

  return outputPath;
}

export async function ensureDir(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}
