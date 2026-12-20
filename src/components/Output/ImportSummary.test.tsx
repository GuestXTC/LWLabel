// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { ImportSummaryBody } from "./ImportSummary";
import type { ImportReport } from "@lwlabel/core/lib/zplParser";

const clean = { findings: [] } as unknown as ImportReport;

afterEach(cleanup);

describe("ImportSummaryBody", () => {
  it("names the uploads the profile kept and hands off to the one tab that holds them", () => {
    const open = vi.fn();
    const { getByText } = render(
      <ImportSummaryBody result={{ objectCount: 1, report: clean, profileUploads: { fonts: 2, graphics: 0 } }} onOpenObjects={open} />,
    );
    expect(getByText(/Uploads kept in the printer profile: 2/)).toBeTruthy();
    fireEvent.click(getByText(/Show stored objects/));
    expect(open).toHaveBeenCalledWith("storedFonts");
  });

  it("offers one link per tab when fonts and graphics were kept", () => {
    const open = vi.fn();
    const { getByText } = render(
      <ImportSummaryBody result={{ objectCount: 1, report: clean, profileUploads: { fonts: 1, graphics: 1 } }} onOpenObjects={open} />,
    );
    fireEvent.click(getByText("Graphics"));
    expect(open).toHaveBeenLastCalledWith("storedGraphics");
    fireEvent.click(getByText("Fonts"));
    expect(open).toHaveBeenLastCalledWith("storedFonts");
  });

  it("names the settings the profile kept", () => {
    const { getByText } = render(<ImportSummaryBody result={{ objectCount: 0, report: clean, profileSettings: 1 }} />);
    expect(getByText(/Printer settings kept in the profile: 1/)).toBeTruthy();
  });

  it("says nothing about uploads when the profile kept none", () => {
    const { queryByText } = render(<ImportSummaryBody result={{ objectCount: 1, report: clean }} />);
    expect(queryByText(/Uploads kept/)).toBeNull();
  });

  it("summarises the migration as kept, converted and needs-review buckets", () => {
    const report = {
      findings: [
        { kind: "partial", command: "^GF", pageIndex: 0 },
        { kind: "unknown", command: "^XX", pageIndex: 0 },
        { kind: "replayRisk", command: "^JUS", pageIndex: 0 },
      ],
    } as unknown as ImportReport;
    render(<ImportSummaryBody result={{ objectCount: 4, report }} />);
    const panel = within(screen.getByTestId("migration-compare"));
    expect(panel.getByText("Migration check")).toBeTruthy();
    expect(panel.getByText("4 objects")).toBeTruthy();
    expect(panel.getByText("1 findings")).toBeTruthy();
    expect(panel.getByText("2 findings")).toBeTruthy();
    expect(panel.getByText("^GF")).toBeTruthy();
    expect(panel.getByText("^XX")).toBeTruthy();
  });

  it("says a clean import is ready to migrate", () => {
    render(<ImportSummaryBody result={{ objectCount: 1, report: clean }} />);
    expect(screen.getByText(/No compatibility issues found/)).toBeTruthy();
  });
});
