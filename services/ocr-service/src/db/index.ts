import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { config } from '../config';

let _db: ReturnType<typeof drizzle> | null = null;
let _sql: ReturnType<typeof postgres> | null = null;

export function getDb() {
  if (!_db) {
    _sql = postgres(config.databaseUrl);
    _db = drizzle(_sql);
  }
  return _db;
}

export function getSql() {
  if (!_sql) {
    getDb();
  }
  return _sql!;
}
