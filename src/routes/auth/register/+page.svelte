<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { trackEvent } from '$lib/utils/analytics';

	let email = $state('');
	let password = $state('');
	let passwordConfirm = $state('');
	let error = $state('');
	let loading = $state(false);

	async function handleRegister() {
		loading = true;
		error = '';

		if (password !== passwordConfirm) {
			error = 'Passwords do not match';
			trackEvent('register_validation_error', { type: 'password_mismatch' });
			loading = false;
			return;
		}

		if (password.length < 8) {
			error = 'Password must be at least 8 characters';
			trackEvent('register_validation_error', { type: 'password_too_short' });
			loading = false;
			return;
		}

		try {
			const response = await fetch('/api/auth/register', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ email, password })
			});

			const data = await response.json();

			if (!response.ok) {
				error = data.error || 'Registration failed';
				trackEvent('register_failed', { reason: data.error || 'unknown' });
				return;
			}

			trackEvent('register_success');
			await invalidateAll();
			if (data.requiresVerification) {
				await goto('/auth/verify');
			} else {
				await goto('/');
			}
		} catch (err) {
			error = 'An error occurred. Please try again.';
			trackEvent('register_error');
		} finally {
			loading = false;
		}
	}
</script>

<div class="flex min-h-screen items-center justify-center bg-gray-50 px-4">
	<div class="w-full max-w-md space-y-8">
		<div class="text-center">
			<h2 class="text-3xl font-bold text-gray-900">Create account</h2>
		</div>

		<form class="space-y-6" onsubmit={(e) => (e.preventDefault(), handleRegister())}>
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

			<div>
				<label class="label" for="password-confirm">Confirm Password</label>
				<input
					id="password-confirm"
					type="password"
					required
					bind:value={passwordConfirm}
					class="input"
					placeholder="••••••••"
				/>
			</div>

			<button
				type="submit"
				disabled={loading}
				class="btn btn-primary w-full"
			>
				{loading ? 'Creating account...' : 'Sign up'}
			</button>
		</form>

		<p class="text-center text-sm text-gray-600">
			Already have an account?
			<a href="/auth/login" class="text-sky-500 hover:text-sky-600">Sign in</a>
		</p>
	</div>
</div>
