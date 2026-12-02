<script lang="ts">
  import { readable } from "svelte/store";
  import { connectionState } from "../stores/theme";
  import { activityStatsFor } from "../stores/activityStats";
  import type { ActivityPeriod } from "../lib/activityPeriod";
  import ActivityPeriodPicker from "./ActivityPeriodPicker.svelte";
  import { persistentStore } from "../stores/persistent";
  import {
    preparePromptChartPoints, prepareGenerationPoints, prepareDraftPoints,
    groupColor, normalizeChartType, type ColorBy, type ChartType,
  } from "../lib/activityScatter";
  import ActivityMetricChart from "./ActivityMetricChart.svelte";
  import { ChevronDown, X } from "@lucide/svelte";
  import * as Card from "$lib/components/ui/card/index.js";
  import { Button } from "$lib/components/ui/button/index.js";

  let { modelId, sessionId }: { modelId?: string; sessionId?: string } = $props();
  let period = $state<ActivityPeriod>({ kind: "all" });
  let source = $derived($connectionState === "connected"
    ? activityStatsFor(modelId, sessionId, period)
    : readable({ data: null, error: "" }));
  let stats = $derived($source.data);
  let colorBy = $state<ColorBy>("model");
  let hidden = $state<Set<string>>(new Set());

  const nf = new Intl.NumberFormat();
  // smaller screens get larger units (e.g. 309.7M) so the numbers don't collide
  const compact = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });
  const items = $derived([
    { label: "Requests", value: stats?.total_requests ?? 0, unit: "completed" },
    { label: "Cached", value: stats?.total_cache_tokens ?? 0, unit: "tokens" },
    { label: "Processed", value: stats?.total_input_tokens ?? 0, unit: "tokens" },
    { label: "Generated", value: stats?.total_output_tokens ?? 0, unit: "tokens" },
  ]);
  const histogramCollapsed = persistentStore<boolean>("activity-histogram-collapsed", false);
  let promptPoints = $derived(preparePromptChartPoints(stats?.prompt_points));
  let genPoints = $derived(prepareGenerationPoints(stats?.gen_points));
  let draftPoints = $derived(prepareDraftPoints(stats?.draft_points));
  const promptType = persistentStore<ChartType>("activity-prompt-chart-type", "scatter");
  const generationType = persistentStore<ChartType>("activity-generation-chart-type", "scatter");
  const draftType = persistentStore<ChartType>("activity-draft-chart-type", "scatter");
  let charts = $derived([
    {
      metric: "prompt", points: promptPoints, histogram: stats?.prompt_histogram,
      type: normalizeChartType($promptType), setType: promptType.set,
    },
    {
      metric: "generation", points: genPoints, histogram: stats?.gen_histogram,
      type: normalizeChartType($generationType), setType: generationType.set,
    },
    {
      metric: "draft", points: draftPoints, histogram: stats?.draft_histogram,
      type: normalizeChartType($draftType), setType: draftType.set,
    },
  ] as const);
  let scatterCharts = $derived(charts.filter((chart) => chart.type === "scatter"));
  let colors = $derived.by(() => {
    const ids = new Set<string>();
    for (const chart of scatterCharts) {
      for (const point of chart.points) ids.add(point[colorBy]);
    }
    return new Map([...ids].sort().map((id) => [id, groupColor(id)]));
  });

  function toggleGroup(id: string) {
    const next = new Set(hidden);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    hidden = next;
  }
</script>

<Card.Root class="relative p-3">
  <Button
    variant="ghost"
    size="icon-xs"
    class="text-muted-foreground absolute right-2 top-2 rounded-full"
    onclick={() => ($histogramCollapsed = !$histogramCollapsed)}
    title={$histogramCollapsed ? "Show charts" : "Hide charts"}
  >
    {#if $histogramCollapsed}
      <ChevronDown />
    {:else}
      <X />
    {/if}
  </Button>
  <div class="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2 pr-7">
    <ActivityPeriodPicker {period} onchange={(value) => (period = value)} />
    {#if !$histogramCollapsed && scatterCharts.length}
      <label class="flex items-center gap-2 text-xs">
        Color by
        <select aria-label="Color by" class="rounded-md border bg-background px-2 py-1 text-foreground" bind:value={colorBy} onchange={() => (hidden = new Set())}>
          <option value="model">Model</option>
          <option value="session_id">Session</option>
        </select>
      </label>
    {/if}
  </div>
  {#if $source.error}<div role="alert" class="text-sm text-destructive">{$source.error}</div>{/if}
  {#if !$histogramCollapsed}
    {#if colors.size}
      <div role="group" aria-label="Scatter legend" class="mb-2 flex max-h-24 flex-wrap gap-1 overflow-y-auto p-1">
        {#each colors as [id, color] (id)}
          {@const label = id || (colorBy === "session_id" ? "No session" : "Unknown model")}
          <Button size="sm" variant="ghost" class="h-7 min-w-0 max-w-full gap-1.5 px-2 text-xs"
            aria-pressed={!hidden.has(id)} title={label} onclick={() => toggleGroup(id)}>
            <span class="size-2.5 shrink-0 rounded-full" style:background-color={color}></span>
            <span class="truncate" class:line-through={hidden.has(id)}>{label}</span>
          </Button>
        {/each}
      </div>
    {/if}
    <div class="mb-3 grid grid-cols-1 gap-6 lg:grid-cols-3">
      {#each charts as chart (chart.metric)}
        <ActivityMetricChart metric={chart.metric} points={chart.points} histogram={chart.histogram}
          chartType={chart.type} setType={chart.setType} {colorBy} {colors} {hidden} />
      {/each}
    </div>
  {/if}
  <div class="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
    {#each items as item}
      <div class="min-w-0">
        <div class="text-muted-foreground text-xs uppercase tracking-wider">{item.label}</div>
        <div class="text-sm">
          <span class="font-semibold lg:hidden" title={nf.format(item.value)}>{compact.format(item.value)}</span>
          <span class="hidden font-semibold lg:inline">{nf.format(item.value)}</span>
          {item.unit}
        </div>
      </div>
    {/each}
  </div>
</Card.Root>
