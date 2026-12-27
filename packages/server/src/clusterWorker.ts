import os from "node:os";
import type { Db } from "./db.js";
import { claimNextClusterJob, completeClusterJob, heartbeatNode } from "./cluster.js";
import type { Printers } from "./printers.js";
import { sendToPrinter as defaultSendToPrinter } from "./printerSocket.js";
import { finishJob, startJob } from "./printJobs.js";
import { validTenant } from "./cluster.js";

export interface ClusterWorkerOptions {
  db: Db;
  nodeId?: string;
  version?: string;
  tenantId?: string;
  printers: Printers;
  pollMs?: number;
  leaseMs?: number;
  log?: (line: string) => void;
  send?: typeof defaultSendToPrinter;
}

/**
 * A node-side worker for the P4-2 cluster queue: heartbeats, claims a job with
 * a lease, prints through the existing printer socket, and reports completion
 * so another node can take over if this one crashes.
 */
export async function tickClusterWorker(options: ClusterWorkerOptions): Promise<boolean> {
  const { db, printers } = options;
  const nodeId = options.nodeId?.trim() || `${os.hostname()}-${process.pid}`;
  const tenantId = validTenant(options.tenantId);
  const log = options.log ?? (() => undefined);
  heartbeatNode(db, { id: nodeId, role: "worker", version: options.version ?? "dev" });
  const job = claimNextClusterJob(db, nodeId, {
    tenantId,
    ...(options.leaseMs ? { leaseMs: options.leaseMs } : {}),
  });
  if (!job) return false;
  const printer = printers.get(job.printerId);
  if (!printer) {
    completeClusterJob(db, job.id, nodeId, { ok: false, error: `unknown printer ${job.printerId}` });
    log(`cluster job ${job.id}: unknown printer ${job.printerId}`);
    return true;
  }
  const printJob = startJob(db, {
    printerId: printer.id,
    channel: "raw",
    payload: job.payload,
    templateId: job.templateId,
    templateVersion: job.templateVersion,
    copies: job.copies,
    operator: job.operator ?? `cluster:${nodeId}`,
  });
  const sender = options.send ?? defaultSendToPrinter;
  const result = await sender(printer, job.payload);
  const ok = result.kind === "sent";
  finishJob(db, printJob.id, ok ? "sent" : "failed", ok ? undefined : result.kind);
  completeClusterJob(db, job.id, nodeId, { ok, ...(ok ? {} : { error: result.kind }) });
  log(`cluster job ${job.id} -> ${printer.id}: ${result.kind}`);
  return true;
}

export function startClusterWorker(options: ClusterWorkerOptions): { stop: () => void } {
  let stopped = false;
  let timer: NodeJS.Timeout | null = null;
  const pollMs = Math.max(100, options.pollMs ?? 1000);
  const loop = () => {
    if (stopped) return;
    void tickClusterWorker(options)
      .catch((error: unknown) => {
        (options.log ?? (() => undefined))(`cluster worker error: ${error instanceof Error ? error.message : String(error)}`);
      })
      .finally(() => {
        if (!stopped) timer = setTimeout(loop, pollMs);
      });
  };
  loop();
  return {
    stop: () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    },
  };
}