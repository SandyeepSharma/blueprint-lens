<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/blueprint-lens-lockup-dark.svg">
    <img src="docs/assets/blueprint-lens-lockup-light.svg" alt="Blueprint Lens" width="420">
  </picture>
</p>

# Blueprint Lens

**Interactive architecture diagrams that explain themselves.**

<p align="center"><img src="docs/assets/blueprint-lens-readme-hero.png" alt="Blueprint Lens turns a description into an interactive architecture diagram" width="900"></p>

Blueprint Lens turns a system description, a Mermaid diagram, or a real codebase into an
explorable, standalone HTML diagram. Our focus is on making every diagram answer two
questions for the reader: **what is this component, and why is it here?**

> Blueprint Lens is an independent project built on an Apache-2.0 licensed open source
> codebase. See [Attribution and license](#attribution-and-license).

## What it does today

- **10 diagram types:** architecture, workflow, sequence, data flow, lifecycle/state, ERD,
  class, tree, timeline, and waterfall
- **Interactive output:** standalone HTML with pan/zoom, focus, dark and light themes, and
  SVG, PNG, and WebM export
- **Repository analysis:** trace a real codebase and map its architecture with source evidence
- **Guided stories and PR walkthroughs:** step-by-step narration of a system or a change
- **Built-in technology logos** for common cloud, data, AI, and CI/CD tools, plus official
  AWS and Azure icons you import yourself and neutral icons for any other product
- **Reader context:** component details, connection details, and a security overlay
  (Blueprint Lens additions)
- **C4 workspace:** every C4 zoom level and supporting view in one tabbed page
  (Blueprint Lens addition)

## What Blueprint Lens adds

Blueprint Lens keeps everything the original project does well: validated diagrams, a
real-browser quality gate, and a single offline HTML file. On top of that, it adds the
context that architects, reviewers, and security teams ask for in a design review.

| Capability | Original project | Blueprint Lens |
|---|---|---|
| **Component details** | An optional free-text explanation for each node | A structured side panel: *What it is*, *Why it exists*, owner, tech stack, criticality, and links to the runbook, repository, or dashboard |
| **Connection details** | A label on each arrow | Click an arrow to see protocol, port, sync or async, authentication, encryption, and data classification |
| **Security overlay** | Not available | Flags internet-facing components that hold sensitive data and unencrypted connections that carry it, and lists every finding in one panel |
| **Session flows** | General sequence and lifecycle diagrams | Ready-made guidance and examples for login, token refresh, logout, and session states |
| **Technology logos** | 107 brand logos | 280 brand logos, adding everyday IT tools (Git, Linux, Java, Maven, Tomcat, Confluence) and more infrastructure, CI/CD, and security tools |
| **Official cloud icons** | Not available | Import an icon from the official AWS or Azure package you downloaded; it is embedded unmodified and pinned by its hash |
| **Generic icons** | Everyday and status icons | 13 neutral infrastructure icons (server, router, switch, firewall, load balancer, storage and more) for products whose owners restrict logo use |
| **C4 model** | Not available | One offline page with a tab for each C4 level (context, containers, components, code) plus an overview map with all the detail, and deployment, dynamic, and landscape views; click a component to zoom in a level |

Every addition is optional: a diagram without the new fields renders exactly as before.
The new fields stay out of exported images, so a shared SVG or PNG never exposes owners,
links, or security findings. Comparison as of December 2026.

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/blueprint-lens-project-flow-dark.svg">
  <img src="docs/assets/blueprint-lens-project-flow-light.svg" alt="Blueprint Lens flow: a request goes through SKILL.md to candidate.json, then finalize runs validate + deliver, check and browser-check before publishing a standalone HTML diagram; a failed gate goes back for repair" width="900">
</picture>

Your agent picks a diagram type from `SKILL.md` and writes a typed JSON candidate.
`finalize` then runs its gates in order (validate + deliver, strict `check`, real-browser
`browser-check`) and stops at the first failure, so the agent can repair the candidate and
run it again. Open the [interactive version](docs/project-flow.html) to click any step and
see the source code behind it. This diagram was made with Blueprint Lens; its source is
[`docs/diagrams/project-flow.workflow.json`](docs/diagrams/project-flow.workflow.json).

## Roadmap

| # | Feature | Status | Description |
|---|---------|--------|-------------|
| 1 | **Component details on click** | Done | A side panel showing *What it is*, *Why it exists*, owner, tech stack, criticality, and links (runbook, repository, dashboard) |
| 2 | **More infrastructure, CI/CD and everyday IT logos** | Done | 280 built-in logos: Git, GitHub, GitLab, Docker, Kubernetes, Linux, Java, Maven, npm, Tomcat, Nginx, Vault, Istio, Tekton, SonarQube, Confluence, and more ([full list](blueprint-lens/brand-marks/catalog.json)) |
| 3 | **Session flow diagrams** | Done | Login, token refresh, and logout as a sequence ([OIDC example](blueprint-lens/examples/oidc-session.sequence.json)) and session states as a lifecycle ([example](blueprint-lens/examples/session-states.lifecycle.json)) |
| 4 | **Connection details on click** | Done | Protocol, port, sync/async, authentication, encryption, and data classification for each arrow |
| 5 | **Security overlay** | Done | Badges for internet-facing and sensitive components, red dashed unencrypted connections, and a findings list ([example](blueprint-lens/examples/secure-web-app.architecture.json)) |
| 6 | **C4 workspace** | Done | One page with tabs for L1 system context, L2 containers, L3 components and L4 code, plus an overview map that keeps all the detail, and deployment, dynamic and landscape views. Click a box to zoom to the next level; empty tabs offer a copyable prompt ([example](examples/c4-checkout-workspace.html), [guide](blueprint-lens/references/c4-workspace.md)) |
| 7 | **Official AWS and Azure icons** | Done | Import one icon file from the official package you downloaded with `brands import`; Blueprint Lens never ships the icon sets ([guide](blueprint-lens/references/brand-marks.md#official-icon-packs-aws-azure-and-others)) |
| 8 | **Generic infrastructure icons** | Done | Server, router, switch, firewall, load balancer, storage, container, function, gateway, monitoring, network, mainframe and enterprise application ([guide](blueprint-lens/references/brand-marks.md#generic-icons)) |

## Install into your AI agent

Blueprint Lens is an agent Skill: you describe a system to your AI coding agent
(Claude Code, Codex, Cursor, and others) and it produces the diagram.

### Option 1: ask your agent (recommended)

Paste this into Claude Code, Codex, Cursor, or any agent that can run commands:

```text
Install Blueprint Lens for me by following https://raw.githubusercontent.com/SandyeepSharma/blueprint-lens/main/INSTALL.md
```

The agent checks for Node.js, asks before replacing an existing install, installs
the Skill, and reports what it did. The steps it follows are in [INSTALL.md](INSTALL.md).

### Option 2: run the command yourself

Requires Node.js 18 or later. For Claude Code, in all projects:

```bash
npx -y skills@latest add SandyeepSharma/blueprint-lens --skill blueprint-lens --skill blueprint-lens-pr --agent claude-code --global --copy --yes
```

For other agents, replace `claude-code` with `cursor`, `codex`, `opencode`,
`github-copilot`, or `devin`, or repeat `--agent` to install into several at once.

- Leave out `--global` to install for the current project only.
- Leave out `--skill blueprint-lens-pr` if you don't want the pull request companion.
- To update, run the same command again. To remove:

  ```bash
  npx -y skills@latest remove blueprint-lens blueprint-lens-pr --agent claude-code --global --yes
  ```

<details>
<summary>Agents that can't run commands (Claude.ai, Project Knowledge)</summary>

Download the Blueprint Lens Skill package,
[`blueprint-lens.zip`](https://github.com/SandyeepSharma/blueprint-lens/raw/main/blueprint-lens.zip),
and upload it in Claude.ai under **Settings → Capabilities → Skills**, or add it to a
project's knowledge.

</details>

> [!NOTE]
> If this repository is private, installing needs GitHub access to it
> (for example `gh auth login`).

### Use it

Ask your agent in plain language:

```text
Use blueprint-lens to draw: Browser -> API Gateway -> Orders service -> PostgreSQL.
Add component details and mark which connections are encrypted.
```

```text
Use blueprint-lens to draw the OIDC login, token refresh and logout session flow for our web app.
```

### Run it from a clone

```bash
git clone https://github.com/SandyeepSharma/blueprint-lens.git
cd blueprint-lens/blueprint-lens
node bin/blueprint-lens.mjs --help
```

The full user guide (diagram types, options, and examples) is in [GUIDE.md](GUIDE.md).

## Attribution and license

Blueprint Lens is a modified version of an open source project by tt-a1i and Cocoon AI.
The original copyright and attribution notices are preserved in [NOTICE](NOTICE) and
[LICENSE-MIT](LICENSE-MIT), as the license requires.

- Licensed under the [Apache License 2.0](LICENSE). Historical MIT grants are preserved in
  [LICENSE-MIT](LICENSE-MIT).
- Required notices are kept in [NOTICE](NOTICE); third-party components and brand marks
  keep their own terms, listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- Files we modify are marked as changed, as required by section 4(b) of the license.
- Third-party names and logos are the property of their respective owners. Their use here
  is for identification only and implies no endorsement.
