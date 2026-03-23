<script lang="ts">
	interface Price {
		fuelTypeId: string;
		fuelTypeName: string;
		pricePence: number;
		isOfficial: boolean;
		submittedAt?: string;
	}

	interface Props {
		id: string;
		name: string;
		address: string;
		prices: Price[];
		showDistance?: boolean;
		distance?: number;
		stationTypeName?: string | null;
		stationTypeSlug?: string | null;
	}

	let { id, name, address, prices, showDistance = false, distance, stationTypeName, stationTypeSlug }: Props = $props();

	function formatPrice(pricePence: number | string): string {
		return `${Number(pricePence)}p`;
	}

	function formatDistance(km: number): string {
		if (km < 1) return `${Math.round(km * 1000)}m`;
		return `${km.toFixed(1)}km`;
	}

	// Group prices by fuel type and get the cheapest for each
	let cheapestByFuel = $derived.by(() => {
		const groups = new Map<string, Price[]>();
		for (const price of prices) {
			if (!groups.has(price.fuelTypeId)) {
				groups.set(price.fuelTypeId, []);
			}
			groups.get(price.fuelTypeId)!.push(price);
		}

		const result: Price[] = [];
		for (const [, priceList] of groups) {
			const cheapest = priceList.reduce((min, p) => (p.pricePence < min.pricePence ? p : min));
			result.push(cheapest);
		}
		return result.sort((a, b) => a.pricePence - b.pricePence);
	});

	let cheapestPrice = $derived(cheapestByFuel.length > 0 ? cheapestByFuel[0].pricePence : null);
</script>

<a href={`/station/${id}`} class="block rounded-lg border border-gray-200 p-4 transition-all hover:border-sky-500 hover:shadow-md">
	<div class="flex items-start justify-between mb-3">
		<div class="flex-1">
			<div class="flex items-center gap-2">
				<h3 class="font-semibold text-gray-900">{name}</h3>
				{#if stationTypeName}
					<span class="inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">{stationTypeName}</span>
				{/if}
			</div>
			<p class="text-sm text-gray-600">{address}</p>
		</div>
		<div class="ml-2 text-right">
			{#if cheapestPrice !== null}
				<div class="text-2xl font-bold text-sky-600">{formatPrice(cheapestPrice)}</div>
				<p class="text-xs text-gray-500">Cheapest</p>
			{/if}
			{#if showDistance && distance}
				<div class="mt-1 text-xs font-medium text-gray-700">
					{formatDistance(distance)}
				</div>
			{/if}
		</div>
	</div>

	{#if cheapestByFuel.length > 0}
		<div class="space-y-2">
			{#each cheapestByFuel as price}
				<div class="flex items-center justify-between text-sm">
					<span class="text-gray-600">{price.fuelTypeName}</span>
					<div class="flex items-center gap-2">
						<span class="font-semibold text-gray-900">{formatPrice(price.pricePence)}</span>
						{#if price.isOfficial}
							<span class="badge badge-official">Official</span>
						{:else}
							<span class="badge badge-community">Community</span>
						{/if}
					</div>
				</div>
			{/each}
		</div>
	{:else}
		<p class="text-sm text-gray-500">No price data available</p>
	{/if}

	<div class="mt-3 text-xs text-sky-600 font-medium">View details →</div>
</a>
