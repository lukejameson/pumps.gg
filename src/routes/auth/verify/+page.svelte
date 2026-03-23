<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let code = $state('');
	let error = $state<string | null>(null);
	let success = $state<string | null>(null);
	let loading = $state(false);
	let resending = $state(false);
	let lastAutoSubmittedCode = $state<string | null>(null);

	$effect(() => {
		if (code.length === 6 && /^\d{6}$/.test(code) && code !== lastAutoSubmittedCode && !loading) {
			lastAutoSubmittedCode = code;
			handleVerify();
		}
	});

	async function handleVerify() {
		if (loading) return;

		error = null;
		success = null;
		loading = true;

		try {
			const response = await fetch('/api/auth/verify', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ code })
			});

			const result = await response.json();

			if (!response.ok) {
				error = result.error || 'Verification failed';
				lastAutoSubmittedCode = null;
				return;
			}

			success = 'Email verified successfully! Redirecting...';
			setTimeout(() => {
				window.location.href = '/';
			}, 1500);
		} catch (e) {
			error = 'An error occurred. Please try again.';
			lastAutoSubmittedCode = null;
		} finally {
			loading = false;
		}
	}

	async function handleResend() {
		if (resending) return;

		error = null;
		success = null;
		resending = true;

		try {
			const response = await fetch('/api/auth/verify', { method: 'PUT' });
			const result = await response.json();

			if (!response.ok) {
				error = result.error || 'Failed to resend code';
				return;
			}

			success = 'A new verification code has been sent to your email.';
			code = '';
			lastAutoSubmittedCode = null;
		} catch (e) {
			error = 'An error occurred. Please try again.';
		} finally {
			resending = false;
		}
	}

	function handleInput(e: Event) {
		const input = e.target as HTMLInputElement;
		code = input.value.replace(/\D/g, '').slice(0, 6);
	}
</script>

<div class="flex min-h-screen items-center justify-center bg-gray-50 px-4">
	<div class="w-full max-w-md space-y-8">
		<div class="text-center">
			<div class="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-sky-100">
				<svg class="h-6 w-6 text-sky-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
					<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
				</svg>
			</div>
			<h2 class="text-3xl font-bold text-gray-900">Check your email</h2>
			<p class="mt-2 text-sm text-gray-600">We sent a verification code to</p>
			<p class="font-semibold text-gray-900">{data.email}</p>
		<p class="mt-4 text-xs text-gray-500">Can't find it? Check your junk/spam folder for emails from <strong>noreply@gsylabs.gg</strong></p>
		</div>

		<form class="space-y-6" onsubmit={(e) => (e.preventDefault(), handleVerify())}>
			{#if error}
				<div class="rounded-lg bg-red-50 p-4">
					<p class="text-sm text-red-800">{error}</p>
				</div>
			{/if}

			{#if success}
				<div class="rounded-lg bg-green-50 p-4">
					<p class="text-sm text-green-800">{success}</p>
				</div>
			{/if}

			<div>
				<label class="sr-only" for="code">Verification code</label>
				<input
					id="code"
					type="text"
					inputmode="numeric"
					autocomplete="one-time-code"
					placeholder="000000"
					value={code}
					oninput={handleInput}
					maxlength="6"
					disabled={loading}
					class="block w-full rounded-lg border border-gray-300 bg-white px-4 py-4 text-center text-3xl font-bold tracking-[0.5em] text-gray-900 placeholder-gray-300 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500 font-mono"
				/>
			</div>

			<button
				type="submit"
				disabled={loading || code.length !== 6}
				class="btn btn-primary w-full"
			>
				{loading ? 'Verifying...' : 'Verify Email'}
			</button>
		</form>

		<div class="border-t border-gray-200 pt-6 text-center">
			<p class="text-sm text-gray-600">Didn't receive the code?</p>
			<button
				type="button"
				onclick={handleResend}
				disabled={resending}
				class="mt-1 text-sm font-medium text-sky-500 hover:text-sky-600 disabled:text-gray-400"
			>
				{resending ? 'Sending...' : 'Resend code'}
			</button>
		</div>
	</div>
</div>
