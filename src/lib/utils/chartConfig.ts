import type { ChartOptions } from 'chart.js';

export const defaultLineOptions: ChartOptions<'line'> = {
	responsive: true,
	maintainAspectRatio: false,
	interaction: {
		mode: 'index',
		intersect: false
	},
	plugins: {
		legend: {
			display: true,
			position: 'top'
		},
		tooltip: {
			callbacks: {
				label(context) {
					const val = context.parsed.y ?? 0;
					return `${context.dataset.label}: ${val.toFixed(1)}p`;
				}
			}
		}
	},
	scales: {
		x: {
			type: 'time',
			time: {
				unit: 'day',
				displayFormats: {
					day: 'dd MMM'
				}
			},
			grid: { display: false }
		},
		y: {
			grid: { color: 'rgba(0,0,0,0.05)' },
			ticks: {
				callback(value) {
					return `${value}p`;
				}
			}
		}
	}
};

export const defaultBarOptions: ChartOptions<'bar'> = {
	responsive: true,
	maintainAspectRatio: false,
	plugins: {
		legend: { display: false },
		tooltip: {
			callbacks: {
				label(context) {
					return `${(context.parsed.y ?? 0).toFixed(1)}p`;
				}
			}
		}
	},
	scales: {
		x: { grid: { display: false } },
		y: {
			grid: { color: 'rgba(0,0,0,0.05)' },
			ticks: {
				callback(value) {
					return `${value}p`;
				}
			}
		}
	}
};

// Color palette for fuel types
export const fuelTypeColors: Record<string, { border: string; background: string }> = {};

const colorPool = [
	{ border: 'rgb(34, 197, 94)', background: 'rgba(34, 197, 94, 0.15)' },
	{ border: 'rgb(30, 30, 30)', background: 'rgba(30, 30, 30, 0.15)' },
	{ border: 'rgb(249, 115, 22)', background: 'rgba(249, 115, 22, 0.15)' },
	{ border: 'rgb(14, 165, 233)', background: 'rgba(14, 165, 233, 0.15)' },
	{ border: 'rgb(168, 85, 247)', background: 'rgba(168, 85, 247, 0.15)' },
	{ border: 'rgb(236, 72, 153)', background: 'rgba(236, 72, 153, 0.15)' }
];

export function getColorForIndex(index: number) {
	return colorPool[index % colorPool.length];
}
