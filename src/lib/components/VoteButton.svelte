<script lang="ts">
	import { trackEvent } from '$lib/utils/analytics';

	interface Props {
		priceId: string;
		currentVotes: number;
		userVoted: boolean;
	}

	let { priceId, currentVotes, userVoted }: Props = $props();

	let votes = $state(0);
	let isVoted = $state(false);
	let isLoading = $state(false);

	$effect.pre(() => {
		votes = currentVotes;
		isVoted = userVoted;
	});

	async function handleVote() {
		isLoading = true;
		try {
			const response = await fetch(`/api/prices/${priceId}/vote`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ voteType: 'verify' })
			});

			if (!response.ok) {
				const data = await response.json();
				console.error('Vote failed:', data.error);
				trackEvent('price_vote_failed', { price_id: priceId });
				return;
			}

			votes++;
			isVoted = true;
			trackEvent('price_vote_success', { price_id: priceId });
		} catch (err) {
			console.error('Vote error:', err);
			trackEvent('price_vote_error', { price_id: priceId });
		} finally {
			isLoading = false;
		}
	}
</script>

<button
	onclick={handleVote}
	disabled={isLoading || isVoted}
	class={`inline-flex items-center gap-1 rounded px-2 py-1 text-sm transition-colors ${
		isVoted
			? 'bg-green-100 text-green-800 cursor-not-allowed'
			: 'bg-gray-100 text-gray-700 hover:bg-gray-200'
	}`}
>
	<span>✓</span>
	<span>{votes}</span>
</button>
