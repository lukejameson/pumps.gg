<script lang="ts">
	import UploadDropzone from '$lib/components/ocr/UploadDropzone.svelte';
	import JobProgress from '$lib/components/ocr/JobProgress.svelte';
	import StationMappingEditor from '$lib/components/ocr/StationMappingEditor.svelte';
	import ExtractionDetailModal from '$lib/components/ocr/ExtractionDetailModal.svelte';

	interface Job {
		id: string;
		name: string;
		status: string;
		totalImages: number;
		processedImages: number;
		successfulExtractions: number;
		failedExtractions: number;
		createdAt: string;
		completedAt: string | null;
	}

	interface Extraction {
		id: string;
		filename: string;
		status: string;
		confidence_score: number | null;
		extracted_date: string | null;
		error_message: string | null;
		prices?: any[];
	}

	interface PageData {
		jobs: Job[];
		serviceOnline: boolean;
	}

	let { data }: { data: PageData } = $props();

	let tab = $state('overview');
	let jobs = $state<Job[]>(data.jobs);
	let pollingInterval: ReturnType<typeof setInterval> | null = null;

	let selectedJobId = $state<string | null>(null);
	let extractions = $state<Extraction[]>([]);
	let extractionsLoading = $state(false);
	let selectedExtraction = $state<any | null>(null);

	async function viewJob(jobId: string) {
		if (selectedJobId === jobId) { selectedJobId = null; extractions = []; return; }
		selectedJobId = jobId;
		extractionsLoading = true;
		try {
			const res = await fetch(`/api/ocr/extractions?job_id=${jobId}`);
			if (res.ok) extractions = await res.json();
		} finally {
			extractionsLoading = false;
		}
	}

	async function openExtraction(extraction: Extraction) {
		const res = await fetch(`/api/ocr/extractions/${extraction.id}`);
		if (!res.ok) return;
		const data = await res.json();
		// Map snake_case DB columns to camelCase for the modal
		selectedExtraction = {
			id: data.id,
			filename: data.filename,
			status: data.status,
			extractedDate: data.extracted_date,
			confidenceScore: data.confidence_score,
			errorMessage: data.error_message,
			extractedText: data.extracted_text,
			prices: (data.prices ?? []).map((p: any) => ({
				id: p.id,
				rawStationName: p.raw_station_name,
				rawFuelType: p.raw_fuel_type,
				pricePence: p.price_pence,
				stationMatchConfidence: p.station_match_confidence,
				isImported: p.is_imported,
			})),
		};
	}

	function extractionStatusColor(status: string) {
		switch (status) {
			case 'imported': return 'text-green-600';
			case 'matched': return 'text-blue-600';
			case 'extracted': return 'text-yellow-600';
			case 'failed': return 'text-red-600';
			default: return 'text-gray-500';
		}
	}

	async function refreshJobs() {
		try {
			const res = await fetch('/api/ocr/jobs');
			if (res.ok) jobs = await res.json();
		} catch {}
	}

	$effect(() => {
		const hasActive = jobs.some((j) => j.status === 'processing' || j.status === 'pending');
		if (hasActive && !pollingInterval) {
			pollingInterval = setInterval(refreshJobs, 2000);
		} else if (!hasActive && pollingInterval) {
			clearInterval(pollingInterval);
			pollingInterval = null;
		}
		return () => {
			if (pollingInterval) clearInterval(pollingInterval);
		};
	});

	async function startJob(jobId: string) {
		await fetch(`/api/ocr/jobs/${jobId}/process`, { method: 'POST' });
		await refreshJobs();
	}

	async function cancelJob(jobId: string) {
		await fetch(`/api/ocr/jobs/${jobId}`, { method: 'DELETE' });
		await refreshJobs();
	}

	async function retryJob(jobId: string) {
		await fetch(`/api/ocr/jobs/${jobId}/retry`, { method: 'POST' });
		await refreshJobs();
	}

	function formatDate(d: string | null): string {
		if (!d) return '—';
		return new Date(d).toLocaleString('en-GB');
	}

	function statusColor(status: string): string {
		switch (status) {
			case 'completed': return 'bg-green-100 text-green-800';
			case 'processing': return 'bg-blue-100 text-blue-800';
			case 'failed': return 'bg-red-100 text-red-800';
			case 'cancelled': return 'bg-gray-100 text-gray-800';
			default: return 'bg-yellow-100 text-yellow-800';
		}
	}
</script>

<div class="min-h-screen bg-gray-50">
	<div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
		<div class="mb-6 flex items-center justify-between">
			<div>
				<h1 class="text-3xl font-bold text-gray-900">OCR Import</h1>
				<p class="mt-1 text-sm text-gray-600">Extract historical fuel prices from Facebook post images</p>
			</div>
			<div class="flex items-center gap-2">
				<span class={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium ${data.serviceOnline ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
					<span class={`h-2 w-2 rounded-full ${data.serviceOnline ? 'bg-green-500' : 'bg-red-500'}`}></span>
					{data.serviceOnline ? 'Service Online' : 'Service Offline'}
				</span>
				<a href="/admin" class="text-sm text-sky-600 hover:underline">← Back to Admin</a>
			</div>
		</div>

		<!-- Tabs -->
		<div class="mb-6 flex gap-4 border-b border-gray-200">
			{#each [['overview', 'Overview'], ['upload', 'Upload Images'], ['jobs', 'Jobs'], ['mappings', 'Station Mappings']] as [id, label]}
				<button
					onclick={() => (tab = id)}
					class={`px-4 py-2 font-medium transition-colors ${tab === id ? 'border-b-2 border-sky-500 text-sky-600' : 'text-gray-600 hover:text-gray-900'}`}
				>
					{label}
				</button>
			{/each}
		</div>

		<!-- Overview Tab -->
		{#if tab === 'overview'}
			<div class="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
				<div class="card">
					<div class="card-body text-center">
						<p class="text-3xl font-bold text-gray-900">{jobs.length}</p>
						<p class="text-sm text-gray-600">Total Jobs</p>
					</div>
				</div>
				<div class="card">
					<div class="card-body text-center">
						<p class="text-3xl font-bold text-green-600">{jobs.filter(j => j.status === 'completed').length}</p>
						<p class="text-sm text-gray-600">Completed</p>
					</div>
				</div>
				<div class="card">
					<div class="card-body text-center">
						<p class="text-3xl font-bold text-blue-600">{jobs.filter(j => j.status === 'processing').length}</p>
						<p class="text-sm text-gray-600">Processing</p>
					</div>
				</div>
				<div class="card">
					<div class="card-body text-center">
						<p class="text-3xl font-bold text-sky-600">{jobs.reduce((s, j) => s + j.successfulExtractions, 0)}</p>
						<p class="text-sm text-gray-600">Prices Extracted</p>
					</div>
				</div>
			</div>

			{#if jobs.length > 0}
				<div class="card mt-6">
					<div class="card-header">
						<h2 class="text-lg font-semibold">Recent Jobs</h2>
					</div>
					<div class="card-body space-y-3">
						{#each jobs.slice(0, 5) as job (job.id)}
							<JobProgress {job} on:start={() => startJob(job.id)} on:cancel={() => cancelJob(job.id)} />
						{/each}
					</div>
				</div>
			{/if}
		{/if}

		<!-- Upload Tab -->
		{#if tab === 'upload'}
			<UploadDropzone on:jobCreated={refreshJobs} on:switchToJobs={() => (tab = 'jobs')} />
		{/if}

		<!-- Jobs Tab -->
		{#if tab === 'jobs'}
			<div class="card">
				<div class="card-header flex items-center justify-between">
					<h2 class="text-lg font-semibold">All Jobs ({jobs.length})</h2>
					<button onclick={refreshJobs} class="btn btn-secondary text-sm">Refresh</button>
				</div>
				<div class="card-body">
					{#if jobs.length === 0}
						<p class="text-gray-600">No jobs yet. Upload images to get started.</p>
					{:else}
						<div class="overflow-x-auto">
							<table class="min-w-full divide-y divide-gray-200">
								<thead>
									<tr>
										<th class="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Name</th>
										<th class="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Status</th>
										<th class="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Progress</th>
										<th class="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Created</th>
										<th class="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">Actions</th>
									</tr>
								</thead>
								<tbody class="divide-y divide-gray-200">
									{#each jobs as job (job.id)}
										<tr>
											<td class="px-4 py-3 text-sm font-medium text-gray-900">{job.name}</td>
											<td class="px-4 py-3">
												<span class={`rounded-full px-2 py-0.5 text-xs font-medium ${statusColor(job.status)}`}>
													{job.status}
												</span>
											</td>
											<td class="px-4 py-3 text-sm text-gray-600">
												{job.processedImages}/{job.totalImages} images
											</td>
											<td class="px-4 py-3 text-sm text-gray-600">{formatDate(job.createdAt)}</td>
											<td class="px-4 py-3">
												<button onclick={() => viewJob(job.id)} class="mr-2 text-xs text-gray-600 hover:underline">
													{selectedJobId === job.id ? 'Hide' : 'View'}
												</button>
												{#if job.status === 'pending'}
													<button onclick={() => startJob(job.id)} class="mr-2 text-xs text-sky-600 hover:underline">Start</button>
													<button onclick={() => cancelJob(job.id)} class="text-xs text-red-600 hover:underline">Cancel</button>
												{:else if job.status === 'processing'}
													<button onclick={() => cancelJob(job.id)} class="text-xs text-red-600 hover:underline">Cancel</button>
												{:else if job.status === 'failed' || job.status === 'cancelled'}
													<button onclick={() => retryJob(job.id)} class="text-xs text-sky-600 hover:underline">Retry</button>
												{/if}
											</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					{/if}
				</div>
			</div>

		<!-- Extractions panel -->
		{#if selectedJobId}
			<div class="card mt-4">
				<div class="card-header">
					<h3 class="font-semibold">Extractions</h3>
				</div>
				<div class="card-body">
					{#if extractionsLoading}
						<p class="text-sm text-gray-500">Loading...</p>
					{:else if extractions.length === 0}
						<p class="text-sm text-gray-500">No extractions found — job may not have run yet.</p>
					{:else}
						<table class="min-w-full divide-y divide-gray-200 text-sm">
							<thead>
								<tr>
									<th class="px-3 py-2 text-left text-xs font-medium uppercase text-gray-500">File</th>
									<th class="px-3 py-2 text-left text-xs font-medium uppercase text-gray-500">Status</th>
									<th class="px-3 py-2 text-left text-xs font-medium uppercase text-gray-500">Confidence</th>
									<th class="px-3 py-2 text-left text-xs font-medium uppercase text-gray-500">Date</th>
									<th class="px-3 py-2"></th>
								</tr>
							</thead>
							<tbody class="divide-y divide-gray-200">
								{#each extractions as ex (ex.id)}
									<tr>
										<td class="px-3 py-2 font-mono text-xs text-gray-800">{ex.filename}</td>
										<td class="px-3 py-2 text-xs font-medium {extractionStatusColor(ex.status)}">{ex.status}</td>
										<td class="px-3 py-2 text-xs text-gray-600">{ex.confidence_score ?? '—'}</td>
										<td class="px-3 py-2 text-xs text-gray-600">
											{ex.extracted_date ? new Date(ex.extracted_date).toLocaleDateString('en-GB') : '—'}
										</td>
										<td class="px-3 py-2">
											<button onclick={() => openExtraction(ex)} class="text-xs text-sky-600 hover:underline">Inspect</button>
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					{/if}
				</div>
			</div>
		{/if}
	{/if}

		<!-- Station Mappings Tab -->
		{#if tab === 'mappings'}
			<StationMappingEditor />
		{/if}
	</div>
</div>

{#if selectedExtraction}
	<ExtractionDetailModal
		extraction={selectedExtraction}
		on:close={() => (selectedExtraction = null)}
		on:imported={() => { selectedExtraction = null; if (selectedJobId) viewJob(selectedJobId); }}
	/>
{/if}
