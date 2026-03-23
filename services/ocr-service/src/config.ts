export const config = {
  port: Number(process.env.PORT) || 3001,
  databaseUrl: process.env.DATABASE_URL || '',
  storagePath: process.env.STORAGE_PATH || './uploads',
  autoImportThreshold: Number(process.env.AUTO_IMPORT_THRESHOLD) || 75,
  adminEmail: process.env.ADMIN_EMAIL || 'admin@pumps.gg',
};
