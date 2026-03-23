<script lang="ts">
	import { trackEvent } from '$lib/utils/analytics';

	interface OpeningHours {
		monday?: { open: string; close: string };
		tuesday?: { open: string; close: string };
		wednesday?: { open: string; close: string };
		thursday?: { open: string; close: string };
		friday?: { open: string; close: string };
		saturday?: { open: string; close: string };
		sunday?: { open: string; close: string };
		is24Hours?: boolean;
	}

	interface Station {
		id: string;
		name: string;
		address: string;
		latitude?: string;
		longitude?: string;
		phoneNumber?: string | null;
		openingHours?: OpeningHours | null;
		isActive: boolean;
		stationTypeId?: string | null;
		stationTypeName?: string | null;
		stationTypeSlug?: string | null;
		groupId?: string | null;
		groupName?: string | null;
	}

	interface StationPhoto {
		id: string;
		stationId: string;
		filename: string;
		originalName: string;
		mimeType: string;
		size: number;
		isPrimary: boolean;
		createdAt: Date;
	}

	interface FuelType {
		id: string;
		name: string;
		category: string;
		abbreviation: string;
	}

	interface User {
		id: string;
		email: string;
		role: string;
		totalSubmissions: number;
		reputationScore: number;
		createdAt: Date;
	}

	interface StationGroup {
		id: string;
		name: string;
		description: string | null;
		isActive: boolean;
		stationCount: number;
		stations: Station[];
	}

	interface StationType {
		id: string;
		name: string;
		slug: string;
		isActive: boolean;
		displayOrder: number;
		stationCount: number;
		fuelTypes: FuelType[];
	}

	interface PageData {
		stations: Station[];
		fuelTypes: FuelType[];
		groups: StationGroup[];
		stationTypes: StationType[];
		users: User[];
	}

	const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
	type Day = (typeof DAYS)[number];

	let { data }: { data: PageData } = $props();

	let tab = $state('stations');
	let error = $state('');
	let success = $state('');
	let loading = $state(false);

	// Add Station form
	let showAddForm = $state(false);
	let stationName = $state('');
	let stationAddress = $state('');
	let stationTypeId = $state('');
	let stationGroupId = $state('');
	let stationPhone = $state('');
	let stationLat = $state('');
	let stationLng = $state('');
	let addHours = $state<OpeningHours>({});
	let addIs24Hours = $state(false);
	let showAddHours = $state(false);

	// Fuel type management
	let fuelTypeName = $state('');
	let fuelTypeCategory = $state('petrol');
	let abbreviation = $state('');
	let editingFuelId = $state<string | null>(null);
	let editName = $state('');
	let editAbbreviation = $state('');
	let editLoading = $state(false);
	let editError = $state('');

	// User role management
	let userRoleLoading = $state<string | null>(null);
	let userRoleError = $state('');
	let userRoleSuccess = $state('');

	// Group management
	let groupName = $state('');
	let groupDescription = $state('');
	let editingGroupId = $state<string | null>(null);
	let editGroupName = $state('');
	let editGroupDescription = $state('');
	let expandedGroups = $state<Record<string, boolean>>({});

	// Station Type management
	let newTypeName = $state('');
	let editingTypeId = $state<string | null>(null);
	let editTypeName = $state('');
	let editTypeSlug = $state('');
	let editTypeDisplayOrder = $state(0);
	let editTypeIsActive = $state(true);
	let typeLoading = $state(false);
	let typeError = $state('');
	let typeSuccess = $state('');
	let typeAssignments = $state<Record<string, string[]>>({});

	// Station inline editing
	let editingStationId = $state<string | null>(null);
	let editStationName = $state('');
	let editStationAddress = $state('');
	let editStationTypeId = $state('');
	let editStationGroupId = $state('');
	let editStationPhone = $state('');
	let editStationLat = $state('');
	let editStationLng = $state('');
	let editHours = $state<OpeningHours>({});
	let editIs24Hours = $state(false);
	let showEditHours = $state(false);
	let editStationLoading = $state(false);
	let editStationError = $state('');
	let editStationPhotos = $state<StationPhoto[]>([]);

	$effect(() => { trackEvent('admin_dashboard_viewed'); });

	// Initialize typeAssignments when stationTypes load
	$effect(() => {
		for (const t of data.stationTypes) {
			if (!(t.id in typeAssignments)) {
				typeAssignments[t.id] = t.fuelTypes.map(f => f.id);
			}
		}
	});

	// Opening hours helpers
	function setAddDayOpen(day: Day, val: string) {
		addHours[day] ??= { open: '', close: '' };
		addHours[day]!.open = val;
	}
	function setAddDayClose(day: Day, val: string) {
		addHours[day] ??= { open: '', close: '' };
		addHours[day]!.close = val;
	}
	function setEditDayOpen(day: Day, val: string) {
		editHours[day] ??= { open: '', close: '' };
		editHours[day]!.open = val;
	}
	function setEditDayClose(day: Day, val: string) {
		editHours[day] ??= { open: '', close: '' };
		editHours[day]!.close = val;
	}

	async function startEditStation(station: Station) {
		editingStationId = station.id;
		editStationName = station.name;
		editStationAddress = station.address || '';
		editStationTypeId = station.stationTypeId || '';
		editStationGroupId = station.groupId || '';
		editStationPhone = station.phoneNumber || '';
		editStationLat = station.latitude || '';
		editStationLng = station.longitude || '';
		const oh = station.openingHours;
		editIs24Hours = oh?.is24Hours ?? false;
		editHours = oh ? { ...oh } : {};
		showEditHours = !!oh && Object.keys(oh).some((k) => k !== 'is24Hours');
		editStationError = '';
		editStationPhotos = [];
		try {
			const res = await fetch(`/api/stations/${station.id}/photos`);
			if (res.ok) editStationPhotos = (await res.json()).photos || [];
		} catch { /* ignore */ }
	}

	function cancelEditStation() {
		editingStationId = null;
		editStationError = '';
	}

	async function saveStationEdit(id: string) {
		editStationLoading = true;
		editStationError = '';
		try {
			const openingHours = editIs24Hours
				? { is24Hours: true }
				: showEditHours ? { ...editHours, is24Hours: false }
				: null;
			const res = await fetch(`/api/stations/${id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					name: editStationName,
					address: editStationAddress,
					latitude: editStationLat || undefined,
					longitude: editStationLng || undefined,
					phoneNumber: editStationPhone || null,
					openingHours,
					groupId: editStationGroupId || null,
					stationTypeId: editStationTypeId || null
				})
			});
			const d = await res.json();
			if (!res.ok) { editStationError = d.error || 'Failed to save'; return; }
			editingStationId = null;
			location.reload();
		} catch {
			editStationError = 'An error occurred';
		} finally {
			editStationLoading = false;
		}
	}

	async function handleStationPhotoUpload(stationId: string, file: File) {
		const form = new FormData();
		form.append('photo', file);
		try {
			const res = await fetch(`/api/stations/${stationId}/photos`, { method: 'POST', body: form });
			if (!res.ok) { editStationError = (await res.json()).error || 'Upload failed'; return; }
			const pr = await fetch(`/api/stations/${stationId}/photos`);
			if (pr.ok) editStationPhotos = (await pr.json()).photos || [];
		} catch {
			editStationError = 'Upload failed';
		}
	}

	async function deleteStationPhoto(stationId: string, photoId: string) {
		try {
			const res = await fetch(`/api/stations/${stationId}/photos/${photoId}`, { method: 'DELETE' });
			if (!res.ok) { editStationError = 'Delete failed'; return; }
			editStationPhotos = editStationPhotos.filter((p) => p.id !== photoId);
		} catch {
			editStationError = 'Delete failed';
		}
	}

	async function addStation() {
		if (!stationGroupId) { error = 'Please select a group'; return; }
		loading = true;
		error = '';
		success = '';
		try {
			const openingHours = addIs24Hours
				? { is24Hours: true }
				: showAddHours ? { ...addHours, is24Hours: false }
				: null;
			const response = await fetch('/api/stations', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					name: stationName,
					stationTypeId: stationTypeId || null,
					groupId: stationGroupId,
					address: stationAddress || undefined,
					latitude: stationLat || undefined,
					longitude: stationLng || undefined,
					phoneNumber: stationPhone || null,
					openingHours
				})
			});
			const resData = await response.json();
			if (!response.ok) {
				error = resData.error || 'Failed to add station';
				trackEvent('admin_add_station_failed');
				return;
			}
			success = 'Station added successfully';
			trackEvent('admin_add_station_success');
			stationName = ''; stationAddress = ''; stationTypeId = '';
			stationGroupId = ''; stationPhone = ''; stationLat = ''; stationLng = '';
			addHours = {}; addIs24Hours = false; showAddHours = false;
			location.reload();
		} catch {
			error = 'An error occurred';
			trackEvent('admin_add_station_error');
		} finally {
			loading = false;
		}
	}

	async function addFuelType() {
		loading = true; error = ''; success = '';
		try {
			const response = await fetch('/api/fuel-types', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ name: fuelTypeName, category: fuelTypeCategory, abbreviation })
			});
			const resData = await response.json();
			if (!response.ok) {
				error = resData.error || 'Failed to add fuel type';
				trackEvent('admin_add_fuel_type_failed'); return;
			}
			success = 'Fuel type added successfully';
			trackEvent('admin_add_fuel_type_success');
			fuelTypeName = ''; abbreviation = '';
			location.reload();
		} catch {
			error = 'An error occurred';
			trackEvent('admin_add_fuel_type_error');
		} finally { loading = false; }
	}

	function startEdit(fuel: FuelType) {
		editingFuelId = fuel.id; editName = fuel.name; editAbbreviation = fuel.abbreviation; editError = '';
	}
	function cancelEdit() { editingFuelId = null; editError = ''; }

	async function saveEdit(id: string) {
		editLoading = true; editError = '';
		try {
			const res = await fetch(`/api/fuel-types/${id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ name: editName, abbreviation: editAbbreviation })
			});
			const d = await res.json();
			if (!res.ok) { editError = d.error || 'Failed to save'; return; }
			editingFuelId = null; location.reload();
		} catch { editError = 'An error occurred'; }
		finally { editLoading = false; }
	}

	async function updateUserRole(userId: string, newRole: string) {
		userRoleLoading = userId; userRoleError = ''; userRoleSuccess = '';
		try {
			const response = await fetch(`/api/users/${userId}/role`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ role: newRole })
			});
			const resData = await response.json();
			if (!response.ok) {
				userRoleError = resData.error || 'Failed to update role';
				trackEvent('admin_update_user_role_failed'); return;
			}
			userRoleSuccess = 'Role updated successfully';
			trackEvent('admin_update_user_role_success');
			const user = data.users.find((u) => u.id === userId);
			if (user) user.role = newRole;
		} catch { userRoleError = 'An error occurred'; trackEvent('admin_update_user_role_error'); }
		finally { userRoleLoading = null; }
	}

	function formatDate(date: Date): string {
		return new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
	}
	function getRoleBadgeClass(role: string): string {
		switch (role) {
			case 'admin': return 'bg-red-100 text-red-800';
			case 'provider': return 'bg-blue-100 text-blue-800';
			default: return 'bg-gray-100 text-gray-800';
		}
	}
	function toggleGroupExpand(groupId: string) { expandedGroups[groupId] = !expandedGroups[groupId]; }

	async function addGroup() {
		loading = true; error = ''; success = '';
		try {
			const response = await fetch('/api/station-groups', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ name: groupName, description: groupDescription })
			});
			const resData = await response.json();
			if (!response.ok) { error = resData.error || 'Failed to create group'; return; }
			success = 'Group created successfully'; groupName = ''; groupDescription = '';
			location.reload();
		} catch { error = 'An error occurred'; }
		finally { loading = false; }
	}

	function startEditGroup(group: StationGroup) {
		editingGroupId = group.id; editGroupName = group.name; editGroupDescription = group.description || '';
	}
	function cancelEditGroup() { editingGroupId = null; editGroupName = ''; editGroupDescription = ''; }

	async function saveGroupEdit(id: string) {
		editLoading = true; editError = '';
		try {
			const res = await fetch(`/api/station-groups/${id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ name: editGroupName, description: editGroupDescription })
			});
			const d = await res.json();
			if (!res.ok) { editError = d.error || 'Failed to save'; return; }
			editingGroupId = null; location.reload();
		} catch { editError = 'An error occurred'; }
		finally { editLoading = false; }
	}

	async function deleteGroup(id: string) {
		if (!confirm('Are you sure you want to delete this group? Stations will be unassigned.')) return;
		try {
			const res = await fetch(`/api/station-groups/${id}`, { method: 'DELETE' });
			if (!res.ok) { error = 'Failed to delete group'; return; }
			location.reload();
		} catch { error = 'An error occurred'; }
	}

	function slugify(name: string): string {
		return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
	}

	async function addStationType() {
		if (!newTypeName.trim()) { typeError = 'Name is required'; return; }
		typeLoading = true; typeError = ''; typeSuccess = '';
		try {
			const res = await fetch('/api/station-types', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ name: newTypeName.trim(), slug: slugify(newTypeName) })
			});
			const d = await res.json();
			if (!res.ok) { typeError = d.error || 'Failed to create type'; return; }
			typeSuccess = 'Station type created';
			newTypeName = '';
			location.reload();
		} catch { typeError = 'An error occurred'; }
		finally { typeLoading = false; }
	}

	function startEditType(t: StationType) {
		editingTypeId = t.id;
		editTypeName = t.name;
		editTypeSlug = t.slug;
		editTypeDisplayOrder = t.displayOrder;
		editTypeIsActive = t.isActive;
		typeError = '';
	}

	function cancelEditType() { editingTypeId = null; typeError = ''; }

	async function saveTypeEdit(id: string) {
		typeLoading = true; typeError = '';
		try {
			const res = await fetch(`/api/station-types/${id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ name: editTypeName, slug: editTypeSlug, displayOrder: editTypeDisplayOrder, isActive: editTypeIsActive })
			});
			const d = await res.json();
			if (!res.ok) { typeError = d.error || 'Failed to save'; return; }
			editingTypeId = null;
			location.reload();
		} catch { typeError = 'An error occurred'; }
		finally { typeLoading = false; }
	}

	async function deleteStationType(id: string, name: string) {
		if (!confirm(`Delete station type "${name}"?`)) return;
		try {
			const res = await fetch(`/api/station-types/${id}`, { method: 'DELETE' });
			const d = await res.json();
			if (!res.ok) { typeError = d.error || 'Failed to delete'; return; }
			location.reload();
		} catch { typeError = 'An error occurred'; }
	}

	async function saveFuelTypeAssignments(typeId: string) {
		const ids = typeAssignments[typeId] ?? [];
		try {
			const res = await fetch(`/api/station-types/${typeId}/fuel-types`, {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ fuelTypeIds: ids })
			});
			if (!res.ok) { typeError = 'Failed to save fuel type assignments'; return; }
			typeSuccess = 'Fuel types updated';
		} catch { typeError = 'An error occurred'; }
	}

	function toggleFuelAssignment(typeId: string, fuelId: string) {
		const current = typeAssignments[typeId] ?? [];
		const idx = current.indexOf(fuelId);
		if (idx >= 0) {
			typeAssignments[typeId] = current.filter(id => id !== fuelId);
		} else {
			typeAssignments[typeId] = [...current, fuelId];
		}
	}
</script>

<div class="min-h-screen bg-gray-50">
	<div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
		<h1 class="mb-8 text-4xl font-bold text-gray-900">Admin Dashboard</h1>

		<!-- Tabs -->
		<div class="mb-6 flex gap-4 border-b border-gray-200">
			{#each [['stations','Stations'],['fuel-types','Fuel Types'],['station-types','Station Types'],['users','Users'],['groups','Groups']] as [id, label]}
				<button
					onclick={() => (tab = id)}
					class={`px-4 py-2 font-medium transition-colors ${tab === id ? 'border-b-2 border-sky-500 text-sky-600' : 'text-gray-600 hover:text-gray-900'}`}
				>{label}</button>
			{/each}
			<a href="/admin/ocr" class="px-4 py-2 font-medium text-gray-600 transition-colors hover:text-gray-900">OCR Import</a>
		</div>

		<!-- Stations Tab -->
		{#if tab === 'stations'}
			<!-- Station List -->
			<div class="card mb-8">
				<div class="card-header flex items-center justify-between">
					<h2 class="text-xl font-semibold text-gray-900">Stations ({data.stations.length})</h2>
					<button
						onclick={() => { showAddForm = !showAddForm; editingStationId = null; }}
						class="btn btn-primary"
					>{showAddForm ? 'Cancel' : '+ New Station'}</button>
				</div>
				<div class="card-body space-y-3">
					{#if showAddForm}
						<!-- Add Station Form (top of list) -->
						<div class="rounded border border-green-300 bg-green-50 p-4">
							<h3 class="mb-4 font-semibold text-gray-900">New Station</h3>
							{#if error}<div class="mb-3 rounded bg-red-50 p-2 text-sm text-red-800">{error}</div>{/if}
							{#if success}<div class="mb-3 rounded bg-green-100 p-2 text-sm text-green-800">{success}</div>{/if}
							<form onsubmit={(e) => (e.preventDefault(), addStation())} class="space-y-4">
								<div class="grid gap-3 sm:grid-cols-2">
									<div>
										<label class="label" for="station-name">Name <span class="text-red-500">*</span></label>
										<input id="station-name" bind:value={stationName} placeholder="e.g., St Peters Port" class="input" required />
									</div>
									<div>
										<label class="label" for="station-type">Type</label>
										<select id="station-type" bind:value={stationTypeId} class="input">
											<option value="">-- No Type --</option>
											{#each data.stationTypes as st}
												<option value={st.id}>{st.name}</option>
											{/each}
										</select>
									</div>
									<div>
										<label class="label" for="station-group">Group <span class="text-red-500">*</span></label>
										<select id="station-group" bind:value={stationGroupId} class="input" required>
											<option value="">-- Select Group --</option>
											{#each data.groups as group}
												<option value={group.id}>{group.name}</option>
											{/each}
										</select>
									</div>
									<div>
										<label class="label" for="station-address">Address</label>
										<input id="station-address" bind:value={stationAddress} placeholder="Full address" class="input" />
									</div>
									<div>
										<label class="label" for="station-phone">Phone Number</label>
										<input id="station-phone" bind:value={stationPhone} placeholder="+44 1481 …" class="input" />
									</div>
									<div class="grid grid-cols-2 gap-2">
										<div>
											<label class="label" for="station-lat">Latitude</label>
											<input id="station-lat" bind:value={stationLat} type="number" step="any" placeholder="49.45" class="input" />
										</div>
										<div>
											<label class="label" for="station-lng">Longitude</label>
											<input id="station-lng" bind:value={stationLng} type="number" step="any" placeholder="-2.58" class="input" />
										</div>
									</div>
								</div>
								<div>
									<div class="flex items-center gap-3">
										<button type="button" onclick={() => (showAddHours = !showAddHours)} class="text-sm text-sky-600 hover:underline">
											{showAddHours ? 'Hide' : 'Set'} Opening Hours
										</button>
										<label class="flex items-center gap-1 text-sm text-gray-700">
											<input type="checkbox" bind:checked={addIs24Hours} class="rounded" />
											Open 24 hours
										</label>
									</div>
									{#if showAddHours && !addIs24Hours}
										<div class="mt-2 space-y-1 rounded border border-gray-200 bg-white p-3">
											{#each DAYS as day}
												<div class="grid grid-cols-[90px_1fr_8px_1fr] items-center gap-1">
													<span class="text-xs capitalize text-gray-700">{day.slice(0, 3)}</span>
													<input type="time" class="input py-1 text-xs"
														value={addHours[day]?.open || ''}
														oninput={(e) => setAddDayOpen(day, e.currentTarget.value)} />
													<span class="text-center text-xs text-gray-400">–</span>
													<input type="time" class="input py-1 text-xs"
														value={addHours[day]?.close || ''}
														oninput={(e) => setAddDayClose(day, e.currentTarget.value)} />
												</div>
											{/each}
										</div>
									{/if}
								</div>
								<button type="submit" disabled={loading} class="btn btn-primary w-full">
									{loading ? 'Adding…' : 'Add Station'}
								</button>
							</form>
						</div>
					{/if}
					{#if data.stations.length === 0 && !showAddForm}
						<p class="text-gray-600">No stations yet. Click "+ New Station" to add one.</p>
					{:else if data.stations.length > 0}
						{#each data.stations as station (station.id)}
							{#if editingStationId === station.id}
								<!-- Inline edit form -->
								<div class="rounded border border-sky-300 bg-sky-50 p-4">
									<h3 class="mb-4 font-semibold text-gray-900">Editing: {station.name}</h3>
									{#if editStationError}
										<div class="mb-3 rounded bg-red-50 p-2 text-sm text-red-800">{editStationError}</div>
									{/if}
									<div class="grid gap-3 sm:grid-cols-2">
										<div>
											<label class="label" for="edit-name-{station.id}">Name <span class="text-red-500">*</span></label>
											<input id="edit-name-{station.id}" bind:value={editStationName} class="input" required />
										</div>
										<div>
											<label class="label" for="edit-type-{station.id}">Type</label>
											<select id="edit-type-{station.id}" bind:value={editStationTypeId} class="input">
												<option value="">-- No Type --</option>
												{#each data.stationTypes as st}
													<option value={st.id}>{st.name}</option>
												{/each}
											</select>
										</div>
										<div>
											<label class="label" for="edit-group-{station.id}">Group <span class="text-red-500">*</span></label>
											<select id="edit-group-{station.id}" bind:value={editStationGroupId} class="input" required>
												<option value="">-- No Group --</option>
												{#each data.groups as group}
													<option value={group.id}>{group.name}</option>
												{/each}
											</select>
										</div>
										<div>
											<label class="label" for="edit-addr-{station.id}">Address</label>
											<input id="edit-addr-{station.id}" bind:value={editStationAddress} class="input" placeholder="Full address" />
										</div>
										<div>
											<label class="label" for="edit-phone-{station.id}">Phone Number</label>
											<input id="edit-phone-{station.id}" bind:value={editStationPhone} class="input" placeholder="+44 1481 …" />
										</div>
										<div class="grid grid-cols-2 gap-2">
											<div>
												<label class="label" for="edit-lat-{station.id}">Latitude</label>
												<input id="edit-lat-{station.id}" bind:value={editStationLat} type="number" step="any" class="input" placeholder="49.45" />
											</div>
											<div>
												<label class="label" for="edit-lng-{station.id}">Longitude</label>
												<input id="edit-lng-{station.id}" bind:value={editStationLng} type="number" step="any" class="input" placeholder="-2.58" />
											</div>
										</div>
									</div>

									<!-- Opening Hours -->
									<div class="mt-3">
										<div class="flex items-center gap-3">
											<button type="button" onclick={() => (showEditHours = !showEditHours)} class="text-sm text-sky-600 hover:underline">
												{showEditHours ? 'Hide' : 'Set'} Opening Hours
											</button>
											<label class="flex items-center gap-1 text-sm text-gray-700">
												<input type="checkbox" bind:checked={editIs24Hours} class="rounded" />
												Open 24 hours
											</label>
										</div>
										{#if showEditHours && !editIs24Hours}
											<div class="mt-2 space-y-1 rounded border border-gray-200 bg-white p-3">
												{#each DAYS as day}
													<div class="grid grid-cols-[90px_1fr_8px_1fr] items-center gap-1">
														<span class="text-xs capitalize text-gray-700">{day.slice(0, 3)}</span>
														<input type="time" class="input py-1 text-xs"
															value={editHours[day]?.open || ''}
															oninput={(e) => setEditDayOpen(day, e.currentTarget.value)} />
														<span class="text-center text-xs text-gray-400">–</span>
														<input type="time" class="input py-1 text-xs"
															value={editHours[day]?.close || ''}
															oninput={(e) => setEditDayClose(day, e.currentTarget.value)} />
													</div>
												{/each}
											</div>
										{/if}
									</div>

									<!-- Photos -->
									<div class="mt-4">
										<p class="label mb-1">Photos</p>
										{#if editStationPhotos.length > 0}
											<div class="mb-2 flex flex-wrap gap-2">
												{#each editStationPhotos as photo (photo.id)}
													<div class="relative">
														<img
															src="/api/stations/{station.id}/photos/{photo.id}"
															alt={photo.originalName}
															class="h-16 w-16 rounded object-cover"
														/>
														<button
															onclick={() => deleteStationPhoto(station.id, photo.id)}
															class="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-white hover:bg-red-600"
															title="Delete photo"
														>×</button>
													</div>
												{/each}
											</div>
										{/if}
										<input
											type="file"
											accept="image/*"
											class="text-sm text-gray-600"
											onchange={(e) => {
												const file = e.currentTarget.files?.[0];
												if (file) handleStationPhotoUpload(station.id, file);
											}}
										/>
									</div>

									<div class="mt-4 flex gap-2">
										<button onclick={cancelEditStation} class="flex-1 rounded border border-gray-300 py-2 text-sm text-gray-600 hover:bg-gray-50">Cancel</button>
										<button
											onclick={() => saveStationEdit(station.id)}
											disabled={editStationLoading}
											class="flex-1 rounded bg-sky-500 py-2 text-sm font-medium text-white hover:bg-sky-600 disabled:opacity-50"
										>{editStationLoading ? 'Saving…' : 'Save'}</button>
									</div>
								</div>
							{:else}
								<!-- Normal station card -->
								<div class="rounded border border-gray-200 p-3">
									<div class="flex items-start justify-between">
										<div>
											<p class="font-medium text-gray-900">{station.name}</p>
											{#if station.address}<p class="text-sm text-gray-600">{station.address}</p>{/if}
											<div class="mt-1 flex flex-wrap items-center gap-1">
												<span class={`text-xs px-2 py-0.5 rounded ${station.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}>
													{station.isActive ? 'Active' : 'Inactive'}
												</span>
												{#if station.stationTypeName}
													<span class="rounded bg-sky-100 px-2 py-0.5 text-xs text-sky-800">{station.stationTypeName}</span>
												{/if}
												{#if station.groupName}
													<span class="rounded bg-purple-100 px-2 py-0.5 text-xs text-purple-800">{station.groupName}</span>
												{/if}
											</div>
										</div>
										<button
											onclick={() => startEditStation(station)}
											class="ml-2 rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
											title="Edit"
										>
											<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
												<path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
											</svg>
										</button>
									</div>
								</div>
							{/if}
						{/each}
					{/if}
				</div>
			</div>

		{/if}

		<!-- Fuel Types Tab -->
		{#if tab === 'fuel-types'}
			<div class="grid gap-8 md:grid-cols-2">
				<div class="card">
					<div class="card-header">
						<h2 class="text-xl font-semibold text-gray-900">Fuel Types ({data.fuelTypes.length})</h2>
					</div>
					<div class="card-body max-h-96 space-y-2 overflow-y-auto">
						{#if data.fuelTypes.length === 0}
							<p class="text-gray-600">No fuel types yet</p>
						{:else}
							{#each data.fuelTypes as fuel (fuel.id)}
								<div class="rounded border border-gray-200 p-3">
									{#if editingFuelId === fuel.id}
										<div class="flex flex-col gap-2">
											<input bind:value={editName} class="input py-1 text-sm" placeholder="Name" />
											<input bind:value={editAbbreviation} class="input py-1 text-sm font-mono" placeholder="Abbreviation" maxlength="10" />
											{#if editError}<p class="text-xs text-red-600">{editError}</p>{/if}
											<div class="flex gap-2">
												<button onclick={cancelEdit} class="flex-1 rounded border border-gray-300 py-1 text-xs text-gray-600 hover:bg-gray-50">Cancel</button>
												<button onclick={() => saveEdit(fuel.id)} disabled={editLoading} class="flex-1 rounded bg-sky-500 py-1 text-xs font-medium text-white hover:bg-sky-600 disabled:opacity-50">
													{editLoading ? 'Saving…' : 'Save'}
												</button>
											</div>
										</div>
									{:else}
										<div class="flex items-start justify-between">
											<div>
												<p class="font-medium text-gray-900">{fuel.name}</p>
												<p class="text-sm text-gray-600">{fuel.category}</p>
												<span class="mt-1 inline-block rounded bg-gray-100 px-2 py-0.5 text-xs font-mono text-gray-800">{fuel.abbreviation}</span>
											</div>
											<button onclick={() => startEdit(fuel)} class="ml-2 rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600" title="Edit">
												<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
													<path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
												</svg>
											</button>
										</div>
									{/if}
								</div>
							{/each}
						{/if}
					</div>
				</div>

				<div class="card">
					<div class="card-header">
						<h2 class="text-xl font-semibold text-gray-900">Add Fuel Type</h2>
					</div>
					<div class="card-body">
						{#if error}<div class="mb-4 rounded-lg bg-red-50 p-3"><p class="text-sm text-red-800">{error}</p></div>{/if}
						{#if success}<div class="mb-4 rounded-lg bg-green-50 p-3"><p class="text-sm text-green-800">{success}</p></div>{/if}
						<form onsubmit={(e) => (e.preventDefault(), addFuelType())} class="space-y-4">
							<div>
								<label class="label" for="fuel-name">Fuel Type Name</label>
								<input id="fuel-name" bind:value={fuelTypeName} placeholder="e.g., Unleaded 95 RON" class="input" required />
							</div>
							<div>
								<label class="label" for="fuel-category">Category</label>
								<select id="fuel-category" bind:value={fuelTypeCategory} class="input">
									<option value="petrol">Petrol</option>
									<option value="diesel">Diesel</option>
									<option value="bio">Bio</option>
									<option value="heating">Heating</option>
									<option value="marine">Marine</option>
								</select>
							</div>
							<div>
								<label class="label" for="fuel-abbr">Abbreviation</label>
								<input id="fuel-abbr" bind:value={abbreviation} placeholder="e.g., UL95" class="input" maxlength="10" required />
							</div>
							<button type="submit" disabled={loading} class="btn btn-primary w-full">
								{loading ? 'Adding…' : 'Add Fuel Type'}
							</button>
						</form>
					</div>
				</div>
			</div>
		{/if}

		<!-- Station Types Tab -->
		{#if tab === 'station-types'}
			<div class="grid gap-8 md:grid-cols-2">
				<div class="card">
					<div class="card-header">
						<h2 class="text-xl font-semibold text-gray-900">Station Types ({data.stationTypes.length})</h2>
					</div>
					<div class="card-body space-y-3">
						{#if typeError}<div class="rounded bg-red-50 p-2 text-sm text-red-800">{typeError}</div>{/if}
						{#if typeSuccess}<div class="rounded bg-green-100 p-2 text-sm text-green-800">{typeSuccess}</div>{/if}
						{#if data.stationTypes.length === 0}
							<p class="text-gray-600">No station types yet.</p>
						{:else}
							{#each data.stationTypes as t (t.id)}
								<div class="rounded border border-gray-200 p-3">
									{#if editingTypeId === t.id}
										<div class="space-y-2">
											<input bind:value={editTypeName} class="input py-1 text-sm" placeholder="Name" />
											<input bind:value={editTypeSlug} class="input py-1 text-sm font-mono" placeholder="slug" />
											<div class="flex items-center gap-3">
												<input type="number" bind:value={editTypeDisplayOrder} class="input w-24 py-1 text-sm" placeholder="Order" />
												<label class="flex items-center gap-1 text-sm">
													<input type="checkbox" bind:checked={editTypeIsActive} class="rounded" />
													Active
												</label>
											</div>
											{#if typeError}<p class="text-xs text-red-600">{typeError}</p>{/if}
											<div class="flex gap-2">
												<button onclick={cancelEditType} class="flex-1 rounded border border-gray-300 py-1 text-xs text-gray-600 hover:bg-gray-50">Cancel</button>
												<button onclick={() => saveTypeEdit(t.id)} disabled={typeLoading} class="flex-1 rounded bg-sky-500 py-1 text-xs font-medium text-white hover:bg-sky-600 disabled:opacity-50">
													{typeLoading ? 'Saving…' : 'Save'}
												</button>
											</div>
										</div>
									{:else}
										<div class="flex items-start justify-between">
											<div>
												<p class="font-medium text-gray-900">{t.name}</p>
												<p class="font-mono text-xs text-gray-500">{t.slug}</p>
												<div class="mt-1 flex flex-wrap gap-1">
													<span class={`text-xs px-2 py-0.5 rounded ${t.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}>
														{t.isActive ? 'Active' : 'Inactive'}
													</span>
													<span class="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-700">order: {t.displayOrder}</span>
													<span class="rounded bg-purple-100 px-2 py-0.5 text-xs text-purple-800">{t.stationCount} stations</span>
												</div>
											</div>
											<div class="ml-2 flex gap-1">
												<button onclick={() => startEditType(t)} class="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600" title="Edit">
													<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
														<path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
													</svg>
												</button>
												<button onclick={() => deleteStationType(t.id, t.name)} class="rounded p-1 text-red-400 hover:bg-red-50 hover:text-red-600" title="Delete">
													<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
														<path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd" />
													</svg>
												</button>
											</div>
										</div>
									{/if}
									<!-- Fuel type assignment checkboxes -->
									<div class="mt-3 border-t border-gray-100 pt-3">
										<p class="mb-2 text-xs font-medium text-gray-700">Allowed Fuel Types</p>
										<div class="flex flex-wrap gap-2">
											{#each data.fuelTypes as fuel (fuel.id)}
												<label class="flex items-center gap-1 text-xs text-gray-700">
													<input
														type="checkbox"
														class="rounded"
														checked={typeAssignments[t.id]?.includes(fuel.id) ?? false}
														onchange={() => toggleFuelAssignment(t.id, fuel.id)}
													/>
													{fuel.name}
												</label>
											{/each}
										</div>
										<button
											onclick={() => saveFuelTypeAssignments(t.id)}
											class="mt-2 rounded bg-sky-500 px-3 py-1 text-xs font-medium text-white hover:bg-sky-600"
										>Save Fuel Types</button>
									</div>
								</div>
							{/each}
						{/if}
					</div>
				</div>

				<div class="card">
					<div class="card-header">
						<h2 class="text-xl font-semibold text-gray-900">Add Station Type</h2>
					</div>
					<div class="card-body">
						<form onsubmit={(e) => (e.preventDefault(), addStationType())} class="space-y-4">
							<div>
								<label class="label" for="type-name">Name <span class="text-red-500">*</span></label>
								<input id="type-name" bind:value={newTypeName} placeholder="e.g., Airport" class="input" required />
								{#if newTypeName}
									<p class="mt-1 font-mono text-xs text-gray-500">Slug: {slugify(newTypeName)}</p>
								{/if}
							</div>
							<button type="submit" disabled={typeLoading} class="btn btn-primary w-full">
								{typeLoading ? 'Adding…' : 'Add Station Type'}
							</button>
						</form>
					</div>
				</div>
			</div>
		{/if}

		<!-- Users Tab -->
		{#if tab === 'users'}
			<div class="card">
				<div class="card-header">
					<h2 class="text-xl font-semibold text-gray-900">User Management ({data.users.length})</h2>
				</div>
				<div class="card-body">
					{#if userRoleError}<div class="mb-4 rounded-lg bg-red-50 p-3"><p class="text-sm text-red-800">{userRoleError}</p></div>{/if}
					{#if userRoleSuccess}<div class="mb-4 rounded-lg bg-green-50 p-3"><p class="text-sm text-green-800">{userRoleSuccess}</p></div>{/if}
					{#if data.users.length === 0}
						<p class="text-gray-600">No users found</p>
					{:else}
						<div class="overflow-x-auto">
							<table class="min-w-full divide-y divide-gray-200">
								<thead>
									<tr>
										<th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Email</th>
										<th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Role</th>
										<th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Submissions</th>
										<th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Joined</th>
										<th class="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Actions</th>
									</tr>
								</thead>
								<tbody class="divide-y divide-gray-200">
									{#each data.users as user (user.id)}
										<tr>
											<td class="whitespace-nowrap px-4 py-3 text-sm text-gray-900">{user.email}</td>
											<td class="whitespace-nowrap px-4 py-3">
												<span class={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${getRoleBadgeClass(user.role)}`}>{user.role}</span>
											</td>
											<td class="whitespace-nowrap px-4 py-3 text-sm text-gray-600">{user.totalSubmissions}</td>
											<td class="whitespace-nowrap px-4 py-3 text-sm text-gray-600">{formatDate(user.createdAt)}</td>
											<td class="whitespace-nowrap px-4 py-3">
												{#if user.id !== data.user?.id}
													<select
														value={user.role}
														onchange={(e) => updateUserRole(user.id, e.currentTarget.value)}
														disabled={userRoleLoading === user.id}
														class="rounded border border-gray-300 px-2 py-1 text-sm focus:border-sky-500 focus:outline-none disabled:opacity-50"
													>
														<option value="user">user</option>
														<option value="provider">provider</option>
														<option value="admin">admin</option>
													</select>
												{:else}
													<span class="text-xs text-gray-400">Cannot edit own role</span>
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
		{/if}

		<!-- Groups Tab -->
		{#if tab === 'groups'}
			<div class="grid gap-8 md:grid-cols-2">
				<div class="card">
					<div class="card-header">
						<h2 class="text-xl font-semibold text-gray-900">Station Groups ({data.groups.length})</h2>
					</div>
					<div class="card-body max-h-96 space-y-2 overflow-y-auto">
						{#if data.groups.length === 0}
							<p class="text-gray-600">No groups yet</p>
						{:else}
							{#each data.groups as group (group.id)}
								<div class="rounded border border-gray-200">
									{#if editingGroupId === group.id}
										<div class="space-y-2 p-3">
											<input bind:value={editGroupName} class="input py-1 text-sm" placeholder="Group name" />
											<textarea bind:value={editGroupDescription} class="input py-1 text-sm" placeholder="Description (optional)" rows="2"></textarea>
											{#if editError}<p class="text-xs text-red-600">{editError}</p>{/if}
											<div class="flex gap-2">
												<button onclick={cancelEditGroup} class="flex-1 rounded border border-gray-300 py-1 text-xs text-gray-600 hover:bg-gray-50">Cancel</button>
												<button onclick={() => saveGroupEdit(group.id)} disabled={editLoading} class="flex-1 rounded bg-sky-500 py-1 text-xs font-medium text-white hover:bg-sky-600 disabled:opacity-50">
													{editLoading ? 'Saving…' : 'Save'}
												</button>
											</div>
										</div>
									{:else}
										<div class="flex items-center justify-between p-3">
											<div class="flex-1">
												<div class="flex items-center gap-2">
													<p class="font-medium text-gray-900">{group.name}</p>
													{#if group.stations.length > 0}
														<span class="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">{group.stations.length} stations</span>
													{/if}
												</div>
												{#if group.description}<p class="text-sm text-gray-600">{group.description}</p>{/if}
											</div>
											<div class="flex items-center gap-1">
												<button onclick={() => toggleGroupExpand(group.id)} class="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600" title={expandedGroups[group.id] ? 'Collapse' : 'Expand'}>
													<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 transition-transform {expandedGroups[group.id] ? 'rotate-180' : ''}" viewBox="0 0 20 20" fill="currentColor">
														<path fill-rule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clip-rule="evenodd" />
													</svg>
												</button>
												<button onclick={() => startEditGroup(group)} class="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600" title="Edit">
													<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
														<path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
													</svg>
												</button>
												<button onclick={() => deleteGroup(group.id)} class="rounded p-1 text-gray-400 hover:bg-red-100 hover:text-red-600" title="Delete">
													<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
														<path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd" />
													</svg>
												</button>
											</div>
										</div>
										{#if expandedGroups[group.id]}
											<div class="border-t border-gray-100 bg-gray-50 p-2">
												{#if group.stations.length === 0}
													<p class="text-sm italic text-gray-500">No stations assigned</p>
												{:else}
													<ul class="space-y-1">
														{#each group.stations as station}
															<li class="flex items-center gap-2 text-sm text-gray-700">
																<span class="h-1.5 w-1.5 rounded-full bg-sky-500"></span>
																{station.name}
															</li>
														{/each}
													</ul>
												{/if}
											</div>
										{/if}
									{/if}
								</div>
							{/each}
						{/if}
					</div>
				</div>

				<div class="card">
					<div class="card-header">
						<h2 class="text-xl font-semibold text-gray-900">Create Group</h2>
					</div>
					<div class="card-body">
						{#if error}<div class="mb-4 rounded-lg bg-red-50 p-3"><p class="text-sm text-red-800">{error}</p></div>{/if}
						{#if success}<div class="mb-4 rounded-lg bg-green-50 p-3"><p class="text-sm text-green-800">{success}</p></div>{/if}
						<form onsubmit={(e) => (e.preventDefault(), addGroup())} class="space-y-4">
							<div>
								<label class="label" for="group-name">Group Name</label>
								<input id="group-name" bind:value={groupName} placeholder="e.g., Co-op" class="input" required />
							</div>
							<div>
								<label class="label" for="group-description">Description (optional)</label>
								<textarea id="group-description" bind:value={groupDescription} placeholder="Description of this station group" class="input" rows="3"></textarea>
							</div>
							<button type="submit" disabled={loading} class="btn btn-primary w-full">
								{loading ? 'Creating…' : 'Create Group'}
							</button>
						</form>
					</div>
				</div>
			</div>
		{/if}
	</div>
</div>
