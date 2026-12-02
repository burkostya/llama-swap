import { readable } from "svelte/store";
import { periodBounds, type ActivityPeriod } from "../lib/activityPeriod";
import type { ActivityStatsData } from "../lib/types";
import { activityRevision, getActivityStats } from "./api";

interface StatsState {
  data: ActivityStatsData | null;
  error?: string;
}

export function activityStatsFor(model: string | undefined, session: string | undefined, period: ActivityPeriod) {
  return readable<StatsState>({ data: null }, (set, update) => {
    let active = true;
    let loading = false;
    let pending = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastFetch = 0;

    async function refresh() {
      timer = undefined;
      pending = false;
      loading = true;
      lastFetch = Date.now();
      try {
        const data = await getActivityStats(model, session, periodBounds(period));
        if (active) set({ data });
      } catch {
        if (active) update((state) => ({ ...state, error: "Could not load activity statistics." }));
      } finally {
        loading = false;
        if (active && pending) schedule();
      }
    }

    function schedule() {
      if (loading) {
        pending = true;
        return;
      }
      if (timer !== undefined) return;
      timer = setTimeout(refresh, Math.max(0, lastFetch + 1000 - Date.now()));
    }

    // Subscribing delivers the initial revision immediately.
    const unsubscribe = activityRevision.subscribe(schedule);
    const interval = period.kind === "all" || period.kind === "custom" ? undefined : setInterval(schedule, 60000);
    return () => {
      active = false;
      unsubscribe();
      clearTimeout(timer);
      clearInterval(interval);
    };
  });
}
