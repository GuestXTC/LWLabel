// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from "vitest";
import { getCredential, setCredential } from "./credentialStore";

/** Web backend only: jsdom is not a Tauri shell, so the seam routes to
 *  localStorage. The desktop keyring path is covered by the Rust commands. */

beforeEach(() => {
  localStorage.clear();
});

describe("credentialStore (web backend)", () => {
  it("returns null for an absent credential", async () => {
    expect(await getCredential("mcp-server-token")).toBeNull();
  });

  it("stores and reads back a value, trimmed", async () => {
    await setCredential("mcp-server-token", "  abc  ");
    expect(await getCredential("mcp-server-token")).toBe("abc");
    expect(localStorage.getItem("zpl-cred-mcp-server-token")).toBe("abc");
  });

  it("an empty or whitespace value deletes the credential", async () => {
    await setCredential("mcp-server-token", "abc");
    await setCredential("mcp-server-token", "   ");
    expect(await getCredential("mcp-server-token")).toBeNull();
    expect(localStorage.getItem("zpl-cred-mcp-server-token")).toBeNull();
  });
});
