# pumps.gg - Build Spec

## What It Does
Guernsey fuel price tracker with official weekly data from Guernsey Fuel & Oil Watch and real-time community crowdsourcing. Users submit prices, build reputation through accuracy, and vote to verify submissions. Displays current prices and station details. Works offline as PWA.

## Stack
Fixed: SvelteKit5|TS|PostgreSQL|Drizzle|Docker|GH-Actions
Added: sharp (image processing), tesseract.js (OCR for pump photos), exifr (EXIF metadata validation)

## Features
1. User accounts with reputation scoring and badges (tracked, not displayed in MVP)
2. Price submission with optional pump photo verification
3. Community voting on submissions (3 votes to verify)
4. Automated verification (±10p from baseline or last official price)
5. Official data input by Guernsey Fuel & Oil Watch (marked ✅ OFFICIAL)
6. Station management (admin can add/edit stations and fuel types)
7. PWA with offline support
8. Mobile-first responsive design

## Data Model

Table: users
- id(uuid, pk), username(text, unique), email(text, unique), password_hash(text), role(enum: user|admin|official), reputation_score(int, default 0), total_submissions(int, default 0), verified_submissions(int, default 0), accuracy_rate(decimal, default 0), created_at(timestamp), updated_at(timestamp)
- Relations: has many prices, has many votes, has many badges
- Indexes: username, email, reputation_score
- Note: Reputation tracked for future leaderboard, not displayed in MVP

Table: stations
- id(uuid, pk), name(text, unique), location(point/geography), address(text), amenities(jsonb), payment_types(jsonb), opening_hours(jsonb), self_service(boolean), active(boolean, default true), created_at(timestamp), updated_at(timestamp)
- Relations: has many prices
- Indexes: name, location (spatial), active
- JSONB examples: amenities: ["shop", "car_wash", "air"], payment_types: ["card", "cash", "contactless"], opening_hours: {"mon": "6-22", "tue": "6-22"}

Table: fuel_types
- id(uuid, pk), name(text, unique), category(enum: petrol|diesel|bio|heating|marine), display_order(int), active(boolean, default true), created_at(timestamp)
- Relations: has many prices
- Indexes: category, display_order, active
- Examples: "Unleaded 95 RON" (petrol), "Super 98 RON" (petrol), "Diesel" (diesel), "Heating Oil" (heating), "Marine Diesel" (marine)

Table: prices
- id(uuid, pk), station_id(uuid, fk:stations), fuel_type_id(uuid, fk:fuel_types), user_id(uuid, fk:users), price_pence(int), photo_url(text, nullable), photo_verified(boolean, default false), metadata_verified(boolean, default false), submitted_at(timestamp), observed_at(timestamp), is_official(boolean, default false), verified_by_votes(boolean, default false), vote_count(int, default 0), automated_verified(boolean, default false), variance_from_baseline(int, nullable), flagged(boolean, default false), created_at(timestamp)
- Relations: belongs to station, belongs to fuel_type, belongs to user, has many votes
- Indexes: station_id + fuel_type_id + submitted_at, user_id, is_official, submitted_at, verified_by_votes
- Constraints: price_pence > 0, observed_at <= submitted_at

Table: votes
- id(uuid, pk), price_id(uuid, fk:prices), user_id(uuid, fk:users), vote_type(enum: verify|flag), created_at(timestamp)
- Relations: belongs to price, belongs to user
- Indexes: price_id + user_id (unique), user_id, created_at
- Constraints: unique(price_id, user_id) — one vote per user per submission

Table: badges
- id(uuid, pk), user_id(uuid, fk:users), badge_type(enum: first_submission|accuracy_king|live_reporter|data_legend|verified_user|top_contributor), earned_at(timestamp)
- Relations: belongs to user
- Indexes: user_id, badge_type, earned_at
- Note: Tracked for future gamification, not displayed in MVP

## API Endpoints

POST /api/auth/register - Create user account, auth none, params: username, email, password
POST /api/auth/login - Login user, auth none, params: email, password, returns session token
POST /api/auth/logout - Logout user, auth required

GET /api/stations - List all active stations, auth optional, returns: stations with latest prices per fuel type
GET /api/stations/:id - Get station details, auth optional, returns: station, current prices (official + community)
POST /api/stations - Create station, auth admin, params: name, location, address, amenities, payment_types, opening_hours, self_service
PUT /api/stations/:id - Update station, auth admin, params: same as create
DELETE /api/stations/:id - Soft delete (set active=false), auth admin

GET /api/fuel-types - List all active fuel types, auth optional
POST /api/fuel-types - Create fuel type, auth admin, params: name, category, display_order
PUT /api/fuel-types/:id - Update fuel type, auth admin
DELETE /api/fuel-types/:id - Soft delete, auth admin

POST /api/prices - Submit price, auth required, params: station_id, fuel_type_id, price_pence, observed_at, photo (optional multipart)
- Logic:
  - If user.role === 'official': set is_official=true, automated_verified=true
  - If photo provided: process with sharp, extract EXIF with exifr, OCR with tesseract
  - If OCR price matches input ±2p AND EXIF timestamp within 24h: set photo_verified=true, metadata_verified=true
  - Get baseline: last official price OR last high-reputation verified price for this station+fuel
  - Calculate variance_from_baseline
  - If variance > 10p: set flagged=true, automated_verified=false
  - If variance <= 10p: set automated_verified=true
  - Update user.total_submissions++
  - Update badges (track but don't display)
  - Return: submission with verification status

GET /api/prices - Get prices, auth optional, query: station_id, fuel_type_id, limit, offset
- Returns: prices sorted by submitted_at DESC, includes user reputation, vote_count, verification flags

POST /api/prices/:id/vote - Vote on price, auth required, params: vote_type (verify|flag)
- Logic:
  - Check unique constraint (user can't vote twice)
  - If vote_type=verify: increment price.vote_count
  - If vote_count >= 3: set verified_by_votes=true, update submitter reputation
  - If vote_type=flag: increment flag counter, if >3 flags set flagged=true
  - Return: updated price

GET /api/user/me - Get current user profile, auth required
- Returns: user with reputation (for internal tracking), recent submissions

GET /api/admin/dashboard - Admin analytics, auth admin
- Returns: total users, submissions today/week, flagged submissions needing review

## Pages & Routes

/ - Homepage with station list and current prices, layout default, auth optional
- Shows all stations with cheapest price per fuel type
- Search/filter by fuel type, location
- Sort by price, distance (if geolocation enabled)

/station/:id - Station detail page, layout default, auth optional
- Current prices (official + community side-by-side)
- Station details (hours, amenities, payment)
- Submit price button (auth required)
- Recent community submissions list

/submit - Price submission form, layout default, auth required
- Select station (searchable dropdown)
- Select fuel type
- Enter price (pence input)
- Optional: upload pump photo
- Shows validation feedback in real-time

/profile - User profile, layout default, auth required
- Reputation score (basic display, no leaderboard context)
- Submission history
- Settings (email, password)

/admin - Admin panel, layout admin, auth admin
- Station CRUD
- Fuel type CRUD
- Flagged submission review
- User moderation
- Analytics dashboard

/auth/login - Login page, layout auth, auth none
/auth/register - Registration page, layout auth, auth none

## Key Components

StationCard: Display station with current prices, props: station, showDistance, compact mode

PriceDisplay: Shows price with verification badges, props: price, showUser, showTimestamp

PriceSubmissionForm: Multi-step form for price submission, props: preselectedStation

PhotoUpload: Drag/drop or camera photo upload with preview, props: onUpload, maxSize

VoteButton: Verify/flag button with vote count, props: priceId, currentVotes, userVoted

ReputationBadge: User reputation display with stars/score, props: userId, score, size (minimal display in MVP)

StationMap: Map view of stations with price markers, props: stations, centerLocation

## Auth Strategy

Type: Session-based with httpOnly cookies
Roles: user (default), admin (station/fuel management), official (Guernsey Fuel & Oil Watch auto-verified)
Flow: Register → login → session cookie → protected routes check role

## External Integrations

Tesseract.js: Client-side OCR for pump photo verification
- Auth: None, runs in browser
- Operations: Extract price from photo, confidence scoring

exifr: EXIF metadata extraction
- Auth: None, client library
- Operations: Extract timestamp, location, camera info from photo

OpenStreetMap Nominatim: Reverse geocoding for station locations
- Auth: None, rate-limited public API
- Operations: Convert lat/lng to address, validate location

## Environment Variables

DATABASE_URL: postgres connection string
SESSION_SECRET: session cookie signing secret
PUBLIC_SITE_URL: https://pumps.gg
ADMIN_EMAIL: admin contact email
PHOTO_UPLOAD_MAX_SIZE: 5242880 (5MB in bytes)
PHOTO_STORAGE_PATH: /uploads/pump-photos (or S3 bucket URL for production)

## Docker Setup

Single service: pumps-gg-web, new postgres database (pumps_gg), S3-compatible storage for photos (MinIO or Cloudflare R2), standard SvelteKit node adapter with service worker, Traefik labels for pumps.gg domain routing

## Special Notes

### Design System
**Typography:**
- Font: Space Grotesk (all weights)
- Load via Google Fonts or self-host
- Apply to body, headings, all text

**Styling:**
- Match roads.gg and airways.gg visual language exactly
- Provide style reference screenshots to Claude Code
- Consistent color palette, spacing, component styling
- Same card layouts, button styles, form inputs
- Mobile-first responsive breakpoints
- Clean, modern, minimal aesthetic

**Tailwind Config:**
```typescript
fontFamily: {
  sans: ['Space Grotesk', 'sans-serif']
}
```

### Reputation Algorithm (Background Tracking)
```typescript
// On verified submission (3+ votes OR automated verified):
user.verified_submissions++
user.accuracy_rate = (verified_submissions / total_submissions) * 100

// Reputation score calculation:
reputation = (verified_submissions * 10) + (accuracy_rate * 0.5)

// Penalties:
if (flagged_submission) reputation -= 5
if (accuracy_rate < 50%) reputation = max(0, reputation * 0.5)
```

### Badge Triggers (Background Tracking)
- first_submission: total_submissions === 1
- accuracy_king: accuracy_rate >= 95 AND total_submissions >= 20
- live_reporter: total_submissions >= 50
- data_legend: top 5 all-time reputation
- verified_user: manually granted by admin
- top_contributor: top 10 this month

Note: Badges awarded automatically but not displayed in MVP UI

### Photo Verification Logic
```typescript
async function verifyPhoto(photo, inputPrice) {
  const exif = await exifr.parse(photo)
  const ocrResult = await tesseract.recognize(photo)

  // Extract price from OCR text (regex for XXX.Xp pattern)
  const ocrPrice = extractPrice(ocrResult.text)

  // Check EXIF timestamp is recent (within 24h)
  const timestampValid = exif.DateTimeOriginal &&
    (Date.now() - exif.DateTimeOriginal) < 86400000

  // Check OCR price matches input ±2p
  const priceMatches = Math.abs(ocrPrice - inputPrice) <= 2

  return {
    photo_verified: priceMatches,
    metadata_verified: timestampValid,
    confidence: ocrResult.confidence
  }
}
```

### Automated Verification Logic
```typescript
async function autoVerify(submission) {
  // Get baseline: last official price OR last verified community price
  const baseline = await db.query(`
    SELECT price_pence FROM prices
    WHERE station_id = $1 AND fuel_type_id = $2
    AND (is_official = true OR verified_by_votes = true)
    ORDER BY submitted_at DESC LIMIT 1
  `, [submission.station_id, submission.fuel_type_id])

  if (!baseline) {
    // No baseline yet, auto-verify if user has high reputation
    return submission.user.reputation_score >= 80
  }

  const variance = Math.abs(submission.price_pence - baseline.price_pence)
  submission.variance_from_baseline = variance

  if (variance > 10) {
    submission.flagged = true
    return false
  }

  return true // Auto-verified
}
```

### Price Display Priority
```typescript
// On station detail page:
const officialPrice = await getLatestOfficial(stationId, fuelTypeId)
const communityPrice = await getLatestVerifiedCommunity(stationId, fuelTypeId)

// Display:
<div class="price-comparison">
  <div class="official">
    ✅ OFFICIAL: {officialPrice.price}p
    <small>Guernsey Fuel & Oil Watch, {timeAgo(officialPrice.submitted_at)}</small>
  </div>

  {#if communityPrice && communityPrice.submitted_at > officialPrice.submitted_at}
    <div class="community">
      ⭐⭐⭐⭐⭐ COMMUNITY: {communityPrice.price}p
      <small>{communityPrice.user.username}, {timeAgo(communityPrice.submitted_at)}</small>
    </div>
  {/if}
</div>
```

### Historical Data Import (Future, Not MVP)
Once Guernsey Fuel & Oil Watch provides spreadsheets:
- Build /admin/import page
- CSV upload with column mapping
- Preview parsed data
- Bulk insert with user_id = official account, is_official = true

### Offline Strategy
- Service worker caches app shell
- Cache latest prices per station (stale-while-revalidate)
- Queue price submissions when offline, sync when online
- PWA manifest for installability

### Photo Storage
- Development: local filesystem /uploads/pump-photos
- Production: Cloudflare R2 or S3-compatible storage
- Generate thumbnail on upload (sharp: 400x400 max)
- Store original + thumbnail URLs in prices.photo_url (JSON: {original, thumbnail})

### Performance Optimizations
- Index on (station_id, fuel_type_id, submitted_at) for fast latest price queries
- Lazy load station map markers (only render visible viewport)

### Security
- Rate limit price submissions: 10/hour per user
- Rate limit votes: 50/hour per user
- Photo upload: validate MIME type, scan for EXIF injection
- SQL injection protection via Drizzle parameterized queries
- XSS protection via SvelteKit auto-escaping
- CSRF tokens on all POST requests

### GSY Labs Branding
- Match roads.gg / airways.gg / seas.gg / routes.gg styling exactly
- Link to gsylabs.gg in footer
- Space Grotesk font throughout
- Consistent color palette, spacing, components from style screenshots
- Mobile-first, minimal UI, fast load

### Database Migrations
- Create pumps_gg database
- Run Drizzle migrations on deploy
- Seed fuel_types table with initial 5 types: Unleaded 95 RON, Super 98 RON, Diesel, Heating Oil, Marine Diesel
- Seed stations table if Guernsey Fuel & Oil Watch provides list
- Create official user account for Guernsey Fuel & Oil Watch (role: official, reputation: 100)

### Future Features (Post-MVP)
- /leaderboard page showing top contributors
- /history page with price trend charts
- Price drop notifications
- CSV export for Guernsey Fuel & Oil Watch
- Bulk historical data import tool

---
