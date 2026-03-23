<script lang="ts">
	interface Props {
		onUpload?: (file: File) => void;
		maxSize?: number;
	}

	let { onUpload, maxSize = 5242880 }: Props = $props(); // 5MB default

	let preview = $state<string>('');
	let selectedFile = $state<File | null>(null);
	let error = $state('');
	let isDragging = $state(false);

	function handleFileSelect(file: File) {
		error = '';

		if (!file.type.startsWith('image/')) {
			error = 'Please select an image file';
			return;
		}

		if (file.size > maxSize) {
			error = `File size exceeds ${Math.round(maxSize / 1024 / 1024)}MB limit`;
			return;
		}

		selectedFile = file;
		const reader = new FileReader();
		reader.onload = (e) => {
			preview = e.target?.result as string;
		};
		reader.readAsDataURL(file);

		onUpload?.(file);
	}

	function handleDrop(e: DragEvent) {
		e.preventDefault();
		isDragging = false;

		const files = e.dataTransfer?.files;
		if (files?.[0]) {
			handleFileSelect(files[0]);
		}
	}

	function handleInputChange(e: Event) {
		const input = e.target as HTMLInputElement;
		if (input.files?.[0]) {
			handleFileSelect(input.files[0]);
		}
	}

	function clearSelection() {
		preview = '';
		selectedFile = null;
		error = '';
	}
</script>

<div class="space-y-4">
	{#if error}
		<div class="rounded-lg bg-red-50 p-3">
			<p class="text-sm text-red-800">{error}</p>
		</div>
	{/if}

	{#if preview}
		<div class="space-y-2">
			<div class="rounded-lg border border-gray-200 p-2">
				<img src={preview} alt="Preview" class="h-48 w-full rounded object-cover" />
			</div>
			<p class="text-sm text-gray-600">
				{selectedFile?.name}
				<span class="text-gray-500">
					({Math.round(selectedFile?.size ? selectedFile.size / 1024 : 0)}KB)
				</span>
			</p>
			<button
				type="button"
				onclick={clearSelection}
				class="btn btn-secondary w-full"
			>
				Clear and re-upload
			</button>
		</div>
	{:else}
		<div
			ondrop={handleDrop}
			ondragover={(e) => {
				e.preventDefault();
				isDragging = true;
			}}
			ondragleave={() => (isDragging = false)}
			class={`rounded-lg border-2 border-dashed p-8 text-center transition-colors ${
				isDragging ? 'border-sky-500 bg-sky-50' : 'border-gray-300'
			}`}
		>
			<p class="mb-2 text-gray-600">Drag and drop your receipt photo here, or click to select</p>
			<input
				type="file"
				accept="image/*"
				onchange={handleInputChange}
				class="hidden"
				id="photo-upload"
			/>
			<label for="photo-upload" class="btn btn-primary cursor-pointer">
				Choose File
			</label>
			<p class="mt-2 text-xs text-gray-500">
				Max size: {Math.round(maxSize / 1024 / 1024)}MB
			</p>
		</div>
	{/if}
</div>
