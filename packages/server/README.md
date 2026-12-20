# @lwlabel/server

A REST server over `@lwlabel/headless`. It gives callers without an MCP client the same draft, validation, patch, export, import and schema logic as the MCP server.

## Run

```sh
LWLABEL_TOKEN=change-me pnpm --filter @lwlabel/server start
```

```powershell
$env:LWLABEL_TOKEN = "change-me"; pnpm --filter @lwlabel/server start
```

| Variable | Default | Meaning |
|---|---|---|
| `LWLABEL_TOKEN` | required | The admin bearer token; every design, template and printer route accepts it |
| `LWLABEL_READONLY_TOKEN` | none | Optional second token that may only call GET routes (templates, print log, schema); write routes answer 403. Cannot read `/audit` |
| `LWLABEL_HOST` | `127.0.0.1` | Bind address. `0.0.0.0` serves the network |
| `LWLABEL_PORT` | `8787` | Port |
| `LWLABEL_CORS_ORIGINS` | desktop origins | Comma-separated browser origins allowed to call the API, or `*`. Empty keeps `http://tauri.localhost`, `https://tauri.localhost` and `tauri://localhost`, which is what the desktop app's webview sends |
| `LWLABEL_PRINTERS` | none | The printers the server may reach, as a JSON list. See [Printers](#printers) |
| `LWLABEL_DESIGNER_DIR` | none | A designer build to serve at `/`. See [Designer](#designer) |
| `LWLABEL_VERSION` | `dev` | Reported by `/health` and the OpenAPI document. The release binaries and the image carry their version and ignore it |

Existing server configs may keep the legacy `ZPLAB_*` variable names: LWLabel
reads them as fallback, and adopts an existing `zplab.db` on first start when
the new `lwlabel.db` does not exist yet.

The token travels in plain text. Serve the network only behind a reverse proxy with TLS.

## Routes

All under `/api/v1`. `GET /health` and `GET /openapi.json` need no token.

- `POST /draft`: build a design file from a size and a list of objects.
- `POST /validate`: report a design file.
- `POST /patch`: apply update, add, remove and variable operations to a design file.
- `POST /export`: generate the ZPL of a design file, plain or with LWLabel's `^FX` metadata, single or as a batch.
- `POST /import`: parse raw ZPL into a design file.
- `POST /validate-zpl`: report raw ZPL without building a design.
- `GET /schema`: the object types and props a design file takes.
- `GET /audit`: recent template and print write operations, newest first (admin token only; filter by `action`, `targetType`, `targetId`, `limit`).
- `POST /templates/{id}/review`: `{ action: "submit" | "approve" | "reject", actor?, note? }` moves a template through draft → in_review → approved/draft; a note is saved as a comment and the action is audited.
- `GET|POST /templates/{id}/comments` and `PATCH /templates/{id}/comments/{commentId}`: list, add and resolve/reopen review comments (`{ resolved }`). Read-only tokens may list them but not post.

Request bodies match the MCP tools for the same operations. Every refusal has the shape `{ "ok": false, "errors": ["..."] }`, with status 400 for input, 401 for the token, 404 for an unknown route or printer, 413 over 16 MiB, 415 for a content type other than `application/json` and 500 for a server fault.

```
curl -s -H "Authorization: Bearer change-me" -H "Content-Type: application/json" \
  -d '{"zpl":"^XA^FO50,50^A0N,30,30^FDHello^FS^XZ"}' http://127.0.0.1:8787/api/v1/validate-zpl
```

## Printers

List the printers the server may reach in `LWLABEL_PRINTERS`.

```sh
LWLABEL_PRINTERS='[{"id":"dock","name":"Dock 3","host":"10.0.0.5"},{"id":"lab","host":"zd230.lan","port":6101}]'
```

The `name` defaults to the id and the `port` to 9100.

- `GET /printers`: the printers by id and name.
- `POST /printers/{id}/send`: send ZPL without waiting for a reply.
- `POST /printers/{id}/query`: send ZPL and stream the reply as JSON lines until the printer closes or `deadlineMs` passes.

```
curl -sN -H "Authorization: Bearer change-me" -H "Content-Type: application/json" \
  -d '{"zpl":"~HS","deadlineMs":3000}' http://127.0.0.1:8787/api/v1/printers/dock/query
```

Whoever holds the token can send any ZPL to every listed printer.

## Designer

The image serves the designer at `/`. That designer prints through the server and reads the printer's reply. Choose **ZPL printer (server)** under **File → Settings… → App → Printer** and enter the token there.

A desktop install can point at any server of its own, without a rebuild: **Settings → App → My server** takes the address (`host:port` is enough, `/api/v1` is appended) and the token, offers **Test connection** against `/health`, and keeps the address in the app's settings while the token goes to the OS credential store. The same address drives the **server** print way and the template library.

From a checkout, build the designer for the server and name its directory:

```sh
VITE_SERVER_API_URL=/api/v1 pnpm exec vite build
LWLABEL_DESIGNER_DIR="$PWD/dist" LWLABEL_TOKEN=change-me pnpm --filter @lwlabel/server start
```

```powershell
$env:VITE_SERVER_API_URL = "/api/v1"; pnpm exec vite build
$env:LWLABEL_DESIGNER_DIR = "$PWD\dist"; $env:LWLABEL_TOKEN = "change-me"; pnpm --filter @lwlabel/server start
```

Behind a reverse proxy, do not buffer the answer of `POST /printers/{id}/query`. The route sets `X-Accel-Buffering: no`, which nginx follows. Other proxies need their own setting.

The server sends the designer with a content security policy. The policy carries `frame-ancestors 'none'`, and the server sets `X-Frame-Options: DENY`. Set `Strict-Transport-Security` on the proxy that ends TLS.
