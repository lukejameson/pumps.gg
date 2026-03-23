import { env } from '$env/dynamic/public';

/**
 * Track a custom event in Umami analytics
 * @param eventName - Name of the event to track
 * @param eventData - Optional data to associate with the event
 */
export function trackEvent(
	eventName: string,
	eventData?: Record<string, string | number | boolean>
): void {
	// Only track if Umami is configured and window.umami exists
	if (typeof window === 'undefined' || !env.PUBLIC_UMAMI_WEBSITE_ID || !window.umami) {
		return;
	}

	try {
		if (eventData) {
			window.umami.track(eventName, eventData);
		} else {
			window.umami.track(eventName);
		}
	} catch (error) {
		console.error('Failed to track event:', error);
	}
}

// Type declaration for window.umami
declare global {
	interface Window {
		umami?: {
			track: (eventName: string, eventData?: Record<string, string | number | boolean>) => void;
		};
	}
}
