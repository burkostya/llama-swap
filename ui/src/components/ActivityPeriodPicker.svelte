<script lang="ts">
  import { periodLabels, type ActivityPeriod } from "../lib/activityPeriod";
  import { Button } from "$lib/components/ui/button/index.js";

  let { period, onchange }: { period: ActivityPeriod; onchange: (value: ActivityPeriod) => void } = $props();
  let editing = $state(false);
  let start = $state("");
  let end = $state("");
  let error = $state("");

  function select(kind: ActivityPeriod["kind"]) {
    editing = kind === "custom";
    error = "";
    if (kind !== "custom") onchange({ kind });
  }

  function apply(event: SubmitEvent) {
    event.preventDefault();
    const from = new Date(start);
    const to = new Date(end);
    if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime())) {
      error = "Enter both a start and an end time.";
    } else if (from > to) {
      error = "Start must be on or before end.";
    } else {
      error = "";
      onchange({ kind: "custom", start: from.toISOString(), end: to.toISOString() });
    }
  }
</script>

<label class="flex items-center gap-2 text-xs">
  Period
  <select aria-label="Period" class="rounded-md border bg-background px-2 py-1 text-foreground"
    value={editing ? "custom" : period.kind}
    onchange={(event) => select(event.currentTarget.value as ActivityPeriod["kind"])}>
    {#each Object.entries(periodLabels) as [kind, label]}
      <option value={kind}>{label}</option>
    {/each}
  </select>
</label>
{#if editing}
  <form class="flex min-w-0 flex-wrap items-center gap-2 text-xs" onsubmit={apply} novalidate>
    <label>From <input type="datetime-local" step="1" bind:value={start} class="rounded-md border bg-background p-1" /></label>
    <label>To <input type="datetime-local" step="1" bind:value={end} class="rounded-md border bg-background p-1" /></label>
    <Button size="sm" variant="secondary" type="submit">Apply</Button>
    {#if error}<span role="alert" class="text-destructive">{error}</span>{/if}
    {#if period.kind !== "custom" || new Date(start).getTime() !== Date.parse(period.start) || new Date(end).getTime() !== Date.parse(period.end)}
      <span class="text-muted-foreground">Showing {period.kind === "custom"
        ? `${new Date(period.start).toLocaleString()} – ${new Date(period.end).toLocaleString()}`
        : periodLabels[period.kind]}</span>
    {/if}
  </form>
{/if}
