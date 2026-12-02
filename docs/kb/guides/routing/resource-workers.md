---
title: Exclusive resources and polling workers
summary: Start generic polling workers from demand heartbeats and hand exclusive resources over only after confirmed graceful shutdown.
category: guides
tags: [resources, gpu, worker, queue, demand, graceful, shutdown]
config_keys: [routing.router.use, routing.router.settings.resources, models.*.activation, models.*.resources, models.*.drain, models.*.runtime]
updated: 2026-10-15
---

# Exclusive resources and polling workers

The Linux `resources` router supervises foreground backends that share named
exclusive resources. Resource parameters are administrator-defined strings,
not detected hardware or a guarantee of GPU isolation. Every conflicting
backend must participate in this one supervisor.

```yaml
routing:
  router:
    use: resources
    settings:
      resources:
        stateDir: /var/lib/llama-swap/resources
        demandTimeout: 30s
        pools:
          gpu0:
            parameters: {device: GPU-uuid-0}
          gpu1:
            parameters: {device: GPU-uuid-1}
models:
  worker-a:
    cmd: worker-a --port ${PORT}
    activation: demand
    resources: [gpu0]
    env: ["WORKER_GPU=${RESOURCE:gpu0.device}"]
    drain: {signal: SIGTERM, target: process, timeout: 120s, onTimeout: block}
  worker-b:
    cmd: worker-b --port ${PORT}
    activation: demand
    resources: [gpu0, gpu1]
```

Each backend's complete resource set is reserved before start. Disjoint sets
run concurrently. `${RESOURCE:name.parameter}` works in `cmd`, `cmdStop` and
`env`; command substitution happens after argv parsing. References to
unassigned resources or missing parameters fail configuration validation.

`activation` defaults to `request` (HTTP-triggered), `demand` permits only
external demand, and `both` permits either. A demand-only worker's health/status
polling does not start it. Group/matrix rules are inactive in this routing mode.
Existing configs without resources keep their original semantics.

## Report work

The main application owns its job queue. Every 10 seconds it reports whether
there is work for a configured backend:

```bash
curl --fail-with-body -X PUT http://127.0.0.1:8080/api/resources/demand \
  -H 'Content-Type: application/json' \
  --data '{"model":"worker-a","source":"service-a","hasWork":true}'
```

Use the configured API authentication when enabled. This request returns
immediately with `model`, `generation`, `state`, `queuePosition`, `resources`,
`sources` (expiry timestamps), and `inflight`. Repeat `true` to renew one source;
it does not add queue entries. Send `false` to withdraw that source. Multiple
sources are combined. An expired heartbeat withdraws demand; it does not prove
that a running worker released the resource.

A queued competitor closes the current owner's admission. If the owner is
still starting, live HTTP requests already waiting for it can complete once
it passes its readiness check. Cancellation of all those requests lets the
drain start early. Later requests to the owner wait for its next activation
after the competitor gets the resources.

The supervisor waits for accepted HTTP work to finish before requesting
graceful shutdown. The worker then stops polling for new jobs, finishes
accepted work, releases its devices, and exits. Workers started solely by
demand can receive the drain signal during startup. FIFO with per-model
priorities orders activations. A fresh `true` report or a new HTTP request
can requeue a worker for another activation.

## Pause workers

`POST /api/models/pause` rejects new local inference and demand heartbeats
with HTTP 503, clears queued work and prior demand, and gracefully drains every
worker. The pause response waits until each process group and any Docker
container have stopped and their ownership is released. A long-running or
blocked worker can therefore keep the pause request open. `GET /api/resources`
remains available to inspect it, and the generation-checked force-stop below
can be used when appropriate. Resources are never released just because the
drain timeout expires.

`POST /api/models/resume` waits for a pending pause to finish. After resume,
send a fresh `hasWork: true` heartbeat (or a new HTTP request for a worker
configured for request activation); demand from before pause is not replayed.

## Graceful completion and troubleshooting

The default signal is SIGTERM to the main process, leaving child calculations
alive. If `cmdStop` is configured it replaces the signal. Returning from
`cmdStop` is only acknowledgment, not proof of shutdown. Use foreground
commands; container/service wrappers must wait for the actual backend to exit.
Daemonizing or escaping the managed process group is unsupported.

After the drain timeout (default 120s), the backend is `blocked`. No automatic
SIGKILL occurs. The process and its remaining non-zombie group members must
exit before a competitor starts. Startup failures, TTL, manual unload and
supervisor shutdown use the same ownership fence. A blocked shutdown can wait
indefinitely; configure the surrounding service manager accordingly.

`GET /api/resources` lists owners, generations, queue, source expirations and
blocking reasons. To explicitly force the current owner to stop:

```bash
curl --fail-with-body -X POST http://127.0.0.1:8080/api/resources/force-stop \
  -H 'Content-Type: application/json' \
  --data '{"model":"worker-a","generation":7}'
```

Use the generation returned by the status API, not a hardcoded value. Wrong
generations are rejected. Force-stop signals the entire owned process group;
it still does not release resources before termination is confirmed.

The private stateDir contains an atomically written ownership ledger and an
exclusive supervisor lock. After a crash, live or unconfirmed owners block
resources; they are never automatically adopted or evicted. Confirmed exits
are reclaimed. An owner with no recorded process identity requires an operator
to verify cleanup before repairing the ledger while the supervisor is stopped.
Do not delete ownership records merely to get an activation unstuck.

Reload is rejected while owners or queued work exist. Changes to/from resource
mode require a restart. Empty resource routers support a fenced reload without
two servers admitting work simultaneously. Demand/queued requests are not
persisted; main applications re-report after restart.


## Docker workloads

A Docker container belongs to the daemon and may survive its foreground CLI.
Use the optional runtime fence for container-backed resource models:

```yaml
models:
  container-worker:
    cmd: /path/to/foreground-container-runner --port ${PORT}
    cmdStop: /path/to/request-container-drain
    activation: demand
    resources: [gpu0]
    runtime:
      type: docker
      command: /run/current-system/sw/bin/docker
```

Keep the resources routing settings and pool from the first example. The runner
must use the supervisor-provided environment:

- `LLAMA_SWAP_RESOURCE_MODEL` and `LLAMA_SWAP_RESOURCE_GENERATION` identify this
  activation; they are supplied for every resource backend, including processes.
- `LLAMA_SWAP_CONTAINER_NAME` is the reserved, unique container name.
- `LLAMA_SWAP_CONTAINER_LABEL_MODEL` and
  `LLAMA_SWAP_CONTAINER_LABEL_GENERATION` are complete `key=value` label arguments.

Pass the last three values as `docker run --name "$LLAMA_SWAP_CONTAINER_NAME"
--label "$LLAMA_SWAP_CONTAINER_LABEL_MODEL" --label
"$LLAMA_SWAP_CONTAINER_LABEL_GENERATION" ...`. Use a foreground command, disable
Docker restart policy, and keep the runner alive until the container exits.
These five environment keys cannot be overridden in model `env`; inherited
values are replaced by supervisor-owned values. The Docker CLI and runner must
use the same daemon/context and credentials. The daemon identity is recorded;
a changed daemon/context blocks ownership rather than proving absence.

The drain command should send `docker kill --signal=TERM
"$LLAMA_SWAP_CONTAINER_NAME"` and let the worker finish. Do not use `docker stop`
with its automatic kill timeout. Returning from that command or exiting the
foreground CLI never releases resources by itself. The coordinator reserves
name and generation before launching the runner, records the exact container
ID after inspecting matching name and labels, and requires both process-group
exit and a fresh Docker proof of stopped/absent state before the next owner.

Daemon queries run asynchronously with bounded command timeouts. Daemon errors,
wrong IDs/labels, an unconfirmed creation, and nonterminal container states keep
the owner blocked. A container removed before its ID was observed cannot be
silently treated as a failed creation: operator verification is required.
Recovery checks the saved Docker reservation even if the previous CLI process
group has disappeared. It neither adopts nor automatically kills old containers.
The generation-checked force-stop API explicitly kills the verified container
and its managed process group; release still requires confirmed termination.
