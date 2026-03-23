<script lang="ts">
	interface Mapping {
		id: string;
		rawNamePattern: string;
		stationId: string | null;
		stationName: string | null;
		groupId: string | null;
		groupName: string | null;
		matchType: string;
		priority: number;
	}

	let mappings = $state<Mapping[]>([]);
	let loading = $state(true);
	let error = $state('');
	let testName = $state('');
	let testResult = $state<{ stationId: string | null; stationName: string | null; confidence: number } | null>(null);

	// New mapping form
	let newPattern = $state('');
	let newTargetType = $state<'station' | 'group'>('station');
	let newStationId = $state('');
	let newGroupId = $state('');
	let newMatchType = $state('exact');
	let newPriority = $state(100);
	let stations = $state<{ id: string; name: string }[]>([]);
	let groups = $state<{ id: string; name: string }[]>([]);

	async function loadMappings() {
		try {
			const res = await fetch('/api/ocr/mappings');
			if (res.ok) mappings = await res.json();
		} catch {}
		loading = false;
	}

	async function loadStations() {
		try {
			const res = await fetch('/api/stations');
			if (res.ok) {
				const data = await res.json();
				stations = data.stations ?? data;
			}
		} catch {}
	}

	async function loadGroups() {
		try {
			const res = await fetch('/api/station-groups');
			if (res.ok) {
				const data = await res.json();
				groups = data.groups ?? data;
			}
		} catch {}
	}

	$effect(() => {
		loadMappings();
		loadStations();
		loadGroups();
	});

	function getTargetLabel(m: Mapping): string {
		if (m.groupId && m.groupName) {
			const count = mappings.filter(x => x.groupId === m.groupId).length;
			return `${m.groupName} (group)`;
		}
		return m.stationName ?? '—';
	}

	async function addMapping() {
		error = '';
		const targetId = newTargetType === 'station' ? newStationId : newGroupId;
		if (!targetId) {
			error = newTargetType === 'station' ? 'Select a station' : 'Select a group';
			return;
		}
		try {
			const body: Record<string, unknown> = {
				rawNamePattern: newPattern,
				matchType: newMatchType,
				priority: newPriority,
			};
			if (newTargetType === 'station') body.stationId = newStationId;
			else body.groupId = newGroupId;

			const res = await fetch('/api/ocr/mappings', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body),
			});
			const data = await res.json();
			if (!res.ok) { error = data.error; return; }
			newPattern = '';
			newStationId = '';
			newGroupId = '';
			await loadMappings();
		} catch (err: any) {
			error = err.message;
		}
	}

	async function deleteMapping(id: string) {
		await fetch(`/api/ocr/mappings/${id}`, { method: 'DELETE' });
		await loadMappings();
	}

	async function testMatch() {
		if (!testName.trim()) return;
		try {
			const res = await fetch('/api/ocr/mappings/test', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ rawName: testName }),
			});
			if (res.ok) testResult = await res.json();
		} catch {}
	}

</script>

<div class="space-y-6">
	<!-- Test match -->
	<div class="card">
		<div class="card-header"><h3 class="font-semibold">Test Station Matching</h3></div>
		<div class="card-body space-y-3">
			<div class="flex gap-3">
				<input bind:value={testName} placeholder="Enter raw station name from OCR..." class="input flex-1" />
				<button onclick={testMatch} class="btn btn-primary">Test</button>
			</div>
			{#if testResult}
				<div class={`rounded p-3 text-sm ${testResult.stationId ? 'bg-green-50 text-green-800' : 'bg-yellow-50 text-yellow-800'}`}>
					{#if testResult.stationId}
						Matched: <strong>{testResult.stationName}</strong> (confidence: {testResult.confidence}%)
					{:else}
						No match found
					{/if}
				</div>
			{/if}
		</div>
	</div>

	<!-- Add mapping -->
	<div class="card">
		<div class="card-header"><h3 class="font-semibold">Add Mapping</h3></div>
		<div class="card-body space-y-3">
			{#if error}
				<div class="rounded bg-red-50 p-2 text-sm text-red-800">{error}</div>
			{/if}
			<div class="grid gap-3 sm:grid-cols-2">
				<div>
					<label class="label">Raw Name Pattern</label>
					<input bind:value={newPattern} placeholder="e.g., COOP ST MARTINS" class="input" />
				</div>
				<div>
					<label class="label">Target Type</label>
					<div class="flex gap-2">
						<button
							type="button"
							onclick={() => newTargetType = 'station'}
							class={`btn flex-1 ${newTargetType === 'station' ? 'btn-primary' : 'btn-secondary'}`}
						>Station</button>
						<button
							type="button"
							onclick={() => newTargetType = 'group'}
							class={`btn flex-1 ${newTargetType === 'group' ? 'btn-primary' : 'btn-secondary'}`}
						>Group</button>
					</div>
				</div>
				<div>
					{#if newTargetType === 'station'}
						<label class="label">Station</label>
						<select bind:value={newStationId} class="input">
							<option value="">Select station...</option>
							{#each stations as s}
								<option value={s.id}>{s.name}</option>
							{/each}
						</select>
					{:else}
						<label class="label">Group</label>
						<select bind:value={newGroupId} class="input">
							<option value="">Select group...</option>
							{#each groups as g}
								<option value={g.id}>{g.name}</option>
							{/each}
						</select>
					{/if}
				</div>
				<div>
					<label class="label">Match Type</label>
					<select bind:value={newMatchType} class="input">
						<option value="exact">Exact</option>
						<option value="contains">Contains</option>
						<option value="fuzzy">Fuzzy</option>
					</select>
				</div>
				<div>
					<label class="label">Priority (lower = higher priority)</label>
					<input type="number" bind:value={newPriority} class="input" min="1" max="1000" />
				</div>
			</div>
			<button
				onclick={addMapping}
				disabled={!newPattern || (newTargetType === 'station' ? !newStationId : !newGroupId)}
				class="btn btn-primary"
			>Add Mapping</button>
		</div>
	</div>

	<!-- Mappings list -->
	<div class="card">
		<div class="card-header"><h3 class="font-semibold">Existing Mappings ({mappings.length})</h3></div>
		<div class="card-body">
			{#if loading}
				<p class="text-gray-500">Loading...</p>
			{:else if mappings.length === 0}
				<p class="text-gray-500">No mappings yet.</p>
			{:else}
				<div class="overflow-x-auto">
					<table class="min-w-full divide-y divide-gray-200 text-sm">
						<thead>
							<tr>
								<th class="px-3 py-2 text-left text-xs font-medium uppercase text-gray-500">Pattern</th>
								<th class="px-3 py-2 text-left text-xs font-medium uppercase text-gray-500">Target</th>
								<th class="px-3 py-2 text-left text-xs font-medium uppercase text-gray-500">Type</th>
								<th class="px-3 py-2 text-left text-xs font-medium uppercase text-gray-500">Priority</th>
								<th class="px-3 py-2"></th>
							</tr>
						</thead>
						<tbody class="divide-y divide-gray-200">
							{#each mappings as m (m.id)}
								<tr>
									<td class="px-3 py-2 font-mono text-gray-900">{m.rawNamePattern}</td>
									<td class="px-3 py-2 text-gray-700">
										{#if m.groupId}
											<span class="inline-flex items-center gap-1">
												{m.groupName}
												<span class="rounded bg-blue-100 px-1.5 py-0.5 text-xs text-blue-700">group</span>
											</span>
										{:else}
											{m.stationName ?? '—'}
										{/if}
									</td>
									<td class="px-3 py-2 text-gray-600">{m.matchType}</td>
									<td class="px-3 py-2 text-gray-600">{m.priority}</td>
									<td class="px-3 py-2">
										<button onclick={() => deleteMapping(m.id)} class="text-xs text-red-600 hover:underline">Delete</button>
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</div>
	</div>
</div>
