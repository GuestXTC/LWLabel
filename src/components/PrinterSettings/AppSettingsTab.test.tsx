// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, act, fireEvent } from "@testing-library/react";
import { AppSettingsTab } from "./AppSettingsTab";
import { useLabelStore } from "../../store/labelStore";
import { fallbackTranslations as en } from "../../locales";
import { openZoomStrings } from "../../locales/openZoomStrings";

vi.mock("../../lib/platform", () => ({ isDesktopShell: true }));

afterEach(() => {
  cleanup();
  act(() => {
    useLabelStore.setState({ appUpdate: { phase: "idle" } });
  });
});

beforeEach(() => {
  act(() => {
    useLabelStore.setState({ theme: "light" });
  });
});

const loc = en.printerSettings.app;

describe("AppSettingsTab themes", () => {
  it("offers the light, dark, green and blue themes", () => {
    const { getByRole, getAllByRole } = render(<AppSettingsTab />);
    fireEvent.click(getByRole("button", { name: loc.theme }));

    const options = getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual([en.app.themeLight, en.app.themeDark, en.app.themeGreen, en.app.themeBlue]);
  });

  it("stores the green theme when it is picked", () => {
    const { getByRole, getByText } = render(<AppSettingsTab />);
    fireEvent.click(getByRole("button", { name: loc.theme }));
    fireEvent.click(getByText(en.app.themeGreen));

    expect(useLabelStore.getState().theme).toBe("green");
  });
});

describe("AppSettingsTab open zoom", () => {
  it("offers 260, 300, 100 and fit-to-canvas and stores the pick", () => {
    act(() => {
      useLabelStore.setState({ openZoomMode: "260" });
    });
    const oz = openZoomStrings("en");
    const { getByRole, getAllByRole, getByText } = render(<AppSettingsTab />);
    fireEvent.click(getByRole("button", { name: oz.label }));

    expect(getAllByRole("option").map((o) => o.textContent)).toEqual([
      oz.mode260,
      oz.mode300,
      oz.mode100,
      oz.modeFit,
    ]);

    fireEvent.click(getByText(oz.modeFit));
    expect(useLabelStore.getState().openZoomMode).toBe("fit");

    act(() => {
      useLabelStore.getState().resetSettings();
    });
    expect(useLabelStore.getState().openZoomMode).toBe("260");
  });
});

describe("AppSettingsTab updates", () => {
  it("points a packaged install at the Store and hides the check button", () => {
    act(() => {
      useLabelStore.setState({ appUpdate: { phase: "unsupported" } });
    });
    const { getByText, queryByText } = render(<AppSettingsTab />);
    expect(getByText(loc.updatesViaStore)).toBeTruthy();
    expect(queryByText(loc.checkUpdates)).toBeNull();
  });

  it("says nothing about the Store when the app updates itself", () => {
    const { queryByText } = render(<AppSettingsTab />);
    expect(queryByText(loc.updatesViaStore)).toBeNull();
  });

  it("shows background download progress instead of a manual check button", () => {
    act(() => {
      useLabelStore.setState({
        appUpdate: { phase: "downloading", version: "9.9.9", update: {} as never, progress: 42 },
      });
    });
    const { getByText, queryByText } = render(<AppSettingsTab />);
    expect(getByText(/42%/)).toBeTruthy();
    expect(queryByText(loc.checkUpdates)).toBeNull();
  });

  it("offers Install and restart once the update is ready", () => {
    act(() => {
      useLabelStore.setState({
        appUpdate: { phase: "ready", version: "9.9.9", update: {} as never },
      });
    });
    const { getByRole, queryByText } = render(<AppSettingsTab />);
    expect(getByRole("button", { name: en.app.updateInstall })).toBeTruthy();
    expect(queryByText(loc.checkUpdates)).toBeNull();
  });
});
