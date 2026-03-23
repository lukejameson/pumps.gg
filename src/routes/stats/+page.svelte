<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import PriceHistoryChart from '$lib/components/charts/PriceHistoryChart.svelte';
	import StationComparisonChart from '$lib/components/charts/StationComparisonChart.svelte';

	interface Station { id: string; name: string; }
	interface FuelType { id: string; name: string; category: string; abbreviation: string; }
	interface HistoryRow {
		date: string; stationId: string; stationName: string; fuelTypeId: string; fuelTypeName: string;
		avgPrice: number; minPrice: number; maxPrice: number; observationCount: number;
	}
	interface StationAvg { stationId: string; stationName: string; fuelTypeId: string; fuelTypeName: string; avgPrice: number; }
	interface PageData {
		allStations: Station[];
		allFuelTypes: FuelType[];
		history: HistoryRow[];
		stationAverages: StationAvg[];
		filters: { stationId: string | null; fuelTypeId: string | null; days: number };
	}

	let { data }: { data: PageData } = $props();

	let selectedStation = $state(data.filters.stationId ?? '');
	let selectedFuelType = $state(data.filters.fuelTypeId ?? '');
	let selectedRange = $state(String(data.filters.days));

	const categoryOrder = ['petrol', 'diesel', 'bio'];

	let orderedFuelTypes = $derived(
		categoryOrder.flatMap((cat) =>
			data.allFuelTypes.filter((f) => f.category === cat)
		).concat(data.allFuelTypes.filter((f) => !categoryOrder.includes(f.category)))
	);

	function applyFilters() {
		const params = new URLSearchParams();
		if (selectedStation) params.set('stationId', selectedStation);
		if (selectedFuelType) params.set('fuelTypeId', selectedFuelType);
		params.set('range', selectedRange);
		goto(`/stats?${params}`);
	}

	// History chart: one line per fuel type, averaging across stations per day
	let historyDatasets = $derived.by(() => {
		// Map: fuelTypeId → { fuelTypeName, Map<date, { sum, count }> }
		const fuelMap = new Map<string, { fuelTypeName: string; byDate: Map<string, { sum: number; count: number }> }>();
		for (const row of data.history) {
			if (!fuelMap.has(row.fuelTypeId)) {
				fuelMap.set(row.fuelTypeId, { fuelTypeName: row.fuelTypeName, byDate: new Map() });
			}
			const entry = fuelMap.get(row.fuelTypeId)!;
			const existing = entry.byDate.get(row.date);
			if (existing) {
				existing.sum += row.avgPrice;
				existing.count += 1;
			} else {
				entry.byDate.set(row.date, { sum: row.avgPrice, count: 1 });
			}
		}
		return Array.from(fuelMap.values()).map(({ fuelTypeName, byDate }) => ({
			fuelTypeName,
			points: Array.from(byDate.entries())
				.sort(([a], [b]) => a.localeCompare(b))
				.map(([date, { sum, count }]) => ({ date, avgPrice: Math.round((sum / count) * 10) / 10 }))
		}));
	});

	// Station comparison chart: all fuel types, grouped by station
	let comparisonDatasets = $derived.by(() => {
		// Get unique fuel types present in stationAverages
		const ftIds = [...new Set(data.stationAverages.map((s) => s.fuelTypeId))];
		// Sort fuel types by category order
		const orderedFtIds = orderedFuelTypes.map((f) => f.id).filter((id) => ftIds.includes(id));

		return orderedFtIds.map((ftId) => {
			const rows = data.stationAverages
				.filter((s) => s.fuelTypeId === ftId)
				.sort((a, b) => a.stationName.localeCompare(b.stationName));
			return {
				fuelTypeName: data.allFuelTypes.find((f) => f.id === ftId)?.name ?? ftId,
				stations: rows.map((r) => ({ stationName: r.stationName, avgPrice: r.avgPrice }))
			};
		});
	});

	// All station names for comparison chart x-axis
	let comparisonStationNames = $derived(
		[...new Set(data.stationAverages.map((s) => s.stationName))].sort()
	);

	// CSV export
	function exportCsv() {
		const header = 'Observed Date,Station,Fuel Type,Avg Price (p),Min Price (p),Max Price (p),Observations\n';
		const rows = data.history.map((r) =>
			`${r.date},${r.stationName},${r.fuelTypeName},${r.avgPrice.toFixed(1)},${r.minPrice.toFixed(1)},${r.maxPrice.toFixed(1)},${r.observationCount}`
		);
		const blob = new Blob([header + rows.join('\n')], { type: 'text/csv' });
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = `fuel-prices-${new Date().toISOString().slice(0, 10)}.csv`;
		a.click();
	}

	function formatPrice(p: number) {
		return `${Math.round(p * 10) / 10}p`;
	}
</script>

<div class="min-h-screen bg-gray-50">
	<div class="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
		<div class="mb-6 flex items-start justify-between gap-4">
			<div>
				<h1 class="text-2xl font-bold text-gray-900 sm:text-3xl">Price Statistics</h1>
				<p class="mt-1 text-sm text-gray-600">Historical fuel price trends and comparisons</p>
			</div>
			<button onclick={exportCsv} class="btn btn-secondary text-sm shrink-0">Export CSV</button>
		</div>

		<!-- Filters -->
		<div class="mb-6 rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
			<div class="flex flex-wrap gap-3">
				<div class="flex flex-col gap-1">
					<label class="text-xs font-medium text-gray-600">Station</label>
					<select bind:value={selectedStation} class="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500">
						<option value="">All stations</option>
						{#each data.allStations as s (s.id)}
							<option value={s.id}>{s.name}</option>
						{/each}
					</select>
				</div>
				<div class="flex flex-col gap-1">
					<label class="text-xs font-medium text-gray-600">Fuel type</label>
					<select bind:value={selectedFuelType} class="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500">
						<option value="">All fuel types</option>
						{#each orderedFuelTypes as f (f.id)}
							<option value={f.id}>{f.name}</option>
						{/each}
					</select>
				</div>
				<div class="flex flex-col gap-1">
					<label class="text-xs font-medium text-gray-600">Time range</label>
					<select bind:value={selectedRange} class="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500">
						<option value="7">Last 7 days</option>
						<option value="30">Last 30 days</option>
						<option value="90">Last 90 days</option>
						<option value="180">Last 6 months</option>
						<option value="365">Last year</option>
					</select>
				</div>
				<div class="flex flex-col justify-end">
					<button onclick={applyFilters} class="btn btn-primary text-sm">Apply</button>
				</div>
			</div>
		</div>

		{#if data.history.length === 0}
			<div class="rounded-lg bg-white p-12 text-center border border-gray-200">
				<p class="text-gray-500">No price data available for the selected filters.</p>
				<p class="mt-1 text-sm text-gray-400">Try adjusting your filters or widening the date range.</p>
			</div>
		{:else}
			<!-- Charts -->
			<div class="mb-6 grid gap-6 lg:grid-cols-2">
				<div class="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
					<h2 class="mb-3 text-sm font-semibold text-gray-700">Price History Over Time</h2>
					<div class="h-64">
						<PriceHistoryChart datasets={historyDatasets} title="" />
					</div>
				</div>
				<div class="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
					<h2 class="mb-3 text-sm font-semibold text-gray-700">Average Price by Station</h2>
					<div class="h-64">
						{#if comparisonDatasets.length > 0 && comparisonStationNames.length > 0}
							<StationComparisonChart datasets={comparisonDatasets} stationNames={comparisonStationNames} />
						{:else}
							<p class="text-sm text-gray-400 mt-4 text-center">No data available</p>
						{/if}
					</div>
				</div>
			</div>

			<!-- Data table -->
			<div class="rounded-lg border border-gray-200 bg-white shadow-sm overflow-hidden">
				<div class="border-b border-gray-200 px-4 py-3 flex items-center justify-between">
					<h2 class="text-sm font-semibold text-gray-700">Historical Data</h2>
					<span class="text-xs text-gray-400">{data.history.length} records</span>
				</div>
				<div class="overflow-x-auto">
					<table class="w-full text-sm">
						<thead>
							<tr class="border-b border-gray-100 bg-gray-50">
								<th class="px-4 py-2.5 text-left text-xs font-semibold text-gray-600">Observed Date</th>
								<th class="px-4 py-2.5 text-left text-xs font-semibold text-gray-600">Station</th>
								<th class="px-4 py-2.5 text-left text-xs font-semibold text-gray-600">Fuel Type</th>
								<th class="px-4 py-2.5 text-right text-xs font-semibold text-gray-600">Avg Price</th>
								<th class="px-4 py-2.5 text-right text-xs font-semibold text-gray-600">Min</th>
								<th class="px-4 py-2.5 text-right text-xs font-semibold text-gray-600">Max</th>
								<th class="px-4 py-2.5 text-right text-xs font-semibold text-gray-600">Observations</th>
							</tr>
						</thead>
						<tbody>
							{#each data.history as row, i (i)}
								<tr class="border-b border-gray-50 hover:bg-gray-50 transition-colors">
									<td class="px-4 py-2.5 text-gray-800">{row.date}</td>
									<td class="px-4 py-2.5 text-gray-700">{row.stationName}</td>
									<td class="px-4 py-2.5 text-gray-700">{row.fuelTypeName}</td>
									<td class="px-4 py-2.5 text-right font-semibold text-gray-900">{formatPrice(row.avgPrice)}</td>
									<td class="px-4 py-2.5 text-right text-green-700">{formatPrice(row.minPrice)}</td>
									<td class="px-4 py-2.5 text-right text-red-700">{formatPrice(row.maxPrice)}</td>
									<td class="px-4 py-2.5 text-right text-gray-500">{row.observationCount}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</div>
		{/if}
	</div>
</div>
