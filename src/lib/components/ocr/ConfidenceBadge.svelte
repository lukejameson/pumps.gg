<script lang="ts">
	let { score }: { score: number | null } = $props();

	function color(s: number | null): string {
		if (s === null) return 'bg-gray-100 text-gray-600';
		if (s >= 80) return 'bg-green-100 text-green-800';
		if (s >= 60) return 'bg-yellow-100 text-yellow-800';
		return 'bg-red-100 text-red-800';
	}
</script>

<span class={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${color(score)}`}>
	{score !== null ? `${score}%` : 'N/A'}
</span>
