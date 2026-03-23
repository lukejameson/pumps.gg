<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { defaultLineOptions, getColorForIndex } from '$lib/utils/chartConfig';

	interface HistoricalPoint {
		date: string;
		avgPrice: number;
	}

	interface Dataset {
		fuelTypeName: string;
		points: HistoricalPoint[];
	}

	interface Props {
		datasets: Dataset[];
		title?: string;
	}

	let { datasets, title = 'Price History' }: Props = $props();

	let canvas: HTMLCanvasElement;
	let chart: import('chart.js').Chart | null = null;

	function buildDatasets(ds: Dataset[]) {
		return ds.map((d, i) => {
			const colors = getColorForIndex(i);
			return {
				label: d.fuelTypeName,
				data: d.points.map((p) => ({ x: p.date, y: p.avgPrice })),
				borderColor: colors.border,
				backgroundColor: colors.background,
				borderWidth: 2,
				pointRadius: 3,
				pointHoverRadius: 5,
				tension: 0.3,
				fill: false
			};
		});
	}

	onMount(async () => {
		const chartjs = await import('chart.js');
		await import('chartjs-adapter-date-fns');

		chartjs.Chart.register(
			chartjs.LineController,
			chartjs.LineElement,
			chartjs.PointElement,
			chartjs.LinearScale,
			chartjs.TimeScale,
			chartjs.Tooltip,
			chartjs.Legend
		);

		chart = new chartjs.Chart(canvas, {
			type: 'line',
			data: { datasets: buildDatasets(datasets) },
			options: {
				...defaultLineOptions,
				plugins: {
					...defaultLineOptions.plugins,
					title: {
						display: !!title,
						text: title,
						font: { size: 14 }
					}
				}
			}
		});
	});

	onDestroy(() => {
		chart?.destroy();
	});

	$effect(() => {
		if (!chart) return;
		chart.data.datasets = buildDatasets(datasets) as typeof chart.data.datasets;
		chart.update();
	});
</script>

<canvas bind:this={canvas}></canvas>
