// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import type * as ServerEndpoint from "../lib/serverEndpoint";

const env = vi.hoisted(() => ({ base: undefined as string | undefined }));
const api = vi.hoisted(() => ({ runPreflight: vi.fn() }));
vi.mock("../lib/serverEndpoint", async (importOriginal) => {
  const actual = (await importOriginal()) as typeof ServerEndpoint;
  return { ...actual, currentServerBase: () => env.base };
});
vi.mock("../lib/preflightApi", () => ({ runPreflight: api.runPreflight }));

const { usePreflightGate } = await import("./usePreflightGate");
const { useLabelStore } = await import("../store/labelStore");
const { clearMeasuredBounds, setMeasuredBounds } = await import("../lib/measuredBoundsCache");

const text = (x: number, content = "A") => ({
  id: "t1",
  type: "text" as const,
  x,
  y: 20,
  rotation: 0,
  width: 80,
  height: 40,
  props: { content, fontHeight: 30, fontWidth: 0, rotation: "N" as const },
});

const run = async () => {
  const { result } = renderHook(() => usePreflightGate());
  return result.current();
};

beforeEach(() => {
  env.base = undefined;
  api.runPreflight.mockReset();
  clearMeasuredBounds("bc-gate");
  clearMeasuredBounds("bc-server");
  useLabelStore.setState({
    label: { widthMm: 50, heightMm: 30, dpmm: 8 },
    pages: [{ objects: [text(10)] }],
    variables: [],
    dataset: null,
    columnMapping: null,
    currentPageIndex: 0,
  });
});

describe("the pre-press gate", () => {
  it("runs local rules on a desktop build with no server", async () => {
    expect(await run()).toMatchObject({ status: "ok" });
  });

  it("does not block a design whose object is outside the label", async () => {
    useLabelStore.setState({ pages: [{ objects: [text(999)] }] });
    const outcome = await run();
    expect(outcome.status).toBe("ok");
    if (outcome.status === "ok") {
      expect(outcome.report.errors).toEqual([]);
      expect(outcome.report.warnings.some((i) => i.rule === "offLabel")).toBe(false);
    }
  });

  it("blocks a required variable that has no value", async () => {
    useLabelStore.setState({
      pages: [{ objects: [text(20, "«sn»")] }],
      variables: [{ id: "v1", name: "sn", fnNumber: 1, defaultValue: "" }],
    });
    const outcome = await run();
    expect(outcome.status).toBe("blocked");
    if (outcome.status === "blocked") {
      expect(outcome.report.errors.some((i) => i.code === "requiredFieldEmpty")).toBe(true);
    }
  });

  it("uses the server when one is configured", async () => {
    env.base = "http://localhost:8080";
    api.runPreflight.mockResolvedValue({ kind: "ok", value: { ok: true, errors: [], warnings: [] } });
    expect(await run()).toMatchObject({ status: "ok" });
    expect(api.runPreflight).toHaveBeenCalledOnce();
  });

  it("keeps warnings for the operator instead of dropping them", async () => {
    env.base = "http://localhost:8080";
    api.runPreflight.mockResolvedValue({
      kind: "ok",
      value: {
        ok: true,
        errors: [],
        warnings: [{ rule: "dpiMismatch", code: "resolutionMismatch", level: "warn", message: "203 → 300" }],
      },
    });
    const outcome = await run();
    expect(outcome.status).toBe("warn");
    if (outcome.status === "warn") expect(outcome.report.warnings).toHaveLength(1);
  });

  it("falls back to local rules when the server faults", async () => {
    env.base = "http://localhost:8080";
    api.runPreflight.mockResolvedValue({ kind: "error", message: "HTTP 500" });
    useLabelStore.setState({
      pages: [{ objects: [text(20, "«sn»")] }],
      variables: [{ id: "v1", name: "sn", fnNumber: 1, defaultValue: "" }],
    });
    const outcome = await run();
    expect(outcome.status).toBe("blocked");
  });

  it("ignores an older server's off-label findings", async () => {
    env.base = "http://localhost:8080";
    api.runPreflight.mockResolvedValue({
      kind: "ok",
      value: {
        ok: false,
        errors: [{ rule: "offLabel", code: "offLabelOutside", level: "error", message: "outside", objectId: "t1" }],
        warnings: [],
      },
    });
    expect((await run()).status).toBe("ok");
  });

  it("passes canvas-measured barcode footprints to the local check", async () => {
    useLabelStore.setState({
      label: { widthMm: 50, heightMm: 30, dpmm: 8 },
      pages: [{ objects: [{
        id: "bc-gate", type: "code128", x: 310, y: 50, rotation: 0,
        props: {
          content: "12345678", height: 80, moduleWidth: 2,
          printInterpretation: true, printInterpretationAbove: false,
          checkDigit: false, rotation: "N",
        },
      }] }],
    });
    // Default 300-dot box spills over the edge; off-label is ignored.
    expect((await run()).status).toBe("ok");
    setMeasuredBounds("bc-gate", { width: 80, height: 80, uprightBarWDots: 80, uprightBarHDots: 80 });
    expect((await run()).status).toBe("blocked");
  });

  it("sends canvas-measured footprints to the server check", async () => {
    env.base = "http://localhost:8080";
    setMeasuredBounds("bc-server", { width: 100, height: 80, uprightBarWDots: 100, uprightBarHDots: 80 });
    api.runPreflight.mockResolvedValue({ kind: "ok", value: { ok: true, errors: [], warnings: [] } });
    await run();
    expect(api.runPreflight).toHaveBeenCalledWith(expect.objectContaining({
      measured: { "bc-server": { width: 100, height: 80, uprightBarWDots: 100, uprightBarHDots: 80 } },
    }));
  });
});
