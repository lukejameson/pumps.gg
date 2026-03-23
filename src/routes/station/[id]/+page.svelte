<script lang="ts">
	import PriceDisplay from '$components/PriceDisplay.svelte';
	import VoteButton from '$components/VoteButton.svelte';
	import PhotoUpload from '$components/PhotoUpload.svelte';
	import { trackEvent } from '$lib/utils/analytics';

	interface OpeningHours {
		monday?: { open: string; close: string };
		tuesday?: { open: string; close: string };
		wednesday?: { open: string; close: string };
		thursday?: { open: string; close: string };
		friday?: { open: string; close: string };
		saturday?: { open: string; close: string };
		sunday?: { open: string; close: string };
		is24Hours?: boolean;
	}

	interface StationPhoto {
		id: string;
		filename: string;
		originalName: string;
		mimeType: string;
		size: number;
		isPrimary: boolean;
		createdAt: string;
	}

	interface Station {
		id: string;
		name: string;
		address: string;
		latitude: string;
		longitude: string;
		phoneNumber?: string;
		amenities?: string[];
		openingHours?: OpeningHours;
	}

	interface Price {
		id: string;
		pricePence: number;
		fuelTypeId: string;
		fuelTypeName: string;
		isOfficial: boolean;
		submittedAt: string;
		observedAt: string;
		verifyVoteCount: number;
		flagVoteCount: number;
		user: { username?: string };
	}

	interface PageData {
		station: Station | null;
		prices: Price[];
		photos?: StationPhoto[];
		user?: { role: string } | null;
	}

	let { data }: { data: PageData } = $props();

	$effect(() => {
		if (data.station) {
			trackEvent('station_viewed', {
				station_id: data.station.id
			});
		}
	});

	function formatPrice(pricePence: number | string): string {
		return `${Number(pricePence)}p`;
	}

	function formatDate(dateString: string): string {
		const date = new Date(dateString);
		const now = new Date();
		const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

		if (seconds < 60) return 'just now';
		if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
		if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
		if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;

		return date.toLocaleDateString();
	}

	function formatObservedDate(dateString: string): string {
		const date = new Date(dateString);
		const now = new Date();
		const diffTime = now.getTime() - date.getTime();
		const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

		if (diffDays === 0) return 'Today';
		if (diffDays === 1) return 'Yesterday';
		if (diffDays < 7) return `${diffDays} days ago`;
		if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;

		return date.toLocaleDateString('en-GB', {
			day: 'numeric',
			month: 'short',
			year: 'numeric'
		});
	}

	const AMENITY_ICONS: Record<string, string> = {
		carwash: '🚗',
		shop: '🏪',
		atm: '🏧',
		coffee: '☕',
		air: '💨',
		toilet: '🚻',
		wifi: '📶',
		restaurant: '🍽️'
	};

	function formatAmenityLabel(amenity: string): string {
		return amenity.charAt(0).toUpperCase() + amenity.slice(1);
	}

	function isStationOpen(openingHours?: OpeningHours): boolean {
		if (!openingHours || openingHours.is24Hours) return true;

		const now = new Date();
		const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
		const today = days[now.getDay()] as keyof OpeningHours;
		const hours = openingHours[today];

		if (!hours) return false;

		const currentTime = now.getHours() * 60 + now.getMinutes();
		const [openHour, openMin] = hours.open.split(':').map(Number);
		const [closeHour, closeMin] = hours.close.split(':').map(Number);
		const openTime = openHour * 60 + openMin;
		const closeTime = closeHour * 60 + closeMin;

		return currentTime >= openTime && currentTime < closeTime;
	}

	let selectedPhoto = $state<string | null>(null);

	function openLightbox(photoId: string) {
		selectedPhoto = photoId;
	}

	function closeLightbox() {
		selectedPhoto = null;
	}

	function handlePhotoUpload(file: File) {
		// TODO: Implement photo upload via API
		console.log('Photo upload:', file);
	}
</script>

{#if !data.station}
	<div class="mx-auto max-w-7xl px-4 py-8">
		<div class="rounded-lg bg-white p-8 text-center">
			<p class="text-gray-600">Station not found</p>
			<a href="/" class="mt-4 inline-block text-sky-500 hover:text-sky-600">Back to stations</a>
		</div>
	</div>
{:else}
	<div class="min-h-screen bg-gray-50">
		<div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
			<!-- Header -->
			<div class="mb-8">
				<a href="/" class="text-sky-500 hover:text-sky-600">← Back to stations</a>
				<h1 class="mt-2 text-4xl font-bold text-gray-900">{data.station.name}</h1>
				<p class="mt-2 text-gray-600">{data.station.address}</p>
			</div>

			<!-- Contact & Hours -->
			<div class="mb-8 grid gap-6 lg:grid-cols-2">
				<!-- Contact Info -->
				{#if data.station.phoneNumber}
					<div class="card">
						<div class="card-header">
							<h2 class="text-xl font-semibold text-gray-900">Contact</h2>
						</div>
						<div class="card-body">
							<a href="tel:{data.station.phoneNumber}" class="flex items-center gap-2 text-sky-500 hover:text-sky-600">
								<span>📞</span>
								<span>{data.station.phoneNumber}</span>
							</a>
						</div>
					</div>
				{/if}

				<!-- Opening Hours -->
				{#if data.station.openingHours}
					<div class="card">
						<div class="card-header flex items-center justify-between">
							<h2 class="text-xl font-semibold text-gray-900">Opening Hours</h2>
							{#if isStationOpen(data.station.openingHours)}
								<span class="badge badge-success">Open Now</span>
							{:else}
								<span class="badge badge-error">Closed</span>
							{/if}
						</div>
						<div class="card-body">
							{#if data.station.openingHours.is24Hours}
								<p class="font-medium text-green-600">Open 24 Hours</p>
							{:else}
								{@const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']}
								{@const todayIndex = new Date().getDay() === 0 ? 6 : new Date().getDay() - 1}
								<div class="space-y-1 text-sm">
									{#each days as day, i}
										{@const hours = data.station.openingHours?.[day as keyof OpeningHours]}
										<div class="flex justify-between {i === todayIndex ? 'font-semibold text-sky-600' : 'text-gray-600'}">
											<span class="capitalize">{day}</span>
											<span>{hours ? `${hours.open} - ${hours.close}` : 'Closed'}</span>
										</div>
									{/each}
									</div>
							{/if}
						</div>
					</div>
				{/if}
			</div>

			<!-- Amenities -->
			{#if data.station.amenities && data.station.amenities.length > 0}
				<div class="mb-8 card">
					<div class="card-header">
						<h2 class="text-xl font-semibold text-gray-900">Amenities</h2>
					</div>
					<div class="card-body">
						<div class="flex flex-wrap gap-2">
							{#each data.station.amenities as amenity}
								<span class="inline-flex items-center gap-1 rounded-full bg-sky-50 px-3 py-1 text-sm text-sky-700">
									<span>{AMENITY_ICONS[amenity] || '✓'}</span>
									<span>{formatAmenityLabel(amenity)}</span>
								</span>
							{/each}
						</div>
					</div>
				</div>
			{/if}

			<!-- Photos Section -->
			{#if data.photos && data.photos.length > 0}
				<div class="card mb-8">
					<div class="card-header flex items-center justify-between">
						<h2 class="text-xl font-semibold text-gray-900">Photos</h2>
						{#if data.user?.role === 'admin'}
							<PhotoUpload onUpload={handlePhotoUpload} />
						{/if}
					</div>
					<div class="card-body">
						<div class="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
							{#each data.photos as photo (photo.id)}
								<button
									type="button"
									class="group relative aspect-square overflow-hidden rounded-lg border border-gray-200 bg-gray-100 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2"
									onclick={() => openLightbox(photo.id)}
									onkeydown={(e) => e.key === 'Enter' && openLightbox(photo.id)}
								>
									<img
										src={`/api/stations/${data.station?.id}/photos/${photo.id}`}
										alt={photo.originalName}
										class="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
									/>
									{#if photo.isPrimary}
										<span class="absolute left-2 top-2 rounded bg-sky-500 px-2 py-1 text-xs font-medium text-white">
											Primary
										</span>
									{/if}
								</button>
							{/each}
						</div>
					</div>
				</div>
			{:else if data.user?.role === 'admin'}
				<div class="card mb-8">
					<div class="card-header">
						<h2 class="text-xl font-semibold text-gray-900">Photos</h2>
					</div>
					<div class="card-body">
						<p class="mb-4 text-gray-600">No photos yet. Upload the first photo of this station.</p>
						<PhotoUpload onUpload={handlePhotoUpload} />
					</div>
				</div>
			{/if}

			<!-- Price List -->
			<div class="card">
				<div class="card-header">
					<h2 class="text-xl font-semibold text-gray-900">Current Prices</h2>
				</div>
				<div class="card-body space-y-4">
					{#if data.prices.length === 0}
						<p class="text-gray-600">No price data available for this station yet.</p>
					{:else}
						{#each data.prices as price (price.id)}
							<div class="border-b border-gray-200 pb-4 last:border-0">
								<div class="flex items-center justify-between">
									<div class="flex-1">
										<div class="flex items-center gap-2">
											<p class="font-medium text-gray-900">{price.fuelTypeName}</p>
											{#if price.isOfficial}
												<span class="badge badge-official text-xs">Official</span>
											{:else}
												<span class="badge badge-community text-xs">Community</span>
											{/if}
										</div>
										<p class="text-lg font-semibold text-sky-600">{formatPrice(price.pricePence)}</p>
										<p class="text-sm text-gray-500">observed {formatObservedDate(price.observedAt)}</p>
									</div>
									<div class="flex gap-1">
										<VoteButton priceId={price.id} currentVotes={price.verifyVoteCount} userVoted={false} />
									</div>
								</div>
							</div>
						{/each}
					{/if}
				</div>
			</div>
		</div>
	</div>
{/if}

<!-- Lightbox Modal -->
{#if selectedPhoto}
	{@const photo = data.photos?.find((p) => p.id === selectedPhoto)}
	{#if photo}
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<div
			class="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-90 p-4"
			role="dialog"
			aria-modal="true"
			onclick={closeLightbox}
			onkeydown={(e) => e.key === 'Escape' && closeLightbox()}
			tabindex="-1"
		>
			<img
				src={`/api/stations/${data.station?.id}/photos/${photo.id}`}
				alt={photo.originalName}
				class="max-h-full max-w-full object-contain"
				onclick={(e) => e.stopPropagation()}
			/>
			<button
				type="button"
				class="absolute right-4 top-4 rounded-full bg-black bg-opacity-50 p-2 text-white hover:bg-opacity-70"
				onclick={(e) => {
					e.stopPropagation();
					closeLightbox();
				}}
			>
				<svg class="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						stroke-width="2"
						d="M6 18L18 6M6 6l12 12"
					/>
				</svg>
			</button>
		</div>
	{/if}
{/if}
