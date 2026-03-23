export type JobStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';
export type ExtractionStatus = 'pending' | 'processing' | 'extracted' | 'matched' | 'imported' | 'failed';
export type MappingMatchType = 'exact' | 'contains' | 'fuzzy';

export interface OcrJob {
  id: string;
  name: string;
  status: JobStatus;
  totalImages: number;
  processedImages: number;
  successfulExtractions: number;
  failedExtractions: number;
  createdAt: Date;
  startedAt: Date | null;
  completedAt: Date | null;
  errorMessage: string | null;
  createdBy: string | null;
  imagePaths: string[];
}

export interface OcrExtraction {
  id: string;
  jobId: string;
  filename: string;
  storagePath: string;
  status: ExtractionStatus;
  extractedText: string | null;
  extractedDate: Date | null;
  confidenceScore: number | null;
  errorMessage: string | null;
  processingTimeMs: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface OcrExtractionPrice {
  id: string;
  extractionId: string;
  matchedStationId: string | null;
  rawStationName: string;
  stationMatchConfidence: number | null;
  fuelTypeId: string | null;
  rawFuelType: string;
  pricePence: number;
  priceConfidence: number | null;
  isImported: boolean;
  priceId: string | null;
}

export interface OcrStationMapping {
  id: string;
  rawNamePattern: string;
  stationId: string | null;
  groupId: string | null;
  matchType: MappingMatchType;
  priority: number;
  createdAt: Date;
}

export interface ParsedRow {
  stationName: string;
  fuelType: string;
  pricePence: number;
  rawText: string;
}

export interface ParsedImage {
  date: Date | null;
  rows: ParsedRow[];
  rawText: string;
  confidence: number;
}

export interface MatchResult {
  stationIds: string[];
  confidence: number;
}
