// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { MigrationBatchDialog } from "./MigrationBatchDialog";
import { migrationStrings } from "../../locales/migrationStrings";
import { useLabelStore } from "../../store/labelStore";

const opened = vi.hoisted(() => ({ openDocument: vi.fn() }));
vi.mock("../../lib/documentTabs", () => ({ openDocument: opened.openDocument }));

const BT_XML = `<BarTenderDocument><Format Units="mm" Dpi="203" Width="100" Height="60"><Objects>
  <Object Type="Textbox" X="10" Y="5"><Property Name="Content">HELLO</Property><Property Name="FontSize">12</Property></Object>
</Objects></Format></BarTenderDocument>`;

afterEach(cleanup);
const noop = () => undefined;

beforeEach(() => {
  opened.openDocument.mockClear();
  useLabelStore.setState({ locale: "zh-hans" });
});

function pickFiles(files: File[]) {
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  expect(input).toBeTruthy();
  fireEvent.change(input, { target: { files } });
}

describe("MigrationBatchDialog", () => {
  it("previews a BarTender XML and opens it in the editor", async () => {
    const t = migrationStrings("zh-hans");
    const onClose = vi.fn(noop);
    const { getAllByText, getByText, getAllByRole, getByRole, getByTestId } = render(
      <MigrationBatchDialog onClose={onClose} />,
    );
    expect(getByText(t.empty)).toBeTruthy();
    pickFiles([new File([BT_XML], "label.btxml", { type: "application/xml" })]);

    await waitFor(() => expect(getAllByText("label.btxml").length).toBeGreaterThan(0));
    expect(getAllByRole("status")[0]!.textContent).toContain(t.statusReady);
    expect(getByTestId("migration-compare")).toBeTruthy();

    fireEvent.click(getByRole("button", { name: t.open }));
    expect(opened.openDocument).toHaveBeenCalledWith("label.btxml", expect.any(Function), BT_XML);
    expect(onClose).toHaveBeenCalled();
  });

  it("diagnoses a .btw binary and keeps the open button disabled", async () => {
    const t = migrationStrings("zh-hans");
    const { getByTestId, getAllByRole } = render(
      <MigrationBatchDialog onClose={noop} />,
    );
    pickFiles([new File(["PK\u0003\u0004binary"], "Label.btw", { type: "application/octet-stream" })]);
    await waitFor(() => expect(getByTestId("migration-blocked")).toBeTruthy());
    expect(getByTestId("migration-blocked").textContent).toContain(t.btwTitle);
    const openBtn = getAllByRole("button", { name: t.open })[0] as HTMLButtonElement;
    expect(openBtn.disabled).toBe(true);
    expect(getAllByRole("status")[0]!.textContent).toContain(t.statusBlocked);
  });

  it("opens all ready files and skips blocked ones", async () => {
    const t = migrationStrings("zh-hans");
    const onClose = vi.fn(noop);
    const { getByRole, getAllByText } = render(<MigrationBatchDialog onClose={onClose} />);
    pickFiles([
      new File([BT_XML], "good.btxml", { type: "application/xml" }),
      new File(["PK\u0003\u0004"], "bad.nlbl", { type: "application/octet-stream" }),
    ]);
    await waitFor(() => expect(getAllByText("good.btxml").length).toBeGreaterThan(0));
    fireEvent.click(getByRole("button", { name: new RegExp(t.openAllReady) }));
    expect(opened.openDocument).toHaveBeenCalledTimes(1);
    expect(opened.openDocument.mock.calls[0]![0]).toBe("good.btxml");
    expect(onClose).toHaveBeenCalled();
  });

  it("removes the selected item and restores the empty state", async () => {
    const t = migrationStrings("zh-hans");
    const { getByRole, getAllByText, queryByText, getByText } = render(<MigrationBatchDialog onClose={noop} />);
    pickFiles([new File([BT_XML], "one.btxml", { type: "application/xml" })]);
    await waitFor(() => expect(getAllByText("one.btxml").length).toBeGreaterThan(0));
    fireEvent.click(getByRole("button", { name: t.remove }));
    expect(queryByText("one.btxml")).toBeNull();
    expect(getByText(t.empty)).toBeTruthy();
  });
});