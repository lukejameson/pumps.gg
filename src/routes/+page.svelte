<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import PriceTrendBadge from '$lib/components/PriceTrendBadge.svelte';

	interface Price {
		id: string;
		fuelTypeId: string;
		pricePence: number;
		fuelTypeName: string;
		submittedAt: string;
	}

	interface Station {
		id: string;
		name: string;
		address: string;
		prices: Price[];
		groupId?: string | null;
		groupName?: string | null;
		stationTypeId?: string | null;
		stationTypeName?: string | null;
		stationTypeSlug?: string | null;
	}

	interface StationGroup {
		id: string;
		name: string;
		description?: string;
		stations: Station[];
	}

	interface FuelType {
		id: string;
		name: string;
		abbreviation: string;
	}

	interface StationType {
		id: string;
		name: string;
		slug: string;
		displayOrder: number;
		fuelTypes?: FuelType[];
	}

	interface PageData {
		stations: Station[];
		fuelTypes: FuelType[];
		groups: StationGroup[];
		stationTypes: StationType[];
		user?: { id: string; email: string; role: string } | null;
		trendsMap: Record<string, Record<string, { percentChange: number | null; direction: string }>>;
	}

	let { data }: { data: PageData } = $props();
	let searchQuery = $state('');

	const isAdmin = $derived(data.user?.role === 'admin');


	// Quick-add form state
	let quickAddStation = $state<string | null>(null);
	let quickFuelTypeId = $state('');
	let quickPricePence = $state<number | ''>('');
	let quickLoading = $state(false);
	let quickError = $state('');

	// Bulk edit state
	let bulkMode = $state(false);
	// Map key: `${stationId}__${fuelTypeId}` → value string
	let bulkValues = $state<Record<string, string>>({});
	let bulkSaving = $state(false);
	let bulkError = $state('');
	let bulkSaved = $state(0);

	let sortFuelId = $state<string>('');
	let sortDir = $state<'asc' | 'desc'>('asc');

	// Effective sort fuel ID: use selected or fall back to first fuel type immediately
	let activeSortFuelId = $derived(sortFuelId || orderedFuelTypes[0]?.id || '');

	function toggleSort(fuelId: string) {
		if (sortFuelId === fuelId) {
			sortDir = sortDir === 'asc' ? 'desc' : 'asc';
		} else {
			sortFuelId = fuelId;
			sortDir = 'asc';
		}
	}

	function priceValue(station: Station, fuelTypeId: string): number {
		const match = station.prices.find((p) => p.fuelTypeId === fuelTypeId);
		return match ? Number(match.pricePence) : Infinity;
	}

	const categoryOrder = ['petrol', 'diesel', 'bio'];

	function fuelColors(category: string) {
		switch (category) {
			case 'petrol': return { badge: 'bg-green-100 text-green-900', dot: 'bg-green-500', header: 'text-green-800', input: 'border-green-300 focus:border-green-500 focus:ring-green-500' };
			case 'diesel': return { badge: 'bg-gray-900 text-white', dot: 'bg-gray-900', header: 'text-gray-900', input: 'border-gray-400 focus:border-gray-600 focus:ring-gray-600' };
			case 'bio':    return { badge: 'bg-orange-100 text-orange-900', dot: 'bg-orange-500', header: 'text-orange-800', input: 'border-orange-300 focus:border-orange-500 focus:ring-orange-500' };
			default:       return { badge: 'bg-sky-100 text-sky-900', dot: 'bg-sky-500', header: 'text-sky-800', input: 'border-sky-300 focus:border-sky-500 focus:ring-sky-500' };
		}
	}

	// Price gradient: green (cheapest) -> yellow -> red (most expensive)
	function priceGradientColor(pricePence: number, minPrice: number, maxPrice: number): string {
		if (pricePence === Infinity || minPrice === maxPrice) {
			return 'bg-gray-100 text-gray-700';
		}
		// Normalize price to 0-1 range (0 = cheapest, 1 = most expensive)
		const ratio = (pricePence - minPrice) / (maxPrice - minPrice);
		// Interpolate colors
		let r: number, g: number, b: number;
		if (ratio < 0.5) {
			// Green to Yellow (0 to 0.5)
			const t = ratio * 2;
			r = Math.round(34 + (250 - 34) * t);
			g = Math.round(197 + (204 - 197) * t);
			b = Math.round(94 + (21 - 94) * t);
		} else {
			// Yellow to Red (0.5 to 1)
			const t = (ratio - 0.5) * 2;
			r = Math.round(250 + (239 - 250) * t);
			g = Math.round(204 + (68 - 204) * t);
			b = Math.round(21 + (68 - 21) * t);
		}
		return `background-color: rgba(${r}, ${g}, ${b}, 0.50); color: rgb(20, 24, 35);`;
	}

	// Calculate min/max prices for the currently sorted fuel type across all stations
	let priceRanges = $derived.by(() => {
		const ranges = new Map<string, { min: number; max: number }>();
		for (const fuel of data.fuelTypes) {
			let minPrice = Infinity;
			let maxPrice = -Infinity;
			for (const station of data.stations) {
				const price = priceValue(station, fuel.id);
				if (price !== Infinity) {
					minPrice = Math.min(minPrice, price);
					maxPrice = Math.max(maxPrice, price);
				}
			}
			ranges.set(fuel.id, {
				min: minPrice === Infinity ? 0 : minPrice,
				max: maxPrice === -Infinity ? 0 : maxPrice
			});
		}
		return ranges;
	});

	// Keep priceRange for sort-column reference (used by displayStations ordering)
	let priceRange = $derived.by(() => {
		return priceRanges.get(activeSortFuelId) ?? { min: 0, max: 0 };
	});

	function fuelSortKey(name: string): number {
		const match = name.match(/(\d+)/);
		return match ? parseInt(match[1]) : 0;
	}

	let orderedFuelTypes = $derived(
		categoryOrder.flatMap((cat) =>
			data.fuelTypes
				.filter((f) => (f as any).category === cat)
				.sort((a, b) => fuelSortKey(a.name) - fuelSortKey(b.name))
		)
	);

	// Sorted + filtered stations, then split by type
	let displayStations = $derived.by(() => {
		const items = data.stations.filter((station) => {
			if (!searchQuery) return true;
			const q = searchQuery.toLowerCase();
			return (
				station.name.toLowerCase().includes(q) ||
				station.address.toLowerCase().includes(q) ||
				(station.groupName?.toLowerCase().includes(q) ?? false)
			);
		});

		if (activeSortFuelId) {
			items.sort((a, b) => {
				const aPrice = priceValue(a, activeSortFuelId);
				const bPrice = priceValue(b, activeSortFuelId);
				if (aPrice === Infinity && bPrice === Infinity) return 0;
				if (aPrice === Infinity) return 1;
				if (bPrice === Infinity) return -1;
				return sortDir === 'asc' ? aPrice - bPrice : bPrice - aPrice;
			});
		}

		return items;
	});

	// Helper: get fuel types for a station type (fallback to all fuel types if none assigned)
	function fuelTypesForStationType(typeId: string | undefined): FuelType[] {
		if (!typeId) return orderedFuelTypes;
		const st = data.stationTypes?.find(t => t.id === typeId);
		if (st?.fuelTypes && st.fuelTypes.length > 0) return st.fuelTypes;
		return orderedFuelTypes;
	}

	let stationsByType = $derived.by(() => {
		const grouped = new Map<string, { id: string; name: string; slug: string; displayOrder: number; stations: Station[]; fuelTypes: FuelType[] }>();
		// Add a bucket for untyped stations (use all fuel types)
		grouped.set('__none__', { id: '__none__', name: 'Land', slug: 'land', displayOrder: -1, stations: [], fuelTypes: orderedFuelTypes });
		for (const st of (data.stationTypes ?? [])) {
			grouped.set(st.id, { id: st.id, name: st.name, slug: st.slug, displayOrder: st.displayOrder, stations: [], fuelTypes: st.fuelTypes ?? orderedFuelTypes });
		}
		for (const station of displayStations) {
			const key = station.stationTypeId ?? '__none__';
			if (!grouped.has(key)) {
				grouped.set(key, { id: key, name: station.stationTypeName ?? 'Unknown', slug: station.stationTypeSlug ?? 'unknown', displayOrder: 999, stations: [], fuelTypes: orderedFuelTypes });
			}
			grouped.get(key)!.stations.push(station);
		}
		return [...grouped.values()]
			.filter(g => g.stations.length > 0)
			.sort((a, b) => a.displayOrder - b.displayOrder);
	});

	function latestPriceForFuel(station: Station, fuelTypeId: string): string {
		const match = station.prices.find((p) => p.fuelTypeId === fuelTypeId);
		if (!match) return '-';
		return `${Math.round(Number(match.pricePence) * 10) / 10}p`;
	}

	function bulkKey(stationId: string, fuelTypeId: string) {
		return `${stationId}__${fuelTypeId}`;
	}

	function enterBulkMode() {
		// Pre-fill existing prices
		const vals: Record<string, string> = {};
		for (const station of data.stations) {
			for (const fuel of orderedFuelTypes) {
				const match = station.prices.find((p) => p.fuelTypeId === fuel.id);
				vals[bulkKey(station.id, fuel.id)] = match ? String(Math.round(Number(match.pricePence) * 10) / 10) : '';
			}
		}
		bulkValues = vals;
		bulkMode = true;
		bulkError = '';
		bulkSaved = 0;
		quickAddStation = null;
	}

	function exitBulkMode() {
		bulkMode = false;
		bulkValues = {};
		bulkError = '';
	}

	// Which cells are dirty (changed from the original)
	function isDirty(stationId: string, fuelTypeId: string): boolean {
		const key = bulkKey(stationId, fuelTypeId);
		const val = bulkValues[key];
		if (!val) return false;
		const station = data.stations.find((s) => s.id === stationId);
		const match = station?.prices.find((p) => p.fuelTypeId === fuelTypeId);
		const original = match ? String(Math.round(Number(match.pricePence) * 10) / 10) : '';
		return val !== original;
	}

	async function saveBulk() {
		bulkSaving = true;
		bulkError = '';
		bulkSaved = 0;

		const submissions: { stationId: string; fuelTypeId: string; pricePence: number }[] = [];

		for (const station of displayStations) {
			for (const fuel of orderedFuelTypes) {
				if (!isDirty(station.id, fuel.id)) continue;
				const raw = bulkValues[bulkKey(station.id, fuel.id)];
				const val = parseFloat(raw);
				if (!isNaN(val) && val > 0) {
					submissions.push({ stationId: station.id, fuelTypeId: fuel.id, pricePence: val });
				}
			}
		}

		if (submissions.length === 0) {
			exitBulkMode();
			return;
		}

		const observedAt = new Date(Date.now() - 5000).toISOString();
		let errors = 0;

		await Promise.all(
			submissions.map(async ({ stationId, fuelTypeId, pricePence }) => {
				const res = await fetch('/api/prices', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ stationId, fuelTypeId, pricePence, observedAt })
				});
				if (res.ok) bulkSaved++;
				else errors++;
			})
		);

		bulkSaving = false;
		if (errors > 0) bulkError = `${errors} price(s) failed to save.`;
		else {
			exitBulkMode();
			await invalidateAll();
		}
	}

	function typeGroupColors(index: number) {
		const styles = [
			{ border: 'border-blue-200', theadBg: 'bg-blue-50', theadBorder: 'border-blue-100', cardBorder: 'border-blue-200', cardHeaderBg: 'bg-blue-50', cardHeaderBorder: 'border-blue-100', btnBorder: 'border-blue-200', badgeBg: 'bg-blue-100', badgeText: 'text-blue-800' },
			{ border: 'border-gray-300', theadBg: 'bg-gray-100', theadBorder: 'border-gray-200', cardBorder: 'border-gray-300', cardHeaderBg: 'bg-gray-100', cardHeaderBorder: 'border-gray-200', btnBorder: 'border-gray-300', badgeBg: 'bg-gray-100', badgeText: 'text-gray-700' },
		];
		return styles[index % styles.length];
	}

	function openQuickAdd(stationId: string) {
		quickAddStation = stationId;
		quickFuelTypeId = orderedFuelTypes[0]?.id ?? '';
		quickPricePence = '';
		quickError = '';
	}

	function closeQuickAdd() {
		quickAddStation = null;
		quickError = '';
	}

	async function submitQuickAdd() {
		if (!quickFuelTypeId || !quickPricePence) {
			quickError = 'Select a fuel type and enter a price';
			return;
		}
		quickLoading = true;
		quickError = '';
		try {
			const res = await fetch('/api/prices', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					stationId: quickAddStation,
					fuelTypeId: quickFuelTypeId,
					pricePence: Number(quickPricePence),
					observedAt: new Date(Date.now() - 5000).toISOString()
				})
			});
			const body = await res.json();
			if (!res.ok) { quickError = body.error || 'Failed to submit'; return; }
			closeQuickAdd();
			await invalidateAll();
		} catch {
			quickError = 'An error occurred';
		} finally {
			quickLoading = false;
		}
	}
</script>

<div class="min-h-screen bg-gray-50">
	<div class="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
		<div class="mb-6 flex items-start justify-between gap-4">
			<div>
				<h1 class="text-2xl font-bold text-gray-900 sm:text-4xl">Find Fuel Prices</h1>
				<p class="mt-1 text-sm text-gray-600 sm:mt-2 sm:text-base">Browse real-time fuel prices across Guernsey</p>
			</div>
			<div class="flex shrink-0 items-center gap-2">
				{#if isAdmin}
					{#if bulkMode}
						<span class="hidden text-xs text-gray-500 sm:inline">{Object.values(bulkValues).filter(Boolean).length} cells filled</span>
						<button onclick={exitBulkMode} class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
						<button onclick={saveBulk} disabled={bulkSaving} class="rounded-md bg-amber-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-600 disabled:opacity-50">
							{bulkSaving ? 'Saving…' : 'Save All'}
						</button>
					{:else}
						<button onclick={enterBulkMode} class="rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-700 hover:bg-amber-100">
							Bulk Edit
						</button>
					{/if}
				{/if}
				{#if data.user && !bulkMode}
					<a href="/submit" class="btn btn-primary text-sm">Submit Price</a>
				{/if}
			</div>
		</div>

		{#if bulkError}
			<div class="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{bulkError}</div>
		{/if}

		{#if !bulkMode}
			<div class="mb-6">
				<input type="text" placeholder="Search stations..." bind:value={searchQuery} class="input w-full sm:max-w-md" />
			</div>
		{:else}
			<div class="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
				<strong>Bulk edit mode</strong> — Tab between cells to move quickly. Only changed cells will be submitted. Press <kbd class="rounded border border-amber-300 bg-white px-1">Save All</kbd> when done.
			</div>
		{/if}

		{#if stationsByType.length === 0}
			<div class="rounded-lg bg-white p-8 text-center">
				<p class="text-gray-600">No stations found. Check back soon!</p>
			</div>
		{:else}
			{@const landGroup = stationsByType[0]}
			{@const landFuelTypes = landGroup?.fuelTypes ?? orderedFuelTypes}
			<!-- Mobile: card list (hidden in bulk mode — use desktop table) -->
			{#if !bulkMode}
				<div class="space-y-3 sm:hidden">
					{#each landGroup?.stations ?? [] as station (station.id)}
						{@const stationPrices = landFuelTypes.filter(f => latestPriceForFuel(station, f.id) !== '-')}
						<div class="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
							<div class="flex items-center justify-between border-b border-gray-200 bg-gray-50 px-4 py-3">
								<div>
									<div class="flex items-center gap-2 flex-wrap">
										<a href={`/station/${station.id}`} class="font-semibold text-sky-600 hover:text-sky-700 leading-tight">{station.name}</a>
										{#if station.groupName}
											<span class="inline-flex items-center rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-700">{station.groupName}</span>
										{/if}
									</div>
									<p class="text-xs text-gray-500">{station.address}</p>
								</div>
								{#if data.user}
									<button
										onclick={() => quickAddStation === station.id ? closeQuickAdd() : openQuickAdd(station.id)}
										class="ml-3 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-400 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-600 transition-colors"
										title="Add price"
									>
										<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
											<path fill-rule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clip-rule="evenodd" />
										</svg>
									</button>
								{/if}
							</div>
							{#if stationPrices.length === 0}
								<p class="px-4 py-3 text-sm text-gray-400 italic">No prices reported yet</p>
							{:else}
								{#each stationPrices as fuel, i (fuel.id)}
									{@const colors = fuelColors((fuel as any).category)}
									{@const stationPrice = priceValue(station, fuel.id)}
									{@const fuelRange = priceRanges.get(fuel.id) ?? { min: 0, max: 0 }}
									{@const priceStyle = stationPrice !== Infinity ? priceGradientColor(stationPrice, fuelRange.min, fuelRange.max) : ''}
									{@const trend = data.trendsMap[station.id]?.[fuel.id]}
									<div class="flex items-center justify-between px-4 py-2.5 {i < stationPrices.length - 1 ? 'border-b border-gray-100' : ''}">
										<div class="flex items-center gap-2">
											<span class="h-2 w-2 rounded-full {colors.dot}"></span>
											<span class="text-sm text-gray-700">{fuel.name}</span>
										</div>
										<div class="flex items-center gap-1.5">
											<span class="rounded-md px-2.5 py-1 text-sm font-semibold" style={priceStyle}>{latestPriceForFuel(station, fuel.id)}</span>
											<span class="w-10 inline-flex items-center">
												{#if trend}
													<PriceTrendBadge percentChange={trend.percentChange} direction={trend.direction as 'up' | 'down' | 'same' | 'new'} />
												{/if}
											</span>
										</div>
									</div>
								{/each}
							{/if}
							{#if quickAddStation === station.id}
								<div class="border-t border-sky-200 bg-sky-50 px-4 py-3">
									<div class="flex flex-col gap-2">
										<div class="flex gap-2">
											<select bind:value={quickFuelTypeId} class="flex-1 rounded-md border border-gray-300 bg-white px-2 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500">
												{#each landFuelTypes as fuel (fuel.id)}<option value={fuel.id}>{fuel.name}</option>{/each}
											</select>
											<div class="flex items-center rounded-md border border-gray-300 bg-white focus-within:border-sky-500 focus-within:ring-1 focus-within:ring-sky-500">
												<input type="number" bind:value={quickPricePence} placeholder="158.9" min="1" max="100000" step="0.1" class="w-24 bg-transparent px-2 py-2 text-sm focus:outline-none" />
												<span class="rounded-r-md border-l border-gray-200 bg-gray-50 px-2 py-2 text-xs text-gray-500">p</span>
											</div>
										</div>
										{#if quickError}<p class="text-xs text-red-600">{quickError}</p>{/if}
										<div class="flex gap-2">
											<button onclick={closeQuickAdd} class="flex-1 rounded-md border border-gray-300 bg-white py-2 text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
											<button onclick={submitQuickAdd} disabled={quickLoading} class="flex-1 rounded-md bg-sky-500 py-2 text-sm font-medium text-white hover:bg-sky-600 disabled:opacity-50">{quickLoading ? 'Saving…' : 'Save'}</button>
										</div>
									</div>
								</div>
							{/if}
						</div>
					{/each}
				</div>
			{/if}

			<!-- Desktop table (also shown on mobile in bulk mode) -->
			<div class="{bulkMode ? 'block' : 'hidden sm:block'} overflow-x-auto rounded-lg border {bulkMode ? 'border-amber-300' : 'border-gray-200'} bg-white shadow-sm">
				<table class={landFuelTypes.length <= 2 ? 'w-auto' : 'w-full'}>
					<thead>
						<tr class="border-b border-gray-200 {bulkMode ? 'bg-amber-50' : 'bg-gray-50'}">
							<th class="px-4 py-3 text-left text-sm font-semibold text-gray-900 w-[240px]">Station</th>
							{#each landFuelTypes as fuel (fuel.id)}
								{@const colors = fuelColors((fuel as any).category)}
								{@const active = sortFuelId === fuel.id}
								<th class="px-3 py-3 text-center text-sm font-semibold">
									{#if bulkMode}
										<span class="{colors.header}">{fuel.name}</span>
									{:else}
										<button onclick={() => toggleSort(fuel.id)} class="inline-flex items-center gap-1 {colors.header} hover:opacity-75 transition-opacity">
											{fuel.name}
											<span class="text-xs opacity-60">{active ? (sortDir === 'asc' ? '↑' : '↓') : '↕'}</span>
										</button>
									{/if}
								</th>
							{/each}
							{#if data.user && !bulkMode}
								<th class="px-4 py-3"></th>
							{/if}
						</tr>
					</thead>
					<tbody>
						{#each stationsByType[0]?.stations ?? [] as station, si (station.id)}
							<tr class="border-b border-gray-100 {bulkMode ? '' : 'hover:bg-gray-50 transition-colors'}">
								<td class="px-4 py-3">
									{#if bulkMode}
										<span class="font-medium text-gray-900 text-sm">{station.name}</span>
									{:else}
										<div class="flex items-center gap-2 flex-wrap">
											<a href={`/station/${station.id}`} class="font-medium text-sky-600 hover:text-sky-700">{station.name}</a>
											{#if station.groupName}
												<span class="inline-flex items-center rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-700">{station.groupName}</span>
											{/if}
										</div>
										<p class="text-xs text-gray-500">{station.address}</p>
									{/if}
								</td>
								{#each landFuelTypes as fuel, fi (fuel.id)}
									{@const key = bulkKey(station.id, fuel.id)}
									{@const dirty = bulkMode && isDirty(station.id, fuel.id)}
									<td class="px-3 py-2 text-center">
										{#if bulkMode}
											<input
												type="number"
												step="0.1"
												min="1"
												max="100000"
												placeholder="—"
												bind:value={bulkValues[key]}
												tabindex={si * orderedFuelTypes.length + fi + 1}
												class="w-20 rounded border px-2 py-1 text-center text-sm focus:outline-none focus:ring-1 {dirty ? 'border-amber-400 bg-amber-50 font-semibold focus:ring-amber-400' : 'border-gray-300 bg-white focus:ring-gray-400'}"
											/>
										{:else}
											{@const price = latestPriceForFuel(station, fuel.id)}
											{@const rawPrice = priceValue(station, fuel.id)}
											{@const fuelRange = priceRanges.get(fuel.id) ?? { min: 0, max: 0 }}
											{@const priceStyle = rawPrice !== Infinity ? priceGradientColor(rawPrice, fuelRange.min, fuelRange.max) : ''}
											{@const trend = data.trendsMap[station.id]?.[fuel.id]}
										{#if price === '-'}
											<span class="text-gray-400">—</span>
										{:else}
											<div class="inline-flex items-center gap-1 justify-center">
												<span class="inline-block rounded-lg px-3 py-1 font-semibold text-sm" style={priceStyle}>{price}</span>
												<span class="w-10 inline-flex items-center">
													{#if trend}
														<PriceTrendBadge percentChange={trend.percentChange} direction={trend.direction as 'up' | 'down' | 'same' | 'new'} />
													{/if}
												</span>
											</div>
										{/if}
										{/if}
									</td>
								{/each}
								{#if data.user && !bulkMode}
									<td class="px-4 py-3 text-right">
										<button
											onclick={() => quickAddStation === station.id ? closeQuickAdd() : openQuickAdd(station.id)}
											class="flex h-7 w-7 items-center justify-center rounded-full text-gray-400 hover:bg-sky-100 hover:text-sky-600 transition-colors"
											title="Add price"
										>
											<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
												<path fill-rule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clip-rule="evenodd" />
											</svg>
										</button>
									</td>
								{/if}
							</tr>
							{#if !bulkMode && quickAddStation === station.id}
								<tr class="border-b border-sky-100 bg-sky-50/60">
									<td colspan={landFuelTypes.length + 2} class="px-6 py-3">
										<div class="flex items-center gap-3">
											<span class="text-xs font-medium text-sky-700 shrink-0">Quick add:</span>
											<select bind:value={quickFuelTypeId} class="rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500">
												{#each landFuelTypes as fuel (fuel.id)}<option value={fuel.id}>{fuel.name}</option>{/each}
											</select>
											<div class="flex items-center rounded-md border border-gray-300 bg-white focus-within:border-sky-500 focus-within:ring-1 focus-within:ring-sky-500">
												<input type="number" bind:value={quickPricePence} placeholder="158.9" min="1" max="100000" step="0.1" class="w-24 rounded-l-md bg-transparent px-2 py-1.5 text-sm focus:outline-none" />
												<span class="rounded-r-md border-l border-gray-200 bg-gray-50 px-2 py-1.5 text-xs text-gray-500">p</span>
											</div>
											{#if quickError}<span class="text-xs text-red-600">{quickError}</span>{/if}
											<div class="ml-auto flex items-center gap-2">
												<button onclick={closeQuickAdd} class="text-xs text-gray-500 hover:text-gray-700">Cancel</button>
												<button onclick={submitQuickAdd} disabled={quickLoading} class="rounded-md bg-sky-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-600 disabled:opacity-50">{quickLoading ? 'Saving…' : 'Save'}</button>
											</div>
										</div>
									</td>
								</tr>
							{/if}
						{/each}
					</tbody>
				</table>
			</div>
		{#each stationsByType.slice(1) as typeGroup, typeIdx (typeGroup.id)}
			{#if !bulkMode}
				{@const c = typeGroupColors(typeIdx)}
				<div class="mt-10">
				<h2 class="mb-3 text-xl font-bold text-gray-900 flex items-center gap-2">
					<span class="inline-flex items-center rounded-full {c.badgeBg} px-2.5 py-0.5 text-sm font-medium {c.badgeText}">{typeGroup.name}</span>
					{typeGroup.name} Fuel Stations
				</h2>

				<!-- Mobile -->
				<div class="space-y-3 sm:hidden">
					{#each typeGroup.stations as station (station.id)}
						{@const stationPrices = typeGroup.fuelTypes.filter(f => latestPriceForFuel(station, f.id) !== '-')}
						<div class="overflow-hidden rounded-lg border {c.border} bg-white shadow-sm">
							<div class="flex items-center justify-between border-b {c.headerBorder} {c.headerBg} px-4 py-3">
								<div>
									<div class="flex items-center gap-2 flex-wrap">
										<a href={`/station/${station.id}`} class="font-semibold text-sky-600 hover:text-sky-700 leading-tight">{station.name}</a>
										{#if station.groupName}
											<span class="inline-flex items-center rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-700">{station.groupName}</span>
										{/if}
									</div>
									<p class="text-xs text-gray-500">{station.address}</p>
								</div>
								{#if data.user}
									<button
										onclick={() => quickAddStation === station.id ? closeQuickAdd() : openQuickAdd(station.id)}
										class="ml-3 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-blue-200 bg-white text-gray-400 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-600 transition-colors"
										title="Add price"
									>
										<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
											<path fill-rule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clip-rule="evenodd" />
										</svg>
									</button>
								{/if}
							</div>
							{#if stationPrices.length === 0}
								<p class="px-4 py-3 text-sm text-gray-400 italic">No prices reported yet</p>
							{:else}
								{#each stationPrices as fuel, i (fuel.id)}
									{@const colors = fuelColors((fuel as any).category)}
									{@const stationPrice = priceValue(station, fuel.id)}
									{@const fuelRange = priceRanges.get(fuel.id) ?? { min: 0, max: 0 }}
									{@const priceStyle = stationPrice !== Infinity ? priceGradientColor(stationPrice, fuelRange.min, fuelRange.max) : ''}
									{@const trend = data.trendsMap[station.id]?.[fuel.id]}
									<div class="flex items-center justify-between px-4 py-2.5 {i < stationPrices.length - 1 ? 'border-b border-gray-100' : ''}">
										<div class="flex items-center gap-2">
											<span class="h-2 w-2 rounded-full {colors.dot}"></span>
											<span class="text-sm text-gray-700">{fuel.name}</span>
										</div>
										<div class="flex items-center gap-1.5">
											<span class="rounded-md px-2.5 py-1 text-sm font-semibold" style={priceStyle}>{latestPriceForFuel(station, fuel.id)}</span>
											<span class="w-10 inline-flex items-center">
												{#if trend}
													<PriceTrendBadge percentChange={trend.percentChange} direction={trend.direction as 'up' | 'down' | 'same' | 'new'} />
												{/if}
											</span>
										</div>
									</div>
								{/each}
							{/if}
							{#if quickAddStation === station.id}
								<div class="border-t border-sky-200 bg-sky-50 px-4 py-3">
									<div class="flex flex-col gap-2">
										<div class="flex gap-2">
											<select bind:value={quickFuelTypeId} class="flex-1 rounded-md border border-gray-300 bg-white px-2 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500">
												{#each typeGroup.fuelTypes as fuel (fuel.id)}<option value={fuel.id}>{fuel.name}</option>{/each}
											</select>
											<div class="flex items-center rounded-md border border-gray-300 bg-white focus-within:border-sky-500 focus-within:ring-1 focus-within:ring-sky-500">
												<input type="number" bind:value={quickPricePence} placeholder="158.9" min="1" max="100000" step="0.1" class="w-24 bg-transparent px-2 py-2 text-sm focus:outline-none" />
												<span class="rounded-r-md border-l border-gray-200 bg-gray-50 px-2 py-2 text-xs text-gray-500">p</span>
											</div>
										</div>
										{#if quickError}<p class="text-xs text-red-600">{quickError}</p>{/if}
										<div class="flex gap-2">
											<button onclick={closeQuickAdd} class="flex-1 rounded-md border border-gray-300 bg-white py-2 text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
											<button onclick={submitQuickAdd} disabled={quickLoading} class="flex-1 rounded-md bg-sky-500 py-2 text-sm font-medium text-white hover:bg-sky-600 disabled:opacity-50">{quickLoading ? 'Saving…' : 'Save'}</button>
										</div>
									</div>
								</div>
							{/if}
						</div>
					{/each}
				</div>

				<!-- Desktop -->
				<div class="hidden sm:block overflow-x-auto rounded-lg border {c.tableBorder} bg-white shadow-sm">
					<table class={typeGroup.fuelTypes.length <= 2 ? 'w-auto' : 'w-full'}>
						<thead>
							<tr class="border-b border-gray-200 {c.headerBg}">
								<th class="px-4 py-3 text-left text-sm font-semibold text-gray-900 w-[240px]">Station</th>
								{#each typeGroup.fuelTypes as fuel (fuel.id)}
									{@const colors = fuelColors((fuel as any).category)}
									{@const active = sortFuelId === fuel.id}
									<th class="px-3 py-3 text-center text-sm font-semibold">
										<button onclick={() => toggleSort(fuel.id)} class="inline-flex items-center gap-1 {colors.header} hover:opacity-75 transition-opacity">
											{fuel.name}
											<span class="text-xs opacity-60">{active ? (sortDir === 'asc' ? '↑' : '↓') : '↕'}</span>
										</button>
									</th>
								{/each}
								{#if data.user}
									<th class="px-4 py-3"></th>
								{/if}
							</tr>
						</thead>
						<tbody>
							{#each typeGroup.stations as station, si (station.id)}
								<tr class="border-b border-gray-100 hover:bg-gray-50 transition-colors">
									<td class="px-4 py-3">
										<div class="flex items-center gap-2 flex-wrap">
											<a href={`/station/${station.id}`} class="font-medium text-sky-600 hover:text-sky-700">{station.name}</a>
											{#if station.groupName}
												<span class="inline-flex items-center rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-700">{station.groupName}</span>
											{/if}
										</div>
										<p class="text-xs text-gray-500">{station.address}</p>
									</td>
									{#each typeGroup.fuelTypes as fuel (fuel.id)}
										{@const price = latestPriceForFuel(station, fuel.id)}
										{@const rawPrice = priceValue(station, fuel.id)}
										{@const fuelRange = priceRanges.get(fuel.id) ?? { min: 0, max: 0 }}
										{@const priceStyle = rawPrice !== Infinity ? priceGradientColor(rawPrice, fuelRange.min, fuelRange.max) : ''}
										{@const trend = data.trendsMap[station.id]?.[fuel.id]}
										<td class="px-3 py-2 text-center">
											{#if price === '-'}
												<span class="text-gray-400">—</span>
											{:else}
												<div class="inline-flex items-center gap-1 justify-center">
													<span class="inline-block rounded-lg px-3 py-1 font-semibold text-sm" style={priceStyle}>{price}</span>
													<span class="w-10 inline-flex items-center">
														{#if trend}
															<PriceTrendBadge percentChange={trend.percentChange} direction={trend.direction as 'up' | 'down' | 'same' | 'new'} />
														{/if}
													</span>
												</div>
											{/if}
										</td>
									{/each}
									{#if data.user}
										<td class="px-4 py-3 text-right">
											<button
												onclick={() => quickAddStation === station.id ? closeQuickAdd() : openQuickAdd(station.id)}
												class="flex h-7 w-7 items-center justify-center rounded-full text-gray-400 hover:bg-sky-100 hover:text-sky-600 transition-colors"
												title="Add price"
											>
												<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
													<path fill-rule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clip-rule="evenodd" />
												</svg>
											</button>
										</td>
									{/if}
								</tr>
								{#if quickAddStation === station.id}
									<tr class="border-b border-sky-100 bg-sky-50/60">
										<td colspan={typeGroup.fuelTypes.length + 2} class="px-6 py-3">
											<div class="flex items-center gap-3">
												<span class="text-xs font-medium text-sky-700 shrink-0">Quick add:</span>
												<select bind:value={quickFuelTypeId} class="rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500">
													{#each typeGroup.fuelTypes as fuel (fuel.id)}<option value={fuel.id}>{fuel.name}</option>{/each}
												</select>
												<div class="flex items-center rounded-md border border-gray-300 bg-white focus-within:border-sky-500 focus-within:ring-1 focus-within:ring-sky-500">
													<input type="number" bind:value={quickPricePence} placeholder="158.9" min="1" max="100000" step="0.1" class="w-24 rounded-l-md bg-transparent px-2 py-1.5 text-sm focus:outline-none" />
													<span class="rounded-r-md border-l border-gray-200 bg-gray-50 px-2 py-1.5 text-xs text-gray-500">p</span>
												</div>
												{#if quickError}<span class="text-xs text-red-600">{quickError}</span>{/if}
												<div class="ml-auto flex items-center gap-2">
													<button onclick={closeQuickAdd} class="text-xs text-gray-500 hover:text-gray-700">Cancel</button>
													<button onclick={submitQuickAdd} disabled={quickLoading} class="rounded-md bg-sky-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-600 disabled:opacity-50">{quickLoading ? 'Saving…' : 'Save'}</button>
												</div>
											</div>
										</td>
									</tr>
								{/if}
							{/each}
						</tbody>
					</table>
				</div>
			</div>
		{/if}
		{/each}

		{/if}
	</div>
</div>
