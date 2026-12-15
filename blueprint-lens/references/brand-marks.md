# Brand marks

> **Trust boundary.** The authored brand URL is the initial untrusted input.
> After the first response, redirect locations (`Location` headers), the
> `finalUrl` of the page fetch, and any favicon `href` values found in the
> fetched page's HTML head also become request targets and are themselves
> untrusted. The HTTP client treats every URL in this chain as untrusted and
> enforces:
> - **Byte caps**: `MAX_IMAGE_BYTES = 1024 * 1024` (1 MB) for icons;
>   `MAX_HTML_BYTES = 256 * 1024` (256 KB) for favicon head reads.
> - **Timeout** (default 8 s; `BLUEPRINT_LENS_BRAND_CAPTURE_TIMEOUT_MS` overrides in
>   the range `[100, 30000]`).
> - **Content-encoding forced to `identity`** (no compressed body to decode).
> - **DNS-pinned lookup** — the socket opens against the *exact* resolved
>   address that passed validation, closing the TOCTOU window between
>   hostname check and socket open.
> - **Content-type allowlist** for icon responses
>   (`image/png`, `image/jpeg`, `image/webp`, `image/x-icon`,
>   `image/vnd.microsoft.icon`). The favicon signature is then matched
>   against the declared type before any bytes are hashed or stored, so a
>   hostile page cannot swap a script payload into a permitted MIME slot.
> - **Length- and encoding-bounded parsing** before any artifact is hashed
>   or stored.
>
> A fetched page can choose the next favicon URL through its HTML head. The
> same URL validation, response-type checks, and byte limits apply to that
> request before its bytes are hashed and embedded.

Use a brand mark only when a real product, provider, model family, channel, or
service identity helps the reader. Semantic `type` still explains what the node
does; `brand` explains whose product it is.

## Agent decision path

1. Search the built-in catalogue when the request names a recognizable brand:

   ```bash
   node bin/blueprint-lens.mjs brands "Claude" --json
   ```

2. Put the returned canonical ID in the node, participant, or state:

   ```json
   {
     "id": "planner",
     "type": "backend",
     "label": "Claude",
     "brand": "claude"
   }
   ```

3. If there is no catalogue match and the user supplied the official website,
   capture its icon explicitly:

   ```bash
   node bin/blueprint-lens.mjs brands capture "https://partner.example.com" --json
   ```

   Put the command's digest-pinned `brand` value in the authored node:

   ```json
   {
     "id": "partner",
     "type": "external",
     "label": "Partner portal",
     "brand": {
       "url": "https://partner.example.com",
       "sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
     }
   }
   ```

4. If there is no match and no user-provided URL, omit `brand`. Do not invent a
   URL or silently assign a visually similar company. A neutral `icon` can still
   say what the box is; see [Generic icons](#generic-icons).

## Official icon packs (AWS, Azure and others)

The catalogue has no AWS or Azure service icons: their owners publish them as
downloadable packages under their own terms (AWS Architecture Icons; Microsoft
Azure architecture icons), which allow use in architecture diagrams but not
redistribution in a tool like this one. Blueprint Lens therefore never ships
them. When the user has downloaded an official package and names an icon file
from it, import that one file:

```bash
node bin/blueprint-lens.mjs brands import "<package>/Arch_Amazon-Simple-Storage-Service_64.png" --title "Amazon S3" --source "AWS Architecture Icons" --json
```

Put the returned `brand` object in the node unchanged:

```json
{
  "id": "uploads",
  "type": "database",
  "label": "Upload bucket",
  "brand": {
    "image": "data:image/png;base64,…",
    "sha256": "…",
    "title": "Amazon S3",
    "source": "AWS Architecture Icons"
  }
}
```

- A PNG is embedded byte for byte. Prefer the package's 32, 48 or 64 px PNG;
  the limit is 64 KiB and 512 px per side.
- An SVG (Azure ships SVG only) is drawn once at `--size` pixels (default 64,
  from 16 to 256) in headless Chrome as an image, which runs no scripts, and the
  result is embedded. The artwork is scaled, never recoloured or edited, as the
  owners' terms require. Importing an SVG needs Chrome or Chromium.
- Rendering checks the PNG and its digest offline; a changed or damaged image
  fails with `brand/imported-invalid` instead of drawing something else.
- `--source` names the icon package so reviewers can trace where the icon came
  from. The user is responsible for downloading the package and accepting its
  terms; never fetch, guess or redraw an official icon.

## Generic icons

Some owners do not allow their logos in third-party tools (for example Cisco,
SAP, Oracle, Apple, Fedora and Let's Encrypt), so the catalogue leaves them out.
Name the product in the label and choose a neutral `icon` for what the box is:

| Box | `icon` |
|---|---|
| Physical or virtual server, VM, host | `server` |
| Router, edge router | `router` |
| Network switch | `switch` |
| Firewall, WAF | `firewall` |
| Load balancer, reverse proxy | `loadbalancer` |
| Object, file or block storage | `storage` |
| Container, pod | `container` |
| Serverless function | `function` |
| API gateway, ingress | `gateway` |
| Monitoring, observability | `monitoring` |
| Network, VPN, WAN | `network` |
| Mainframe | `mainframe` |
| ERP, CRM or other enterprise application (for example SAP, Oracle E-Business Suite) | `enterprise` |

Icons are drawn by Blueprint Lens and carry no vendor identity, so they are
safe for any product. A node may have both a `brand` and an `icon`.

Known-brand URLs resolve to the bundled vector instead of using the network.
For discovered icon `href` attributes, capture decodes the basic named references
`amp`, `quot`, `apos`, `lt`, `gt` (and their defined uppercase aliases), plus
decimal and hexadecimal numeric references, once before URL resolution. Thus
`/icon.png?v=1&amp;size=32` requests `/icon.png?v=1&size=32`. URL percent escapes
remain intact; nested escapes are not decoded recursively. This bounded decoder
does not add a general HTML parser or support every named HTML entity.
HTML reads stop at an explicit head ending outside comments, raw-text elements
and quoted attributes, including when those tokens span network chunks. The
256 KiB head limit and capture deadline still apply; a larger body after the
head is not read for icon discovery.
Icon candidates come from complete `link` tags outside comments, raw text and
template contents. Attribute values and lookalike names such as `data-href`
cannot supply icon declarations; quoted `>` characters stay within their tags.
For `text/html`, discovery treats `noscript` contents as raw text, matching
scripting-enabled HTML parsing; capture does not execute scripts. This exclusion
does not apply to `application/xhtml+xml`, where `noscript` links remain
discoverable. XHTML empty elements such as `<script />` and `<template />` do not
hide following links; the same trailing slash does not close those elements in
`text/html`.
Unknown URL capture accepts only bounded raster image formats, blocks
credentials, nonstandard public ports, and private or link-local destinations,
uses bounded concurrency and one total deadline, and returns the captured
content digest. Later render and validate operations require that exact digest;
blocked, unavailable, changed, oversized, or unsafe content fails closed instead
of silently changing the artifact.

Remote-brand provenance in capture receipts, node metadata and SVG/HTML keeps
the source URL's HTTP(S) scheme, host, port and path, but omits userinfo, query
strings and fragments. The authored `brand.url` and all download/redirect URLs
remain unchanged so existing pins still reproduce the same bytes and digest.
Credential-bearing download URLs remain rejected. Built-in marks retain their
recorded catalogue provenance.

The public source link identifies the original site/path, not necessarily a
downloadable asset: removing a signed query or a query-based page selector can
make that link unusable or less specific. Prefer capturing a stable public
landing page that exposes the intended icon when one is available; do not edit
an existing pin's URL without capturing and verifying that source again. Paths
are retained, so this normalization is not a general URL-secret scrubber.

After upgrading from a version that captured inactive HTML markup (including
`noscript`), an existing URL pin may fail with `brand/digest-mismatch` because
discovery now selects a different icon. Inspect the intended icon, rerun the
capture command above for the same URL, and explicitly replace the authored
`brand` value with the returned pin. Existing pins are not rewritten
automatically, and digest verification remains enforced.

For ICO captures, every directory entry must reference a non-empty image range
after the complete directory and within the downloaded file. This bounds check
also applies when reproducing a pinned capture. PNG/DIB payloads, multiple
images, shared or out-of-order ranges, and trailing bytes remain supported;
the check does not decode pixels or guarantee that an otherwise bounded payload
is decodable. A rejected ICO candidate does not prevent trying later icons.

Page, icon and redirect requests send `Accept-Encoding: identity`. Capture does
not decompress response bodies: a successful response declaring another content
coding is closed and rejected explicitly. This keeps the existing byte limits
and pinned digest tied to the unencoded representation. A later usable icon may
still succeed; otherwise an encoding error is retained instead of being hidden
by an unrelated favicon 404.

WebP capture checks the declared RIFF range, chunk headers, payload bounds and
required padding space. Still images need nonempty VP8/VP8L data; each ANMF
frame needs bounded subchunks and nonempty image data after its frame header.
Unknown chunks and bytes beyond the RIFF range remain accepted, and the digest
covers the complete original file. These are container checks, not full codec,
pixel, feature-flag or chunk-order validation.

The final artifact never fetches a brand asset when opened. Preset vectors and
digest-verified captured site icons remain embedded in SVG, PNG, WebP, JPEG,
Share Card, and WebM exports.

Use `node bin/blueprint-lens.mjs brands --json` to inspect all canonical IDs, aliases,
categories, domains, and provenance. Current categories cover AI, cloud,
engineering, data, collaboration, business systems, channels, languages, and
frameworks.
