<script lang="ts">
	import { createEventDispatcher } from 'svelte';

	const dispatch = createEventDispatcher();

	let dragging = $state(false);
	let uploading = $state(false);
	let jobName = $state('');
	let uploadedFiles: Array<{ originalName: string; path: string }> = $state([]);
	let error = $state('');
	let success = $state('');

	function handleDragOver(e: DragEvent) {
		e.preventDefault();
		dragging = true;
	}

	function handleDragLeave() {
		dragging = false;
	}

	async function handleDrop(e: DragEvent) {
		e.preventDefault();
		dragging = false;
		if (e.dataTransfer?.files) {
			await uploadFiles(e.dataTransfer.files);
		}
	}

	async function handleFileInput(e: Event) {
		const input = e.target as HTMLInputElement;
		if (input.files) await uploadFiles(input.files);
	}

	async function uploadFiles(files: FileList) {
		if (files.length === 0) return;
		uploading = true;
		error = '';

		const form = new FormData();
		for (const file of files) {
			form.append('images', file);
		}

		try {
			const res = await fetch('/api/ocr/upload', { method: 'POST', body: form });
			const data = await res.json();
			if (!res.ok) { error = data.error || 'Upload failed'; return; }
			uploadedFiles = [...uploadedFiles, ...data.files];
			success = `${data.uploaded} file(s) uploaded`;
			if (!jobName.trim()) {
				jobName = `Import ${new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
			}
		} catch (err: any) {
			error = err.message;
		} finally {
			uploading = false;
		}
	}

	async function createJob() {
		if (!jobName.trim() || uploadedFiles.length === 0) return;
		try {
			const res = await fetch('/api/ocr/jobs', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ name: jobName, imagePaths: uploadedFiles.map(f => f.path) }),
			});
			const data = await res.json();
			if (!res.ok) { error = data.error || 'Failed to create job'; return; }
			success = `Job "${jobName}" created`;
			uploadedFiles = [];
			jobName = '';
			dispatch('jobCreated', data);
			dispatch('switchToJobs');
		} catch (err: any) {
			error = err.message;
		}
	}
</script>

<div class="space-y-6">
	<!-- Drop zone -->
	<div
		role="region"
		aria-label="Image upload drop zone"
		class={`flex min-h-48 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 transition-colors ${dragging ? 'border-sky-400 bg-sky-50' : 'border-gray-300 hover:border-sky-400'}`}
		ondragover={handleDragOver}
		ondragleave={handleDragLeave}
		ondrop={handleDrop}
		onclick={() => document.getElementById('file-input')?.click()}
		onkeydown={(e) => e.key === 'Enter' && document.getElementById('file-input')?.click()}
		tabindex="0"
	>
		<svg class="mb-4 h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
			<path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
		</svg>
		<p class="text-gray-600">
			{uploading ? 'Uploading...' : 'Drop images here or click to select'}
		</p>
		<p class="mt-1 text-sm text-gray-400">PNG, JPG, JPEG — up to 20MB each</p>
		<input id="file-input" type="file" multiple accept="image/*" class="hidden" onchange={handleFileInput} />
	</div>

	{#if error}
		<div class="rounded-lg bg-red-50 p-3"><p class="text-sm text-red-800">{error}</p></div>
	{/if}
	{#if success}
		<div class="rounded-lg bg-green-50 p-3"><p class="text-sm text-green-800">{success}</p></div>
	{/if}

	{#if uploadedFiles.length > 0}
		<div class="card">
			<div class="card-header">
				<h3 class="font-semibold">Uploaded Files ({uploadedFiles.length})</h3>
			</div>
			<div class="card-body max-h-48 space-y-1 overflow-y-auto">
				{#each uploadedFiles as file}
					<p class="text-sm text-gray-700">{file.originalName}</p>
				{/each}
			</div>
		</div>

		<div class="card">
			<div class="card-body space-y-4">
				<div>
					<label class="label" for="job-name">Job Name</label>
					<input id="job-name" bind:value={jobName} placeholder="e.g., Facebook posts 2018 Q1" class="input" />
				</div>
				<button onclick={createJob} disabled={!jobName.trim()} class="btn btn-primary w-full">
					Create OCR Job ({uploadedFiles.length} images)
				</button>
			</div>
		</div>
	{/if}
</div>
