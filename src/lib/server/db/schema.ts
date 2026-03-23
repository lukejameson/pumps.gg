import {
	pgTable,
	uuid,
	varchar,
	text,
	timestamp,
	integer,
	decimal,
	pgEnum,
	index,
	uniqueIndex,
	boolean,
	jsonb,
	date,
	primaryKey
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// Enums
export const userRoleEnum = pgEnum('user_role', ['user', 'admin', 'provider']);
export const fuelCategoryEnum = pgEnum('fuel_category', ['petrol', 'diesel', 'bio', 'heating', 'marine']);
export const voteTypeEnum = pgEnum('vote_type', ['verify', 'flag']);
export const badgeTypeEnum = pgEnum('badge_type', [
	'first_submission',
	'accuracy_king',
	'live_reporter',
	'data_legend',
	'verified_user',
	'top_contributor'
]);
export const ocrJobStatusEnum = pgEnum('ocr_job_status', ['pending', 'processing', 'completed', 'failed', 'cancelled']);
export const ocrExtractionStatusEnum = pgEnum('ocr_extraction_status', ['pending', 'processing', 'extracted', 'matched', 'imported', 'failed']);
export const ocrMappingMatchTypeEnum = pgEnum('ocr_mapping_match_type', ['exact', 'contains', 'fuzzy']);

// Users table
export const users = pgTable(
	'users',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		email: varchar('email', { length: 255 }).notNull().unique(),
		username: varchar('username', { length: 30 }).unique(),
		passwordHash: varchar('password_hash', { length: 255 }).notNull(),
		role: userRoleEnum('role').notNull().default('user'),
		reputationScore: integer('reputation_score').notNull().default(0),
		totalSubmissions: integer('total_submissions').notNull().default(0),
		verifiedSubmissions: integer('verified_submissions').notNull().default(0),
		emailVerified: timestamp('email_verified'),
		verificationCode: varchar('verification_code', { length: 6 }),
		verificationCodeExpiresAt: timestamp('verification_code_expires_at'),
		bannedAt: timestamp('banned_at'),
		createdAt: timestamp('created_at').notNull().defaultNow(),
		lastLogin: timestamp('last_login')
	},
	(table) => ({
		emailIdx: index('users_email_idx').on(table.email),
		usernameIdx: index('users_username_idx').on(table.username),
		createdAtIdx: index('users_created_at_idx').on(table.createdAt)
	})
);

// Sessions table
export const sessions = pgTable(
	'sessions',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		expiresAt: timestamp('expires_at').notNull(),
		createdAt: timestamp('created_at').notNull().defaultNow()
	},
	(table) => ({
		userIdIdx: index('sessions_user_id_idx').on(table.userId),
		expiresAtIdx: index('sessions_expires_at_idx').on(table.expiresAt)
	})
);

// Fuel types table
export const fuelTypes = pgTable(
	'fuel_types',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		name: varchar('name', { length: 100 }).notNull().unique(),
		category: fuelCategoryEnum('category').notNull(),
		abbreviation: varchar('abbreviation', { length: 10 }).notNull(),
		isActive: boolean('is_active').notNull().default(true),
		createdAt: timestamp('created_at').notNull().defaultNow()
	},
	(table) => ({
		nameIdx: index('fuel_types_name_idx').on(table.name),
		isActiveIdx: index('fuel_types_is_active_idx').on(table.isActive)
	})
);

// Station Groups table
export const stationGroups = pgTable(
	'station_groups',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		name: varchar('name', { length: 200 }).notNull(),
		description: text('description'),
		isActive: boolean('is_active').notNull().default(true),
		createdAt: timestamp('created_at').notNull().defaultNow(),
		updatedAt: timestamp('updated_at').notNull().defaultNow()
	},
	(table) => ({
		nameIdx: index('station_groups_name_idx').on(table.name),
		isActiveIdx: index('station_groups_is_active_idx').on(table.isActive)
	})
);

// Station Types table
export const stationTypes = pgTable('station_types', {
	id: uuid('id').primaryKey().defaultRandom(),
	name: varchar('name', { length: 100 }).notNull().unique(),
	slug: varchar('slug', { length: 100 }).notNull().unique(),
	isActive: boolean('is_active').notNull().default(true),
	displayOrder: integer('display_order').notNull().default(0),
	createdAt: timestamp('created_at').notNull().defaultNow()
});

// Station Type Fuel Types junction table
export const stationTypeFuelTypes = pgTable('station_type_fuel_types', {
	stationTypeId: uuid('station_type_id').notNull().references(() => stationTypes.id, { onDelete: 'cascade' }),
	fuelTypeId: uuid('fuel_type_id').notNull().references(() => fuelTypes.id, { onDelete: 'cascade' })
}, (t) => ({ pk: primaryKey({ columns: [t.stationTypeId, t.fuelTypeId] }) }));

// Stations table
export const stations = pgTable(
	'stations',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		name: varchar('name', { length: 200 }).notNull(),
		address: text('address').notNull(),
		latitude: decimal('latitude', { precision: 10, scale: 8 }).notNull(),
		longitude: decimal('longitude', { precision: 11, scale: 8 }).notNull(),
		groupId: uuid('group_id').references(() => stationGroups.id, { onDelete: 'set null' }),
		isActive: boolean('is_active').notNull().default(true),
		createdAt: timestamp('created_at').notNull().defaultNow(),
		updatedAt: timestamp('updated_at').notNull().defaultNow(),
		phoneNumber: varchar('phone_number', { length: 20 }),
		amenities: jsonb('amenities'),
		openingHours: jsonb('opening_hours'),
		stationTypeId: uuid('station_type_id').references(() => stationTypes.id, { onDelete: 'set null' })
	},
	(table) => ({
		nameIdx: index('stations_name_idx').on(table.name),
		isActiveIdx: index('stations_is_active_idx').on(table.isActive),
		coordinatesIdx: index('stations_coordinates_idx').on(table.latitude, table.longitude),
		groupIdIdx: index('stations_group_id_idx').on(table.groupId)
	})
);

// Station Photos table
export const stationPhotos = pgTable(
	'station_photos',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		stationId: uuid('station_id')
			.notNull()
			.references(() => stations.id, { onDelete: 'cascade' }),
		filename: varchar('filename', { length: 255 }).notNull(),
		originalName: varchar('original_name', { length: 255 }),
		mimeType: varchar('mime_type', { length: 100 }).notNull(),
		size: integer('size').notNull(),
		isPrimary: boolean('is_primary').notNull().default(false),
		createdAt: timestamp('created_at').notNull().defaultNow()
	},
	(table) => ({
		stationIdIdx: index('station_photos_station_id_idx').on(table.stationId)
	})
);

// OCR Jobs table (defined before prices so prices can reference ocrExtractions)
export const ocrJobs = pgTable(
	'ocr_jobs',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		name: varchar('name', { length: 255 }).notNull(),
		status: ocrJobStatusEnum('status').notNull().default('pending'),
		totalImages: integer('total_images').notNull().default(0),
		processedImages: integer('processed_images').notNull().default(0),
		successfulExtractions: integer('successful_extractions').notNull().default(0),
		failedExtractions: integer('failed_extractions').notNull().default(0),
		createdAt: timestamp('created_at').notNull().defaultNow(),
		startedAt: timestamp('started_at'),
		completedAt: timestamp('completed_at'),
		errorMessage: text('error_message'),
		createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
		imagePaths: text('image_paths').notNull().default('[]')
	},
	(table) => ({
		statusIdx: index('ocr_jobs_status_idx').on(table.status),
		createdAtIdx: index('ocr_jobs_created_at_idx').on(table.createdAt)
	})
);

// OCR Extractions table (defined before prices so prices.ocrExtractionId can reference it)
export const ocrExtractions = pgTable(
	'ocr_extractions',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		jobId: uuid('job_id').notNull().references(() => ocrJobs.id, { onDelete: 'cascade' }),
		filename: varchar('filename', { length: 255 }).notNull(),
		storagePath: varchar('storage_path', { length: 500 }).notNull(),
		status: ocrExtractionStatusEnum('status').notNull().default('pending'),
		extractedText: text('extracted_text'),
		extractedDate: date('extracted_date', { mode: 'date' }),
		confidenceScore: integer('confidence_score'),
		errorMessage: text('error_message'),
		processingTimeMs: integer('processing_time_ms'),
		createdAt: timestamp('created_at').notNull().defaultNow(),
		updatedAt: timestamp('updated_at').notNull().defaultNow()
	},
	(table) => ({
		jobIdIdx: index('ocr_extractions_job_id_idx').on(table.jobId),
		statusIdx: index('ocr_extractions_status_idx').on(table.status)
	})
);

// Prices table - core crowdsourced data
export const prices = pgTable(
	'prices',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		stationId: uuid('station_id')
			.notNull()
			.references(() => stations.id, { onDelete: 'cascade' }),
		fuelTypeId: uuid('fuel_type_id')
			.notNull()
			.references(() => fuelTypes.id, { onDelete: 'cascade' }),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		pricePence: decimal('price_pence', { precision: 8, scale: 1 }).notNull(), // stored in pence, allows sub-pence e.g. 158.9
		isOfficial: boolean('is_official').notNull().default(false),
		automatedVerified: boolean('automated_verified').notNull().default(false),
		verifiedByVotes: boolean('verified_by_votes').notNull().default(false),
		observedAt: timestamp('observed_at').notNull(),
		submittedAt: timestamp('submitted_at').notNull().defaultNow(),
		photoOriginalUrl: varchar('photo_original_url', { length: 255 }),
		photoThumbnailUrl: varchar('photo_thumbnail_url', { length: 255 }),
		photoVerified: boolean('photo_verified').notNull().default(false),
		metadataVerified: boolean('metadata_verified').notNull().default(false),
		verifyVoteCount: integer('verify_vote_count').notNull().default(0),
		flagVoteCount: integer('flag_vote_count').notNull().default(0),
		submittedByRole: userRoleEnum('submitted_by_role').notNull().default('user'),
		createdAt: timestamp('created_at').notNull().defaultNow(),
		ocrExtractionId: uuid('ocr_extraction_id').references(() => ocrExtractions.id, { onDelete: 'set null' }),
		isFromOcr: boolean('is_from_ocr').notNull().default(false)
	},
	(table) => ({
		stationFuelTimeIdx: index('prices_station_fuel_time_idx').on(
			table.stationId,
			table.fuelTypeId,
			table.submittedAt
		),
		userIdIdx: index('prices_user_id_idx').on(table.userId),
		isOfficialIdx: index('prices_is_official_idx').on(table.isOfficial),
		submittedAtIdx: index('prices_submitted_at_idx').on(table.submittedAt)
	})
);

// Votes table - verify/flag submissions
export const votes = pgTable(
	'votes',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		priceId: uuid('price_id')
			.notNull()
			.references(() => prices.id, { onDelete: 'cascade' }),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		voteType: voteTypeEnum('vote_type').notNull(),
		createdAt: timestamp('created_at').notNull().defaultNow()
	},
	(table) => ({
		priceUserUniqueIdx: uniqueIndex('votes_price_user_unique_idx').on(table.priceId, table.userId),
		priceIdIdx: index('votes_price_id_idx').on(table.priceId),
		userIdIdx: index('votes_user_id_idx').on(table.userId)
	})
);

// Badges table
export const badges = pgTable(
	'badges',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		badgeType: badgeTypeEnum('badge_type').notNull(),
		awardedAt: timestamp('awarded_at').notNull().defaultNow()
	},
	(table) => ({
		userIdIdx: index('badges_user_id_idx').on(table.userId),
		badgeTypeIdx: index('badges_badge_type_idx').on(table.badgeType),
		userBadgeUniqueIdx: uniqueIndex('badges_user_badge_unique_idx').on(table.userId, table.badgeType)
	})
);

// OCR Extraction Prices table
export const ocrExtractionPrices = pgTable(
	'ocr_extraction_prices',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		extractionId: uuid('extraction_id').notNull().references(() => ocrExtractions.id, { onDelete: 'cascade' }),
		matchedStationId: uuid('matched_station_id').references(() => stations.id, { onDelete: 'set null' }),
		rawStationName: varchar('raw_station_name', { length: 255 }).notNull(),
		stationMatchConfidence: integer('station_match_confidence'),
		fuelTypeId: uuid('fuel_type_id').references(() => fuelTypes.id, { onDelete: 'set null' }),
		rawFuelType: varchar('raw_fuel_type', { length: 100 }).notNull(),
		pricePence: decimal('price_pence', { precision: 8, scale: 1 }).notNull(),
		priceConfidence: integer('price_confidence'),
		isImported: boolean('is_imported').notNull().default(false),
		priceId: uuid('price_id').references(() => prices.id, { onDelete: 'set null' })
	},
	(table) => ({
		extractionIdIdx: index('ocr_extraction_prices_extraction_id_idx').on(table.extractionId)
	})
);

// OCR Station Mappings table
export const ocrStationMappings = pgTable(
	'ocr_station_mappings',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		rawNamePattern: varchar('raw_name_pattern', { length: 255 }).notNull(),
		stationId: uuid('station_id').references(() => stations.id, { onDelete: 'cascade' }),
		groupId: uuid('group_id').references(() => stationGroups.id, { onDelete: 'cascade' }),
		matchType: ocrMappingMatchTypeEnum('match_type').notNull().default('exact'),
		priority: integer('priority').notNull().default(100),
		createdAt: timestamp('created_at').notNull().defaultNow()
	},
	(table) => ({
		stationIdIdx: index('ocr_station_mappings_station_id_idx').on(table.stationId),
		groupIdIdx: index('ocr_station_mappings_group_id_idx').on(table.groupId),
		priorityIdx: index('ocr_station_mappings_priority_idx').on(table.priority)
	})
);

// Relations
export const usersRelations = relations(users, ({ many }) => ({
	sessions: many(sessions),
	prices: many(prices),
	votes: many(votes),
	badges: many(badges)
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
	user: one(users, {
		fields: [sessions.userId],
		references: [users.id]
	})
}));

export const stationGroupsRelations = relations(stationGroups, ({ many }) => ({
	stations: many(stations)
}));

export const stationTypesRelations = relations(stationTypes, ({ many }) => ({
	stations: many(stations),
	fuelTypeAssignments: many(stationTypeFuelTypes)
}));

export const stationTypeFuelTypesRelations = relations(stationTypeFuelTypes, ({ one }) => ({
	stationType: one(stationTypes, {
		fields: [stationTypeFuelTypes.stationTypeId],
		references: [stationTypes.id]
	}),
	fuelType: one(fuelTypes, {
		fields: [stationTypeFuelTypes.fuelTypeId],
		references: [fuelTypes.id]
	})
}));

export const stationsRelations = relations(stations, ({ one, many }) => ({
	prices: many(prices),
	photos: many(stationPhotos),
	group: one(stationGroups, {
		fields: [stations.groupId],
		references: [stationGroups.id]
	}),
	stationType: one(stationTypes, {
		fields: [stations.stationTypeId],
		references: [stationTypes.id]
	})
}));

export const stationPhotosRelations = relations(stationPhotos, ({ one }) => ({
	station: one(stations, {
		fields: [stationPhotos.stationId],
		references: [stations.id]
	})
}));

export const fuelTypesRelations = relations(fuelTypes, ({ many }) => ({
	prices: many(prices)
}));

export const pricesRelations = relations(prices, ({ one, many }) => ({
	station: one(stations, {
		fields: [prices.stationId],
		references: [stations.id]
	}),
	fuelType: one(fuelTypes, {
		fields: [prices.fuelTypeId],
		references: [fuelTypes.id]
	}),
	user: one(users, {
		fields: [prices.userId],
		references: [users.id]
	}),
	votes: many(votes),
	ocrExtraction: one(ocrExtractions, {
		fields: [prices.ocrExtractionId],
		references: [ocrExtractions.id]
	})
}));

export const votesRelations = relations(votes, ({ one }) => ({
	price: one(prices, {
		fields: [votes.priceId],
		references: [prices.id]
	}),
	user: one(users, {
		fields: [votes.userId],
		references: [users.id]
	})
}));

export const badgesRelations = relations(badges, ({ one }) => ({
	user: one(users, {
		fields: [badges.userId],
		references: [users.id]
	})
}));

export const ocrJobsRelations = relations(ocrJobs, ({ many, one }) => ({
	extractions: many(ocrExtractions),
	creator: one(users, {
		fields: [ocrJobs.createdBy],
		references: [users.id]
	})
}));

export const ocrExtractionsRelations = relations(ocrExtractions, ({ one, many }) => ({
	job: one(ocrJobs, {
		fields: [ocrExtractions.jobId],
		references: [ocrJobs.id]
	}),
	prices: many(ocrExtractionPrices)
}));

export const ocrExtractionPricesRelations = relations(ocrExtractionPrices, ({ one }) => ({
	extraction: one(ocrExtractions, {
		fields: [ocrExtractionPrices.extractionId],
		references: [ocrExtractions.id]
	}),
	station: one(stations, {
		fields: [ocrExtractionPrices.matchedStationId],
		references: [stations.id]
	}),
	fuelType: one(fuelTypes, {
		fields: [ocrExtractionPrices.fuelTypeId],
		references: [fuelTypes.id]
	})
}));

export const ocrStationMappingsRelations = relations(ocrStationMappings, ({ one }) => ({
	station: one(stations, {
		fields: [ocrStationMappings.stationId],
		references: [stations.id]
	}),
	group: one(stationGroups, {
		fields: [ocrStationMappings.groupId],
		references: [stationGroups.id]
	})
}));

// Types
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Session = typeof sessions.$inferSelect;
export type FuelType = typeof fuelTypes.$inferSelect;
export type Station = typeof stations.$inferSelect;
export type NewStation = typeof stations.$inferInsert;
export type StationGroup = typeof stationGroups.$inferSelect;
export type NewStationGroup = typeof stationGroups.$inferInsert;
export type StationPhoto = typeof stationPhotos.$inferSelect;
export type NewStationPhoto = typeof stationPhotos.$inferInsert;
export type Price = typeof prices.$inferSelect;
export type Vote = typeof votes.$inferSelect;
export type Badge = typeof badges.$inferSelect;
export type OcrJob = typeof ocrJobs.$inferSelect;
export type NewOcrJob = typeof ocrJobs.$inferInsert;
export type OcrExtraction = typeof ocrExtractions.$inferSelect;
export type OcrExtractionPrice = typeof ocrExtractionPrices.$inferSelect;
export type OcrStationMapping = typeof ocrStationMappings.$inferSelect;
export type StationType = typeof stationTypes.$inferSelect;
export type NewStationType = typeof stationTypes.$inferInsert;
