import Tesseract from 'tesseract.js';

export interface OcrResult {
  text: string;
  confidence: number;
}

let worker: Tesseract.Worker | null = null;

async function getWorker(): Promise<Tesseract.Worker> {
  if (!worker) {
    worker = await Tesseract.createWorker('eng');
    // PSM 11: sparse text — aggressively finds all text regardless of layout/background
    await worker.setParameters({ tessedit_pageseg_mode: Tesseract.PSM.SPARSE_TEXT });
  }
  return worker;
}

export async function recognizeImage(imagePath: string): Promise<OcrResult> {
  const w = await getWorker();
  const result = await w.recognize(imagePath);
  return {
    text: result.data.text,
    confidence: result.data.confidence,
  };
}

export async function terminateWorker(): Promise<void> {
  if (worker) {
    await worker.terminate();
    worker = null;
  }
}
