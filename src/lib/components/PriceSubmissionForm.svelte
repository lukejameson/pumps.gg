<script lang="ts">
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

	interface Props {
		stations: Station[];
		fuelTypes: FuelType[];
	}

	let { stations, fuelTypes }: Props = $props();

	let step = $state<'station' | 'fuel' | 'price' | 'confirm'>(
		stations.length > 1 ? 'station' : 'fuel'
	);
	let selectedStation = $state<string>(stations.length === 1 ? stations[0].id : '');
	let selectedFuelType = $state<string>('');
	let pricePence = $state<number | ''>('');
	let observedDate = $state<string>(new Date().toISOString().split('T')[0]);
	let error = $state('');
	let success = $state('');
	let isLoading = $state(false);

	let filteredStations = $derived(
		stations.filter((s) =>
			`${s.name} ${s.address}`.toLowerCase().includes(selectedStation.toLowerCase())
		)
	);

	function formatPrice(pricePence: number | string): string {
		return `${Math.round(Number(pricePence) * 10) / 10}p`;
	}

	function handleStepChange(newStep: typeof step) {
		error = '';
		if (newStep === 'fuel' && !selectedStation) {
			error = 'Please select a station';
			return;
		}
		if (newStep === 'price' && !selectedFuelType) {
			error = 'Please select a fuel type';
			return;
		}
		step = newStep;
	}

	async function handleSubmit() {
		if (!selectedStation || !selectedFuelType || !pricePence) {
			error = 'Please fill in all fields';
			return;
		}

		isLoading = true;
		error = '';
		success = '';

		try {
			const response = await fetch('/api/prices', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					stationId: selectedStation,
					fuelTypeId: selectedFuelType,
					pricePence: Number(pricePence),
					observedAt: new Date(`${observedDate}T12:00:00Z`).toISOString()
				})
			});

			const data = await response.json();

			if (!response.ok) {
				error = data.error || 'Failed to submit price';
				trackEvent('price_submitted_failed');
				return;
			}

			success = 'Price submitted successfully!';
			trackEvent('price_submitted');

			selectedStation = stations.length === 1 ? stations[0].id : '';
			selectedFuelType = '';
			pricePence = '';
			observedDate = new Date().toISOString().split('T')[0];
			step = stations.length > 1 ? 'station' : 'fuel';

			setTimeout(() => (success = ''), 3000);
		} catch (err) {
			error = 'An error occurred';
		} finally {
			isLoading = false;
		}
	}
</script>

<div class="space-y-6">
	<div class="flex justify-between">
		<div class={`text-sm font-medium ${step === 'station' ? 'text-sky-600' : 'text-gray-600'}`}>Station</div>
		<div class={`text-sm font-medium ${step === 'fuel' ? 'text-sky-600' : 'text-gray-600'}`}>Fuel Type</div>
		<div class={`text-sm font-medium ${step === 'price' ? 'text-sky-600' : 'text-gray-600'}`}>Price</div>
		<div class={`text-sm font-medium ${step === 'confirm' ? 'text-sky-600' : 'text-gray-600'}`}>Confirm</div>
	</div>

	{#if error}
		<div class="rounded-lg bg-red-50 p-3">
			<p class="text-sm text-red-800">{error}</p>
		</div>
	{/if}

	{#if success}
		<div class="rounded-lg bg-green-50 p-3">
			<p class="text-sm text-green-800">{success}</p>
		</div>
	{/if}

	{#if step === 'station'}
		<div class="space-y-4">
			<div>
				<label class="label" for="station-search">Select or search station</label>
				<input id="station-search" type="text" bind:value={selectedStation} placeholder="Type station name or address..." class="input" />
			</div>
			{#if selectedStation && filteredStations.length > 0}
				<div class="space-y-2">
					{#each filteredStations as station}
						<button onclick={() => { selectedStation = station.id; handleStepChange('fuel'); }} class="w-full rounded-lg border border-gray-200 p-3 text-left hover:bg-gray-50">
							<p class="font-medium text-gray-900">{station.name}</p>
							<p class="text-sm text-gray-600">{station.address}</p>
						</button>
					{/each}
				</div>
			{:else if !selectedStation}
				<p class="text-sm text-gray-600">Start typing to search stations...</p>
			{/if}
		</div>
	{/if}

	{#if step === 'fuel'}
		<div class="space-y-4">
			<p class="text-sm text-gray-600">Station: <span class="font-medium text-gray-900">{stations.find((s) => s.id === selectedStation)?.name}</span></p>
			<div class="grid gap-3 sm:grid-cols-2">
				{#each fuelTypes as fuel}
					<button onclick={() => { selectedFuelType = fuel.id; handleStepChange('price'); }} class="rounded-lg border-2 border-gray-200 p-4 text-left transition-colors hover:border-sky-500 hover:bg-sky-50">
						<p class="font-medium text-gray-900">{fuel.name}</p>
					</button>
				{/each}
			</div>
		</div>
	{/if}

	{#if step === 'price'}
		<div class="space-y-4">
			<p class="text-sm text-gray-600">
				<span class="font-medium text-gray-900">{stations.find((s) => s.id === selectedStation)?.name}</span>
				· <span class="font-medium text-gray-900">{fuelTypes.find((f) => f.id === selectedFuelType)?.name}</span>
			</p>
			<div>
				<label class="label" for="price-pence">Price in pence (e.g. 158.9)</label>
				<input id="price-pence" type="number" bind:value={pricePence} placeholder="158.9" min="1" max="100000" step="0.1" class="input" />
				{#if pricePence}
					<p class="mt-2 text-sm text-gray-600">= {formatPrice(pricePence)}</p>
				{/if}
			</div>
			<div>
				<label class="label" for="observed-date">When did you see this price?</label>
				<input id="observed-date" type="date" bind:value={observedDate} max={new Date().toISOString().split('T')[0]} class="input" />
			</div>
		</div>
	{/if}

	{#if step === 'confirm'}
		<div class="rounded-lg bg-gray-50 p-4 space-y-2 text-sm">
			<h3 class="font-semibold text-gray-900 mb-3">Review your submission</h3>
			<div class="flex justify-between">
				<span class="text-gray-600">Station:</span>
				<span class="font-medium text-gray-900">{stations.find((s) => s.id === selectedStation)?.name}</span>
			</div>
			<div class="flex justify-between">
				<span class="text-gray-600">Fuel Type:</span>
				<span class="font-medium text-gray-900">{fuelTypes.find((f) => f.id === selectedFuelType)?.name}</span>
			</div>
			<div class="flex justify-between">
				<span class="text-gray-600">Price:</span>
				<span class="font-semibold text-gray-900">{formatPrice(pricePence)}</span>
			</div>
			<div class="flex justify-between">
				<span class="text-gray-600">Observed:</span>
				<span class="font-medium text-gray-900">{new Date(observedDate + 'T00:00:00').toLocaleDateString()}</span>
			</div>
		</div>
	{/if}

	<div class="flex gap-2">
		{#if step !== 'station'}
			<button onclick={() => { if (step === 'fuel') handleStepChange('station'); else if (step === 'price') handleStepChange('fuel'); else if (step === 'confirm') handleStepChange('price'); }} class="btn btn-secondary flex-1">Back</button>
		{/if}
		{#if step !== 'confirm'}
			<button onclick={() => { if (step === 'station') handleStepChange('fuel'); else if (step === 'fuel') handleStepChange('price'); else if (step === 'price') handleStepChange('confirm'); }} disabled={step === 'station' && !selectedStation} class="btn btn-primary flex-1">Next</button>
		{:else}
			<button onclick={handleSubmit} disabled={isLoading} class="btn btn-primary flex-1">{isLoading ? 'Submitting...' : 'Submit Price'}</button>
		{/if}
	</div>
</div>
