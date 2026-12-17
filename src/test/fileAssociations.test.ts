import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

/** Double-clicking a registered extension on Windows passes the file path as
 *  argv; the installer only creates that association from this bundle config. */
describe("Windows file associations", () => {
  const conf = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
  const associations = conf.bundle.fileAssociations as {
    ext: string[];
    name: string;
  }[];

  it("registers .lw, .prn and .xtc", () => {
    const exts = associations.flatMap((a) => a.ext.map((e) => e.toLowerCase()));
    expect(exts).toEqual(expect.arrayContaining(["lw", "prn", "xtc"]));
  });

  it("gives .xtc its own ProgID so uninstalling removes only its association", () => {
    const xtc = associations.find((a) => a.ext.some((e) => e.toLowerCase() === "xtc"));
    expect(xtc?.name).toBe("LWLabel.Xtc");
  });
});