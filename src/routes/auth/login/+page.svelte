<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { trackEvent } from '$lib/utils/analytics';

	let email = $state('');
	let password = $state('');
	let error = $state('');
	let loading = $state(false);

	async function handleLogin() {
		loading = true;
		error = '';

		try {
			const response = await fetch('/api/auth/login', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ email, password })
			});

			const data = await response.json();

			if (!response.ok) {
				error = data.error || 'Login failed';
				trackEvent('login_failed', { reason: data.error || 'unknown' });
				return;
			}

			trackEvent('login_success');
			await invalidateAll();
			await goto('/');
		} catch (err) {
			error = 'An error occurred. Please try again.';
			trackEvent('login_error');
		} finally {
			loading = false;
		}
	}
</script>

<div class="flex min-h-screen items-center justify-center bg-gray-50 px-4">
	<div class="w-full max-w-md space-y-8">
		<div class="text-center">
			<h2 class="text-3xl font-bold text-gray-900">Sign in</h2>
		</div>

		<form class="space-y-6" onsubmit={(e) => (e.preventDefault(), handleLogin())}>
			{#if error}
				<div class="rounded-lg bg-red-50 p-4">
					<p class="text-sm text-red-800">{error}</p>
				</div>
			{/if}

			<div>
				<label class="label" for="email">Email</label>
				<input
					id="email"
					type="email"
					required
					bind:value={email}
					class="input"
					placeholder="you@example.com"
				/>
			</div>

			<div>
				<label class="label" for="password">Password</label>
				<input
					id="password"
					type="password"
					required
					bind:value={password}
					class="input"
					placeholder="••••••••"
				/>
			</div>

			<button
				type="submit"
				disabled={loading}
				class="btn btn-primary w-full"
			>
				{loading ? 'Signing in...' : 'Sign in'}
			</button>
		</form>

		<p class="text-center text-sm text-gray-600">
			Don't have an account?
			<a href="/auth/register" class="text-sky-500 hover:text-sky-600">Sign up</a>
		</p>
	</div>
</div>
