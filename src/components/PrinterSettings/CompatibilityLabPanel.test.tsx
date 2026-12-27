// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { CompatibilityLabPanel } from "./CompatibilityLabPanel";

afterEach(() => cleanup());

describe("CompatibilityLabPanel", () => {
  it("opens the lab dialog, shows 30 profiles and filters to a model", () => {
    const { getByRole, queryAllByText, getAllByText } = render(<CompatibilityLabPanel />);
    fireEvent.click(getByRole("button", { name: /Compatibility lab|设备兼容表/ }));
    expect(getByRole("dialog")).toBeTruthy();
    expect(getAllByText("qr588").length).toBeGreaterThan(0);
    const search = getByRole("searchbox");
    fireEvent.change(search, { target: { value: "zt421" } });
    expect(getAllByText("zebra-zt421").length).toBeGreaterThan(0);
    expect(queryAllByText("qr588")).toHaveLength(0);
  });

  it("shows the 4 DPI x 3 channel matrix with honest labels for an untested model", () => {
    const { getByRole, getAllByText } = render(<CompatibilityLabPanel />);
    fireEvent.click(getByRole("button", { name: /Compatibility lab|设备兼容表/ }));
    const search = getByRole("searchbox");
    fireEvent.change(search, { target: { value: "zebra-zt421" } });
    const match = getAllByText("zebra-zt421")[0];
    if (!match) throw new Error("expected the zt421 row");
    fireEvent.click(match);
    expect(getAllByText("600").length).toBeGreaterThan(0);
    expect(getAllByText(/Spec|规格支持/).length).toBeGreaterThan(0);
    expect(getAllByText(/Not tested|待真机验证/).length).toBeGreaterThan(0);
  });
});
