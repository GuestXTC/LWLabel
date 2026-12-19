import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LOCALE_CODES } from "./index";

// The two prose registries that state the language count by hand.
const FILES = ["README.md", "src-tauri/packaging/linux/cn.lwlabel.desktop.metainfo.xml"];

describe("the stated language count", () => {
  it.each(FILES)("%s states the registered locale count", (file) => {
    const text = readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
    // README is Chinese now (states the count in characters); packaging prose stays English.
    const count = LOCALE_CODES.length;
    expect(text.includes(`${count} interface languages`) || text.includes(`${count} 种界面语言`)).toBe(true);
  });
});
