import { parse, isValid } from 'date-fns';
import type { ParsedImage, ParsedRow } from '../types/index';

const DATE_PATTERN = /(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+(\d{1,2})\s+(\w+)\s+(\d{4})/i;
const PRICE_PATTERN = /\d{2,3}\.\d/g;

const FUEL_TYPE_COLUMNS = [
  'Unleaded 95',
  'Diesel',
  'Super 97',
  'Super 99',
  'Marine Petrol',
  'DF Diesel',
];

const STATION_LINE_EXCLUDES = [
  'average', 'brent', 'heating', 'bulk', 'duty', 'ppl', 'note',
  'discount', 'price shown', 'price is', 'updated', 'retailers',
  'forecourt', 'forest road', 'guernsey road', 'marine petrol is',
  'atf fuels', 'ate fuels', 'planned delivery', 'per barrel',
];

export function parseDate(text: string): Date | null {
  const match = text.match(DATE_PATTERN);
  if (!match) return null;
  const dateStr = `${match[2]} ${match[3]} ${match[4]}`;
  const parsed = parse(dateStr, 'd MMMM yyyy', new Date());
  if (isValid(parsed)) return parsed;
  const parsed2 = parse(dateStr, 'd MMM yyyy', new Date());
  return isValid(parsed2) ? parsed2 : null;
}

function extractPricesFromLine(line: string): number[] {
  const prices: number[] = [];
  const matches = line.matchAll(PRICE_PATTERN);
  for (const m of matches) {
    const val = parseFloat(m[0]);
    // Real pump prices in UK/CI are always > 100p/litre; duty values are lower
    if (val >= 100 && val <= 999) {
      prices.push(val);
    }
  }
  return prices;
}

function extractStationName(line: string): string {
  return line.replace(PRICE_PATTERN, '').replace(/\s{2,}/g, ' ').trim();
}

function isExcludedLine(line: string): boolean {
  const lower = line.toLowerCase();
  if (lower.startsWith('note') || line.startsWith('*')) return true;
  return STATION_LINE_EXCLUDES.some((ex) => lower.includes(ex));
}

function looksLikeStationName(line: string): boolean {
  if (!line || line.length < 4 || line.length > 60) return false;
  if (/^\d/.test(line)) return false;
  if (isExcludedLine(line)) return false;
  if (!line.includes(' ')) return false; // station names are always multi-word
  if (extractPricesFromLine(line).length > 0) return false; // has prices inline
  return true;
}

export function parseImageText(text: string): ParsedImage {
  const date = parseDate(text);
  const rows: ParsedRow[] = [];

  const lines = text.split('\n').map((l) => l.trim()).filter((l) => l.length > 0);

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const linePrices = extractPricesFromLine(line);

    if (linePrices.length > 0 && !isExcludedLine(line)) {
      // ── Inline format: prices on the same line as the station name ──
      const nameText = extractStationName(line);
      if (nameText.length >= 4 && nameText.includes(' ')) {
        // Also look ahead for additional prices on the next lines
        let allPrices = [...linePrices];
        let j = i + 1;
        while (j < lines.length && allPrices.length < FUEL_TYPE_COLUMNS.length) {
          const nextPrices = extractPricesFromLine(lines[j]);
          const nextName = extractStationName(lines[j]);
          // Only absorb if the next line is a "pure price" line (no meaningful name text)
          if (nextPrices.length > 0 && (!nextName.includes(' ') || nextName.length < 4)) {
            allPrices = [...allPrices, ...nextPrices];
            j++;
          } else {
            break;
          }
        }

        for (let k = 0; k < allPrices.length && k < FUEL_TYPE_COLUMNS.length; k++) {
          rows.push({
            stationName: nameText,
            fuelType: FUEL_TYPE_COLUMNS[k] ?? `Column ${k + 1}`,
            pricePence: allPrices[k],
            rawText: lines.slice(i, j).join(' '),
          });
        }
        i = j;
        continue;
      }
    }

    if (looksLikeStationName(line)) {
      // ── Sparse format: station name on its own line, prices follow ──
      const stationName = line;
      const stationPrices: number[] = [];
      let j = i + 1;
      let nonPriceLines = 0;

      while (j < lines.length && stationPrices.length < FUEL_TYPE_COLUMNS.length && nonPriceLines < 3) {
        const nextLine = lines[j];
        const nextPrices = extractPricesFromLine(nextLine);

        // Stop if we hit what looks like the next station name
        if (looksLikeStationName(nextLine)) break;

        if (nextPrices.length > 0 && !isExcludedLine(nextLine)) {
          stationPrices.push(...nextPrices);
          nonPriceLines = 0;
        } else {
          nonPriceLines++;
        }
        j++;
      }

      if (stationPrices.length > 0) {
        for (let k = 0; k < stationPrices.length && k < FUEL_TYPE_COLUMNS.length; k++) {
          rows.push({
            stationName: stationName.trim(),
            fuelType: FUEL_TYPE_COLUMNS[k] ?? `Column ${k + 1}`,
            pricePence: stationPrices[k],
            rawText: lines.slice(i, j).join(' '),
          });
        }
        i = j;
        continue;
      }
    }

    i++;
  }

  const uniqueStations = new Set(rows.map((r) => r.stationName)).size;
  let confidence: number;
  if (uniqueStations === 0) {
    confidence = 0;
  } else {
    let score = 100;
    if (!date) score -= 15;
    if (uniqueStations < 3) score -= 10;
    const avgNameLength = rows.reduce((sum, r) => sum + r.stationName.length, 0) / rows.length;
    if (avgNameLength < 5) score -= 10;
    confidence = Math.max(score, 0);
  }

  return { date, rows, rawText: text, confidence };
}
