<script lang="ts">
	import PriceSubmissionForm from '$lib/components/PriceSubmissionForm.svelte';
	import { trackEvent } from '$lib/utils/analytics';

	interface Station {
		id: string;
		name: string;
		address: string;
	}

	interface FuelType {
		id: string;
		name: string;
	}

	interface PageData {
		user: { id: string; email: string; username?: string };
		stations: Station[];
		fuelTypes: FuelType[];
	}

	let { data }: { data: PageData } = $props();

	$effect(() => {
		trackEvent('submit_page_viewed');
	});
</script>

<div class="min-h-screen bg-gray-50">
	<div class="mx-auto max-w-2xl px-4 py-8 sm:px-6 lg:px-8">
		<div class="mb-8">
			<h1 class="text-4xl font-bold text-gray-900">Submit a Price</h1>
			<p class="mt-2 text-gray-600">Help us keep fuel prices up to date across Guernsey</p>
		</div>

		<div class="rounded-lg bg-white p-6 shadow-sm">
			<PriceSubmissionForm stations={data.stations} fuelTypes={data.fuelTypes} />
		</div>

		<div class="mt-8 rounded-lg bg-blue-50 p-4">
			<h2 class="mb-2 font-semibold text-blue-900">How it works</h2>
			<ul class="space-y-2 text-sm text-blue-800">
				<li class="flex items-start gap-2">
					<span class="font-bold">1.</span>
					<span>Select your station and fuel type</span>
				</li>
				<li class="flex items-start gap-2">
					<span class="font-bold">2.</span>
					<span>Enter the current price you saw</span>
				</li>
				<li class="flex items-start gap-2">
					<span class="font-bold">3.</span>
					<span>Confirm and submit</span>
				</li>
				<li class="flex items-start gap-2">
					<span class="font-bold">4.</span>
					<span>Other users can verify your submission to boost your reputation</span>
				</li>
			</ul>
		</div>
	</div>
</div>
