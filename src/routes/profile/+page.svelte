<script lang="ts">
	import { trackEvent } from '$lib/utils/analytics';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';

	interface User {
		id: string;
		email: string;
		username?: string | null;
		reputationScore: number;
		totalSubmissions: number;
		verifiedSubmissions: number;
		createdAt: string;
	}

	interface PageData {
		user: User;
		submissions: any[];
	}

	interface FormResult {
		success?: boolean;
		message?: string;
		error?: string;
		field?: string;
	}

	let { data, form }: { data: PageData; form: FormResult | null } = $props();

	let isEditingProfile = $state(false);
	let isChangingPassword = $state(false);
	let isSubmittingUsername = $state(false);
	let isSubmittingPassword = $state(false);
	let toastMessage = $state('');
	let toastType = $state<'success' | 'error'>('success');
	let showToast = $state(false);

	$effect(() => {
		trackEvent('profile_viewed');
	});

	$effect(() => {
		if (form) {
			if (form.success) {
				showToastMessage(form.message || 'Success', 'success');
				if (form.user) {
					invalidateAll();
				}
				if (form.success && isEditingProfile) {
					isEditingProfile = false;
				}
				if (form.success && isChangingPassword) {
					isChangingPassword = false;
				}
			} else if (form.error) {
				showToastMessage(form.error, 'error');
			}
		}
	});

	function showToastMessage(message: string, type: 'success' | 'error') {
		toastMessage = message;
		toastType = type;
		showToast = true;
		setTimeout(() => {
			showToast = false;
		}, 3000);
	}

	function getAccuracyPercentage(): number {
		if (data.user.totalSubmissions === 0) return 0;
		return Math.round((data.user.verifiedSubmissions / data.user.totalSubmissions) * 100);
	}

	function formatDate(dateString: string): string {
		return new Date(dateString).toLocaleDateString();
	}

	function formatPrice(pricePence: number | string): string {
		return `${Number(pricePence)}p`;
	}

	function toggleEditProfile() {
		isEditingProfile = !isEditingProfile;
		isChangingPassword = false;
	}

	function toggleChangePassword() {
		isChangingPassword = !isChangingPassword;
		isEditingProfile = false;
	}
</script>

<div class="min-h-screen bg-gray-50">
	<div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
		<!-- Toast Notification -->
		{#if showToast}
			<div
				class="fixed right-4 top-4 z-50 rounded-lg px-6 py-3 text-white shadow-lg transition-all duration-300 {toastType === 'success' ? 'bg-green-500' : 'bg-red-500'}"
			>
				{toastMessage}
			</div>
		{/if}

		<!-- Profile Header -->
		<div class="mb-8 rounded-lg bg-white p-6 shadow-sm">
			<div class="flex items-start justify-between">
				<div>
					<h1 class="text-3xl font-bold text-gray-900">{data.user.username || data.user.email}</h1>
					<p class="mt-1 text-gray-600">{data.user.email}</p>
					<p class="mt-2 text-sm text-gray-500">Member since {formatDate(data.user.createdAt)}</p>
				</div>
				<div class="text-right">
					<div class="text-4xl font-bold text-sky-500">{data.user.reputationScore}</div>
					<p class="text-sm text-gray-600">Reputation Score</p>
				</div>
			</div>

			<!-- Action Buttons -->
			<div class="mt-6 flex gap-3">
				<button
					onclick={toggleEditProfile}
					class="rounded-md bg-sky-500 px-4 py-2 text-sm font-medium text-white hover:bg-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2"
				>
					{isEditingProfile ? 'Cancel' : 'Edit Profile'}
				</button>
				<button
					onclick={toggleChangePassword}
					class="rounded-md bg-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-300 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2"
				>
					{isChangingPassword ? 'Cancel' : 'Change Password'}
				</button>
			</div>
		</div>

		<!-- Edit Profile Form -->
		{#if isEditingProfile}
			<div class="mb-8 rounded-lg bg-white p-6 shadow-sm">
				<h2 class="mb-4 text-xl font-semibold text-gray-900">Edit Profile</h2>
				<form
					method="POST"
					action="?/updateUsername"
					use:enhance={() => {
						isSubmittingUsername = true;
						return async ({ result }) => {
							isSubmittingUsername = false;
							if (result.type === 'success') {
								const data = result.data as FormResult;
								if (data?.success) {
									showToastMessage(data.message || 'Username updated successfully', 'success');
									isEditingProfile = false;
									invalidateAll();
								} else if (data?.error) {
									showToastMessage(data.error, 'error');
								}
							} else if (result.type === 'failure') {
								const data = result.data as FormResult;
								if (data?.error) {
									showToastMessage(data.error, 'error');
								}
							}
						};
					}}
				>
					<div class="space-y-4">
						<div>
							<label for="username" class="block text-sm font-medium text-gray-700">
								Username
							</label>
							<input
								type="text"
								id="username"
								name="username"
								value={data.user.username || ''}
								minlength="3"
								maxlength="30"
								pattern="[a-zA-Z0-9_-]+"
								required
								class="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-sky-500 focus:outline-none focus:ring-sky-500 sm:text-sm"
								placeholder="Enter username (3-30 chars, alphanumeric + _ -)"
							/>
							<p class="mt-1 text-xs text-gray-500">
								3-30 characters, letters, numbers, underscores, and hyphens only
							</p>
						</div>

						<div class="flex gap-3">
							<button
								type="submit"
								disabled={isSubmittingUsername}
								class="rounded-md bg-sky-500 px-4 py-2 text-sm font-medium text-white hover:bg-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
							>
								{#if isSubmittingUsername}
									Saving...
								{:else}
									Save Changes
								{/if}
							</button>
							<button
								type="button"
								onclick={() => isEditingProfile = false}
								class="rounded-md bg-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-300 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2"
							>
								Cancel
							</button>
						</div>
					</div>
				</form>
			</div>
		{/if}

		<!-- Change Password Form -->
		{#if isChangingPassword}
			<div class="mb-8 rounded-lg bg-white p-6 shadow-sm">
				<h2 class="mb-4 text-xl font-semibold text-gray-900">Change Password</h2>
				<form
					method="POST"
					action="?/changePassword"
					use:enhance={() => {
						isSubmittingPassword = true;
						return async ({ result }) => {
							isSubmittingPassword = false;
							if (result.type === 'success') {
								const data = result.data as FormResult;
								if (data?.success) {
									showToastMessage(data.message || 'Password changed successfully', 'success');
									isChangingPassword = false;
								} else if (data?.error) {
									showToastMessage(data.error, 'error');
								}
							} else if (result.type === 'failure') {
								const data = result.data as FormResult;
								if (data?.error) {
									showToastMessage(data.error, 'error');
								}
							}
						};
					}}
				>
					<div class="space-y-4">
						<div>
							<label for="currentPassword" class="block text-sm font-medium text-gray-700">
								Current Password
							</label>
							<input
								type="password"
								id="currentPassword"
								name="currentPassword"
								required
								class="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-sky-500 focus:outline-none focus:ring-sky-500 sm:text-sm"
								placeholder="Enter your current password"
							/>
						</div>

						<div>
							<label for="newPassword" class="block text-sm font-medium text-gray-700">
								New Password
							</label>
							<input
								type="password"
								id="newPassword"
								name="newPassword"
								minlength="8"
								required
								class="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-sky-500 focus:outline-none focus:ring-sky-500 sm:text-sm"
								placeholder="Enter new password (min 8 chars)"
							/>
							<p class="mt-1 text-xs text-gray-500">
								Minimum 8 characters with at least one uppercase, one lowercase, and one number
							</p>
						</div>

						<div>
							<label for="confirmPassword" class="block text-sm font-medium text-gray-700">
								Confirm New Password
							</label>
							<input
								type="password"
								id="confirmPassword"
								name="confirmPassword"
								minlength="8"
								required
								class="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-sky-500 focus:outline-none focus:ring-sky-500 sm:text-sm"
								placeholder="Confirm your new password"
							/>
						</div>

						<div class="flex gap-3">
							<button
								type="submit"
								disabled={isSubmittingPassword}
								class="rounded-md bg-sky-500 px-4 py-2 text-sm font-medium text-white hover:bg-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
							>
								{#if isSubmittingPassword}
									Changing...
								{:else}
									Change Password
								{/if}
							</button>
							<button
								type="button"
								onclick={() => isChangingPassword = false}
								class="rounded-md bg-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-300 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2"
							>
								Cancel
							</button>
						</div>
					</div>
				</form>
			</div>
		{/if}

		<!-- Stats Grid -->
		<div class="mb-8 grid gap-4 md:grid-cols-3">
			<div class="rounded-lg bg-white p-6 shadow-sm">
				<div class="text-sm text-gray-600">Total Submissions</div>
				<div class="mt-2 text-3xl font-bold text-gray-900">{data.user.totalSubmissions}</div>
			</div>
			<div class="rounded-lg bg-white p-6 shadow-sm">
				<div class="text-sm text-gray-600">Verified Submissions</div>
				<div class="mt-2 text-3xl font-bold text-green-600">{data.user.verifiedSubmissions}</div>
			</div>
			<div class="rounded-lg bg-white p-6 shadow-sm">
				<div class="text-sm text-gray-600">Accuracy Rate</div>
				<div class="mt-2 text-3xl font-bold text-gray-900">{getAccuracyPercentage()}%</div>
			</div>
		</div>

		<!-- Recent Submissions -->
		<div class="card">
			<div class="card-header">
				<h2 class="text-xl font-semibold text-gray-900">Recent Submissions</h2>
			</div>
			<div class="card-body">
				{#if data.submissions.length === 0}
					<p class="text-gray-600">No submissions yet. <a href="/submit" class="text-sky-500 hover:text-sky-600">Submit your first price</a></p>
				{:else}
					<div class="space-y-4">
						{#each data.submissions as submission (submission.id)}
							<div class="border-b border-gray-200 pb-4 last:border-0">
								<div class="flex items-center justify-between">
									<div>
										<p class="font-medium text-gray-900">{formatPrice(submission.pricePence)}</p>
										<p class="text-sm text-gray-500">{new Date(submission.submittedAt).toLocaleDateString()}</p>
									</div>
									<div class="flex items-center gap-2">
										{#if submission.isOfficial}
											<span class="badge badge-official">Official</span>
										{:else if submission.verifiedByVotes}
											<span class="badge badge-verified">Verified</span>
										{:else}
											<span class="badge badge-community">Pending</span>
										{/if}
									</div>
								</div>
							</div>
						{/each}
					</div>
				{/if}
			</div>
		</div>
	</div>
</div>
