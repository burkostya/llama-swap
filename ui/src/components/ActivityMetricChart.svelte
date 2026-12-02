<script lang="ts">
  import type { HistogramData } from "../lib/types";
  import { activityChartSettings, type ChartType, type ColorBy, type ActivityChartPoint, type ActivityMetric } from "../lib/activityScatter";
  import HeaderLabel from "./activity-table/HeaderLabel.svelte";
  import ActivityScatter from "./ActivityScatter.svelte";
  import TokenHistogram from "./TokenHistogram.svelte";
  import { Button } from "$lib/components/ui/button/index.js";

  let { metric, points, histogram, chartType, setType, colorBy, colors, hidden }: {
    metric: ActivityMetric;
    chartType: ChartType;
    setType: (type: ChartType) => void;
    colorBy: ColorBy;
    colors: ReadonlyMap<string, string>;
    hidden: ReadonlySet<string>;
    points: ActivityChartPoint[];
    histogram: HistogramData | null | undefined;
  } = $props();

  let settings = $derived(activityChartSettings[metric]);
  let visible = $derived(points.filter((point) => !hidden.has(point[colorBy])));
</script>

<div class="w-full min-w-0">
  <div class="mb-1 flex flex-wrap items-center justify-between gap-2">
    <div class="text-muted-foreground text-sm font-medium">
      <HeaderLabel label={settings.title} tooltip={settings.tooltip} />
    </div>
    <div class="flex" role="group" aria-label="{settings.title} chart type">
      {#each (["scatter", "histogram"] as const) as type}
        <Button
          size="sm"
          variant={chartType === type ? "secondary" : "ghost"}
          class="h-7 px-2 text-xs"
          aria-pressed={chartType === type}
          onclick={() => setType(type)}
        >{type === "scatter" ? "Scatter" : "Histogram"}</Button>
      {/each}
    </div>
  </div>
  {#if chartType === "scatter" && points.length > 0}
    <ActivityScatter points={visible} {metric} {colorBy} {colors} />
  {:else if chartType === "histogram" && histogram}
    <TokenHistogram data={histogram} unit={settings.unit} colorClass={settings.colorClass} />
  {:else}
    <div class="text-muted-foreground py-6 text-center text-sm">{settings.empty}</div>
  {/if}
</div>
