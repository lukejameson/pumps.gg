<script lang="ts">
	import ConfidenceBadge from './ConfidenceBadge.svelte';

	interface ExtractionPrice {
		id: string;
		rawStationName: string;
		rawFuelType: string;
		pricePence: string;
		stationMatchConfidence: number | null;
		isImported: boolean;
	}

	let { prices }: { prices: ExtractionPrice[] } = $props();
</script>

<div class="overflow-x-auto">
	<table class="min-w-full divide-y divide-gray-200 text-sm">
		<thead class="bg-gray-50">
			<tr>
				<th class="px-3 py-2 text-left text-xs font-medium uppercase text-gray-500">Station</th>
				<th class="px-3 py-2 text-left text-xs font-medium uppercase text-gray-500">Fuel Type</th>
				<th class="px-3 py-2 text-left text-xs font-medium uppercase text-gray-500">Price (p)</th>
				<th class="px-3 py-2 text-left text-xs font-medium uppercase text-gray-500">Match</th>
				<th class="px-3 py-2 text-left text-xs font-medium uppercase text-gray-500">Imported</th>
			</tr>
		</thead>
		<tbody class="divide-y divide-gray-200">
			{#each prices as p (p.id)}
				<tr>
					<td class="px-3 py-2 text-gray-900">{p.rawStationName}</td>
					<td class="px-3 py-2 text-gray-600">{p.rawFuelType}</td>
					<td class="px-3 py-2 font-mono text-gray-900">{p.pricePence}</td>
					<td class="px-3 py-2"><ConfidenceBadge score={p.stationMatchConfidence} /></td>
					<td class="px-3 py-2">
						{#if p.isImported}
							<span class="text-green-600">✓</span>
						{:else}
							<span class="text-gray-400">—</span>
						{/if}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>
