# C4 workspace

A C4 workspace is one HTML page with a tab for each C4 zoom level and supporting view.
Every tab holds an ordinary native diagram that passes the complete `finalize` gates on
its own; the workspace bundles the verified artifacts, links boxes to deeper levels and
shows a copyable prompt in each tab that is not generated yet.

## When to build one

Build a workspace when the user asks for C4, zoom levels, "all levels", a system context
together with containers, or a workspace or tabs for a system. For a single question
("draw the architecture", "show the login flow") deliver the one native diagram as usual.
After a whole-system Architecture, you may mention in one line that a C4 workspace with
tabs for each level is available.

## What belongs in each tab

| Tab (`slot`) | Level | Diagram type | Shows | Leave out |
|---|---|---|---|---|
| `context` | L1 | `architecture` | The system as one box, its users and the external systems it talks to | Internal parts, technology names |
| `containers` | L2 | `architecture` | Separately deployable units: apps, APIs, databases, queues, and how they talk (protocol on each arrow) | Classes, modules inside one service |
| `components` | L3 | `architecture` | Modules, services and interfaces inside one container | Other containers' internals |
| `code` | L4 | `class`, `erd` or `tree` | Classes, schemas or modules inside one component | Whole-system scope |
| `overview` | - | `architecture` | One detailed map across levels: repositories, services, identity, data and infrastructure together, with component and connection details | Nothing that the source map shows |
| `deployment` | - | `architecture` | Containers mapped onto hosts, clusters, regions or environments | Request order |
| `dynamic` | - | `sequence`, `dataflow`, `workflow` or `lifecycle` | One important flow: request path, message order or data movement | Static inventory |
| `landscape` | - | `architecture` | The portfolio of systems around this one and how they integrate | One system's internals |

`context`, `containers` and `landscape` hold one view each; the other tabs may hold several
(for example one L3 view per container), shown with a picker.

## Default scope

- A request for a workspace or "C4" without more detail: L1 and L2.
- "Full C4" or "all levels": L1, L2, L3 for the two or three most important containers, and
  one dynamic view of the main flow.
- L4 only when asked, pinned to the repository commit, because code changes fast.
- An existing detailed Architecture of the same system (an earlier map the user made or
  points to) goes into `overview` unchanged, by referencing its candidate. Never drop it
  because it mixes levels; that is what the Overview tab is for.
- Never fill a tab with a guess. An empty tab already offers the reader a prompt to create it;
  use `pending` to suggest specific next views, for example the L3 view of a container you did not draw.

## Keep the detail

The levels hide detail; they must not lose it.

- Every part of the source map stays reachable: a part that an L2 box groups (for example
  five repositories shown as one "code repos" box) appears individually in an L3 view or in
  the Overview, and that L2 box gets a `zoom` link to it.
- Copy `details` (what, why, owner, stack, links, exposure, data classification) onto every
  box that shows the same part at another level, and `connection` metadata onto every
  relationship that shows the same link. Copy only values the source has; never invent them.
- Carry explanation cards over to the level where their subject is drawn, and keep the
  complete set in the Overview map.

Keep names consistent across levels: the L1 system box, the L2 boundary and the workspace
`system` use the same name, and an L3 view is named after its L2 container.

## Workspace file

```json
{
  "schema_version": 1,
  "diagram_type": "c4-workspace",
  "meta": { "title": "Checkout Platform — C4 workspace", "output": "<folder>/checkout-c4.html" },
  "system": "Checkout Platform",
  "views": [
    { "id": "context", "slot": "context", "type": "architecture", "candidate": "context.architecture.json",
      "zoom": [{ "node": "platform", "view": "containers" }] },
    { "id": "containers", "slot": "containers", "type": "architecture", "candidate": "containers.architecture.json",
      "zoom": [{ "node": "checkout", "view": "checkout-api" }] },
    { "id": "checkout-api", "slot": "components", "type": "architecture", "candidate": "checkout-api.architecture.json", "label": "Checkout API" }
  ],
  "pending": [
    { "slot": "code", "label": "Order service", "prompt": "Create an L4 class diagram of the Order service ... and add it to the C4 workspace <folder>/workspace.json." }
  ]
}
```

- `candidate` paths are relative to the workspace file. Each candidate is a normal native
  diagram written with that type's schema, example and the [Authoring defaults](authoring-defaults.md);
  its `meta.quality_profile` selects the gate quality (default `showcase`).
- `zoom` turns a box into a link: `node` is a box id in this view, `view` is the deeper view
  it opens. The box gets a visible "Zoom in" badge and the bar above the diagram lists the
  same links as buttons. `finalize c4` rejects a link whose box is not in the rendered view.
- `label` is the short name shown in pickers and breadcrumbs; it defaults to the candidate title.
- `pending` (optional) replaces the generic prompt of an empty tab with specific suggestions.

Use a fresh folder `.blueprint-lens/c4-<slug>-<YYYYMMDD-HHMMSS>/` for the workspace file and
its candidates. For a real repository, follow [Repository authoring](repository-authoring.md)
for every view and pin the same `meta.repository` revision in each candidate.

## Build and repair

```bash
node bin/blueprint-lens.mjs finalize c4 <folder>/workspace.json <folder>/<slug>.html --json [--repo-root <repo-root>]
```

The command validates the workspace file, runs the complete `finalize` for every view in
order (validate, deliver, strict check, browser-check, with `--repo-root` evidence when
given), checks each zoom link against the rendered boxes, then writes the page and
`<slug>.c4-receipt.json`. The verified per-view HTML and receipts stay in `<slug>.views/`.

A failure names `failedStage` (`validate`, `view` or `consistency`) and, for a view,
`failedView` with that view's compact finalize receipt. Repair the named candidate with the
normal [failed-gate repair](delivery-contract.md#failed-finalize-and-candidate-repair) and rerun
`finalize c4`; views that already passed are simply finalized again.

## Adding a view later

When the user pastes a prompt from an empty tab, open the named workspace file, write the new
candidate next to it, add the view (and a `zoom` link from its parent box), drop the matching
`pending` entry, and rerun `finalize c4` to the same output.

## Reply

Lead with a link to the workspace HTML, then one line naming the filled tabs and the empty
tabs that offer a prompt. Say when views are illustrative rather than traced from source.
