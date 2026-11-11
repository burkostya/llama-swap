<script lang="ts">
  import type { ActivityStatsData } from "../lib/types";
  import { persistentStore } from "../stores/persistent";
  import { preparePromptChartPoints, prepareGenerationPoints, prepareDraftPoints } from "../lib/activityScatter";
  import ActivityMetricChart from "./ActivityMetricChart.svelte";
  import { ChevronDown, X } from "@lucide/svelte";
  import * as Card from "$lib/components/ui/card/index.js";
  import { Button } from "$lib/components/ui/button/index.js";

  interface Props {
    stats: ActivityStatsData | null;
  }

  let { stats }: Props = $props();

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
  {#if !$histogramCollapsed}
    <div class="mb-3 grid grid-cols-1 gap-6 pt-5 lg:grid-cols-3">
      <ActivityMetricChart metric="prompt" points={promptPoints} histogram={stats?.prompt_histogram} />
      <ActivityMetricChart metric="generation" points={genPoints} histogram={stats?.gen_histogram} />
      <ActivityMetricChart metric="draft" points={draftPoints} histogram={stats?.draft_histogram} />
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
