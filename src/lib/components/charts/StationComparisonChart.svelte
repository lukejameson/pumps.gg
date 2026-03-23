<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { defaultBarOptions, getColorForIndex } from '$lib/utils/chartConfig';

	interface FuelDataset {
		fuelTypeName: string;
		stations: { stationName: string; avgPrice: number }[];
	}

	interface Props {
		datasets: FuelDataset[];
		stationNames: string[];
	}

	let { datasets, stationNames }: Props = $props();

	let canvas: HTMLCanvasElement;
	let chart: import('chart.js').Chart | null = null;

	function buildChartData(ds: FuelDataset[], labels: string[]) {
		return ds.map((fuel, i) => {
			const colors = getColorForIndex(i);
			// Build a price lookup for this fuel type
			const priceMap = new Map(fuel.stations.map((s) => [s.stationName, s.avgPrice]));
			return {
				label: fuel.fuelTypeName,
				data: labels.map((name) => priceMap.get(name) ?? 0),
				backgroundColor: colors.background,
				borderColor: colors.border,
				borderWidth: 1
			};
		});
	}

	onMount(async () => {
		const chartjs = await import('chart.js');
		chartjs.Chart.register(
			chartjs.BarController,
			chartjs.BarElement,
			chartjs.CategoryScale,
			chartjs.LinearScale,
			chartjs.Tooltip,
			chartjs.Legend
		);

		chart = new chartjs.Chart(canvas, {
			type: 'bar',
			data: {
				labels: stationNames,
				datasets: buildChartData(datasets, stationNames)
			},
			options: {
				...defaultBarOptions,
				plugins: {
					...defaultBarOptions.plugins,
					legend: { display: true, position: 'top' }
				}
			}
		});
	});

	onDestroy(() => {
		chart?.destroy();
	});

	$effect(() => {
		if (!chart) return;
		chart.data.labels = stationNames;
		chart.data.datasets = buildChartData(datasets, stationNames) as typeof chart.data.datasets;
		chart.update();
	});
</script>

<canvas bind:this={canvas}></canvas>
