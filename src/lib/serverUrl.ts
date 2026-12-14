/** One rule for the text a person types into "my server": trim it, give it a
 *  scheme when it has none, drop trailing slashes, and add the `/api/v1` base
 *  when the address names only a host and port. Pure, so the settings field and
 *  the persisted store agree without either importing the other. */

const API_BASE = "/api/v1";

export function normalizeServerUrl(raw: string | null | undefined): string {
  // Persisted sessions from before this field existed hydrate it as undefined.
  const text = (raw ?? "").trim();
  if (!text) return "";
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `http://${text}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return "";
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return "";
  // A proxy may mount the API anywhere; only a bare origin gets the default base.
  const path = url.pathname.replace(/\/+$/, "");
  url.pathname = path === "" || path === "/" ? API_BASE : path;
  url.hash = "";
  url.search = "";
  return url.toString().replace(/\/+$/, "");
}

/** Whether the text names a usable http(s) endpoint, normalized. */
export function isValidServerUrl(raw: string | null | undefined): boolean {
  return normalizeServerUrl(raw) !== "";
}
