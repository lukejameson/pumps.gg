# Umami Analytics Setup

pumps.gg integrates with [Umami Analytics](https://umami.is/) for privacy-friendly usage tracking, following the same pattern as roads.gg.

## Setup

### 1. Configure Environment Variables

Add to your `.env` file:

```bash
PUBLIC_UMAMI_WEBSITE_ID=your_website_id
PUBLIC_UMAMI_URL=https://your-umami-instance.com
```

### 2. Get Your Umami Credentials

1. Create a website in your Umami instance
2. Copy the **Website ID** from the tracking code
3. Note your **Umami instance URL** (e.g., `https://analytics.example.com`)

### 3. Deploy & Verify

- The tracking script will automatically load when both environment variables are set
- Umami is disabled if either variable is missing (useful for development)
- Check your Umami dashboard to see real-time analytics

## Tracked Events

The application automatically tracks the following user actions:

### Authentication

- **`login_success`** - User successfully logged in
- **`login_failed`** - Login failed with reason
- **`login_error`** - Unexpected login error
- **`register_success`** - Account successfully created
- **`register_failed`** - Registration failed with reason
- **`register_error`** - Unexpected registration error
- **`register_validation_error`** - Form validation error (type: password_mismatch | password_too_short)

### Price Submissions

- Server logs: Price submissions with fuel type and amount
- Client can track: User submits price form

### Voting

- Server logs: Vote submissions (verify/flag) on price listings
- Client can track: User votes on submissions

## Custom Tracking

To track custom events in your code, use the `trackEvent` function:

```typescript
import { trackEvent } from '$lib/utils/analytics';

// Track a simple event
trackEvent('price_viewed');

// Track an event with data
trackEvent('price_submitted', {
  fuel_type: 'petrol',
  price_pence: 16299
});

// Track an error
trackEvent('api_error', {
  endpoint: '/api/prices',
  status: 500
});
```

### Event Data

Event data must be a record of string/number/boolean values:

```typescript
trackEvent('station_search', {
  query: 'St Peters Port',
  results_found: true,
  result_count: 5
});
```

## Privacy

- ✅ No personal data is tracked by default
- ✅ Umami doesn't use cookies (privacy-first)
- ✅ Events are anonymous unless you send identifiable data
- ⚠️ Never send PII in event tracking without user consent

## Disabling Analytics

Analytics is automatically disabled when:
- `PUBLIC_UMAMI_WEBSITE_ID` is not set
- `PUBLIC_UMAMI_URL` is not set
- Running in development without Umami configured

No code changes needed - just omit the environment variables.

## Performance Impact

- Umami script loads asynchronously with `data-cache="false"`
- Non-blocking event tracking
- Minimal performance overhead
- Script only loads if configured

## References

- [Umami Documentation](https://umami.is/docs)
- [Umami GitHub](https://github.com/umami-software/umami)
- Similar implementation in [roads.gg](https://roads.gg)
