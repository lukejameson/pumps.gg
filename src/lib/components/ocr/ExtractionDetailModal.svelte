<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import PriceTablePreview from './PriceTablePreview.svelte';
	import ConfidenceBadge from './ConfidenceBadge.svelte';

	interface Extraction {
		id: string;
		filename: string;
		status: string;
		extractedDate: string | null;
		confidenceScore: number | null;
		errorMessage: string | null;
		extractedText: string | null;
		prices: any[];
	}

	let showRawText = $state(false);

	let { extraction }: { extraction: Extraction } = $props();
	const dispatch = createEventDispatcher();

	let importing = $state(false);
	let importError = $state('');
	let importSuccess = $state('');

	async function importPrices() {
		importing = true;
		importError = '';
		try {
			const res = await fetch(`/api/ocr/extractions/${extraction.id}/import`, { method: 'POST' });
			const data = await res.json();
			if (!res.ok) { importError = data.error; return; }
			importSuccess = `${data.imported} prices imported`;
			dispatch('imported');
		} catch (err: any) {
			importError = err.message;
		} finally {
			importing = false;
		}
	}
</script>

<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
	<div class="w-full max-w-4xl overflow-hidden rounded-xl bg-white shadow-2xl">
		<div class="flex items-center justify-between border-b px-6 py-4">
			<div>
				<h2 class="font-semibold text-gray-900">{extraction.filename}</h2>
				<p class="text-sm text-gray-500">
					{extraction.extractedDate ? new Date(extraction.extractedDate).toLocaleDateString('en-GB') : 'No date'}
					&nbsp;·&nbsp;
					<ConfidenceBadge score={extraction.confidenceScore} />
				</p>
			</div>
			<button onclick={() => dispatch('close')} class="text-gray-400 hover:text-gray-600">
				<svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
					<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
				</svg>
			</button>
		</div>

		<div class="max-h-[70vh] overflow-y-auto p-6">
			{#if extraction.errorMessage}
				<div class="mb-4 rounded bg-red-50 p-3 text-sm text-red-800">{extraction.errorMessage}</div>
			{/if}

			{#if extraction.prices.length > 0}
				<PriceTablePreview prices={extraction.prices} />
			{:else}
				<p class="text-gray-500">No prices extracted.</p>
			{/if}

			{#if importError}
				<div class="mt-4 rounded bg-red-50 p-3 text-sm text-red-800">{importError}</div>
			{/if}
			{#if importSuccess}
				<div class="mt-4 rounded bg-green-50 p-3 text-sm text-green-800">{importSuccess}</div>
			{/if}
		</div>

		{#if extraction.extractedText}
			<div class="border-t px-6 py-3">
				<button onclick={() => (showRawText = !showRawText)} class="text-xs text-gray-500 hover:text-gray-800">
					{showRawText ? 'Hide' : 'Show'} raw OCR text
				</button>
				{#if showRawText}
					<pre class="mt-2 max-h-48 overflow-y-auto rounded bg-gray-50 p-3 text-xs text-gray-700 whitespace-pre-wrap">{extraction.extractedText}</pre>
				{/if}
			</div>
		{/if}

		<div class="flex justify-end gap-3 border-t px-6 py-4">
			<button onclick={() => dispatch('close')} class="btn btn-secondary">Close</button>
			{#if extraction.status !== 'imported'}
				<button onclick={importPrices} disabled={importing} class="btn btn-primary">
					{importing ? 'Importing...' : 'Import Prices'}
				</button>
			{/if}
		</div>
	</div>
</div>
