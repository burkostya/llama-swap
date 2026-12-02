import { afterEach, expect, it, vi } from "vitest";
import { activityStatsFor } from "./activityStats";
import { activityRevision } from "./api";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("refreshes rolling bounds while idle and coalesces activity events", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-06-05T12:00:00Z"));
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
  vi.stubGlobal("fetch", fetch);
  const stop = activityStatsFor("model A", "chat", { kind: "hour" }).subscribe(() => {});
  try {
    await vi.advanceTimersByTimeAsync(0);
    activityRevision.update((n) => n + 1);
    activityRevision.update((n) => n + 1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetch).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(59001);
    expect(fetch).toHaveBeenCalledTimes(3);
    const query = new URL(fetch.mock.lastCall![0], "http://localhost").searchParams;
    expect(query.get("model")).toBe("model A");
    expect(query.get("session_id")).toBe("chat");
    const start = Date.parse(query.get("start")!);
    const end = Date.parse(query.get("end")!);
    expect(end - start).toBe(3600000);
    expect(Math.abs(end - Date.now())).toBeLessThan(10);
  } finally {
    stop();
  }
  await vi.advanceTimersByTimeAsync(60000);
  expect(fetch).toHaveBeenCalledTimes(3);
});

it("drops a pending refresh when the selected scope is replaced", async () => {
  vi.useFakeTimers();
  let resolve!: (response: Response) => void;
  vi.stubGlobal("fetch", vi.fn().mockImplementationOnce(() => new Promise<Response>((done) => { resolve = done; }))
    .mockResolvedValue({ ok: true, json: async () => ({ total_requests: 2 }) }));
  const render = vi.fn();
  const old = activityStatsFor(undefined, undefined, { kind: "all" }).subscribe(render);
  await vi.advanceTimersByTimeAsync(0);
  old();
  const current = activityStatsFor(undefined, "new session", { kind: "day" }).subscribe(render);
  try {
    await vi.advanceTimersByTimeAsync(0);
    expect(render).toHaveBeenLastCalledWith({ data: { total_requests: 2 } });
    resolve(Response.json({ total_requests: 100 }));
    await vi.advanceTimersByTimeAsync(1);
    expect(render).toHaveBeenLastCalledWith({ data: { total_requests: 2 } });
  } finally {
    current();
  }
});
