<script lang="ts">
	import '../app.css';
	import Header from '$components/Header.svelte';
	import Footer from '$components/Footer.svelte';
	import { env } from '$env/dynamic/public';

	interface LayoutData {
		user?: {
			id: string;
			email: string;
			username?: string | null;
			role: string;
			reputationScore: number;
		} | null;
	}

	let { children, data }: { children: any; data: LayoutData } = $props();

	// Get Umami config from environment (will be undefined if not set)
	const umamiWebsiteId = env.PUBLIC_UMAMI_WEBSITE_ID;
	const umamiUrl = env.PUBLIC_UMAMI_URL;
</script>

{#if umamiWebsiteId && umamiUrl}
	<script async src={umamiUrl + '/script.js'} data-website-id={umamiWebsiteId} data-cache="false"></script>
{/if}

<div class="flex min-h-screen flex-col">
	<Header user={data.user} />
	<main class="flex-1">
		{@render children()}
	</main>
	<Footer />
</div>
