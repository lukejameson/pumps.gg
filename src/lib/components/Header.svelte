<script lang="ts">
interface User {
		id: string;
		email: string;
		role: string;
	}

	interface Props {
		user?: User | null;
	}

	let { user }: Props = $props();
	let dropdownOpen = $state(false);

	async function handleLogout() {
		await fetch('/api/auth/logout', { method: 'POST' });
		window.location.href = '/';
	}

	function getInitials(email: string) {
		return email.slice(0, 2).toUpperCase();
	}
</script>

<svelte:window onclick={(e) => {
	if (!(e.target as HTMLElement).closest('.avatar-menu')) dropdownOpen = false;
}} />

<header class="sticky top-0 z-50 border-b border-gray-200 bg-white/95 backdrop-blur">
	<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
		<div class="flex h-16 items-center justify-between">
			<a href="/" class="text-2xl font-bold">pumps.gg</a>

			<div class="flex items-center gap-3">
				<a href="/stats" class="hidden sm:inline text-sm text-gray-600 hover:text-gray-900 px-2 py-1 rounded hover:bg-gray-100 transition-colors">Stats</a>
				{#if user}
					{#if user.role === 'admin'}
						<a href="/admin" class="text-sm font-medium text-gray-600 hover:text-gray-900">Admin</a>
					{/if}

					<div class="avatar-menu relative">
						<button
							onclick={() => (dropdownOpen = !dropdownOpen)}
							class="flex h-9 w-9 items-center justify-center rounded-full bg-sky-500 text-sm font-semibold text-white hover:bg-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2"
						>
							{getInitials(user.email)}
						</button>

						{#if dropdownOpen}
							<div class="absolute right-0 mt-2 w-56 rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
								<div class="border-b border-gray-100 px-4 py-3">
									<p class="text-xs text-gray-500">Signed in as</p>
									<p class="truncate text-sm font-medium text-gray-900">{user.email}</p>
								</div>
								<a
									href="/profile"
									onclick={() => (dropdownOpen = false)}
									class="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
								>
									Profile
								</a>
								<button
									onclick={handleLogout}
									class="block w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-gray-50"
								>
									Logout
								</button>
							</div>
						{/if}
					</div>
				{:else}
					<a href="/auth/login" class="btn btn-secondary">Login</a>
					<a href="/auth/register" class="btn btn-primary hidden sm:inline-block">Sign up</a>
				{/if}
			</div>
		</div>
	</div>
</header>
