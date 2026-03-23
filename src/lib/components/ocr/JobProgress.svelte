<script lang="ts">
	import { createEventDispatcher } from 'svelte';

	interface Job {
		id: string;
		name: string;
		status: string;
		totalImages: number;
		processedImages: number;
		successfulExtractions: number;
		failedExtractions: number;
	}

	let { job }: { job: Job } = $props();
	const dispatch = createEventDispatcher();

	const pct = $derived(
		job.totalImages > 0 ? Math.round((job.processedImages / job.totalImages) * 100) : 0
	);
</script>

<div class="rounded border border-gray-200 p-4">
	<div class="mb-2 flex items-center justify-between">
		<span class="text-sm font-medium text-gray-900">{job.name}</span>
		<div class="flex items-center gap-2">
			{#if job.status === 'pending'}
				<button onclick={() => dispatch('start')} class="text-xs text-sky-600 hover:underline">Start</button>
			{/if}
			{#if job.status === 'processing' || job.status === 'pending'}
				<button onclick={() => dispatch('cancel')} class="text-xs text-red-600 hover:underline">Cancel</button>
			{/if}
			<span class="text-xs text-gray-500">{job.processedImages}/{job.totalImages}</span>
		</div>
	</div>
	<div class="h-2 w-full overflow-hidden rounded-full bg-gray-100">
		<div
			class={`h-full rounded-full transition-all ${job.status === 'failed' ? 'bg-red-500' : job.status === 'completed' ? 'bg-green-500' : 'bg-sky-500'}`}
			style={`width: ${pct}%`}
		></div>
	</div>
	{#if job.successfulExtractions > 0 || job.failedExtractions > 0}
		<p class="mt-1 text-xs text-gray-500">
			{job.successfulExtractions} extracted, {job.failedExtractions} failed
		</p>
	{/if}
</div>
