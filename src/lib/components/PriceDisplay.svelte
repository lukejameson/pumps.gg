<script lang="ts">
	interface Props {
		price: number;
		showUser?: boolean;
		showTimestamp?: boolean;
		userName?: string;
		timestamp?: string;
	}

	let { price, showUser = false, showTimestamp = false, userName, timestamp }: Props = $props();

	function formatPrice(pricePence: number | string): string {
		return `${Math.round(Number(pricePence) * 10) / 10}p`;
	}

	function formatDate(dateString: string): string {
		const date = new Date(dateString);
		const now = new Date();
		const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

		if (seconds < 60) return 'just now';
		if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
		if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
		if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;

		return date.toLocaleDateString();
	}
</script>

<div class="space-y-1">
	<p class="text-lg font-semibold text-gray-900">{formatPrice(price)}</p>
	{#if showUser && userName}
		<p class="text-sm text-gray-600">by {userName}</p>
	{/if}
	{#if showTimestamp && timestamp}
		<p class="text-xs text-gray-500">{formatDate(timestamp)}</p>
	{/if}
</div>
