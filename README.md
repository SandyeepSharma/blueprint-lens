# Blueprint Lens

**Interactive architecture diagrams that explain themselves.**

Blueprint Lens turns a system description, a Mermaid diagram, or a real codebase into an
explorable, standalone HTML diagram. Our focus is on making every diagram answer two
questions for the reader: **what is this component, and why is it here?**

> Blueprint Lens is a modified version of [Archify](https://github.com/tt-a1i/archify)
> by tt-a1i, used under the Apache License 2.0. It is an independent project and is not
> affiliated with or endorsed by the Archify maintainers. See [Attribution and license](#attribution-and-license).

## Status

Blueprint Lens currently matches **Archify 3.3.5** feature-for-feature. Our own features are
in development (see the [roadmap](#roadmap)).

Internal command, package, and Skill names still use `archify` (for example,
`node archify/bin/archify.mjs`). We keep them unchanged for now so we can continue to
merge improvements from upstream cleanly.

## What it does today

- **10 diagram types:** architecture, workflow, sequence, data flow, lifecycle/state, ERD,
  class, tree, timeline, and waterfall
- **Interactive output:** standalone HTML with pan/zoom, focus, dark and light themes, and
  SVG, PNG, and WebM export
- **Repository analysis:** trace a real codebase and map its architecture with source evidence
- **Guided stories and PR walkthroughs:** step-by-step narration of a system or a change
- **Built-in technology logos** for common cloud, data, AI, and CI/CD tools
- **Reader context:** component details, connection details, and a security overlay
  (Blueprint Lens additions)

## Roadmap

| # | Feature | Status | Description |
|---|---------|--------|-------------|
| 1 | **Component details on click** | Done | A side panel showing *What it is*, *Why it exists*, owner, tech stack, criticality, and links (runbook, repository, dashboard) |
| 2 | **More infrastructure and CI/CD logos** | Done (AWS and Azure pending) | Nginx, Vault, Istio, Envoy, Kong, Tekton, FluxCD, SonarQube, Artifactory, Trivy, Keycloak, OpenTelemetry, and more |
| 3 | **Session flow diagrams** | Done | Login, token refresh, and logout as a sequence ([OIDC example](archify/examples/oidc-session.sequence.json)) and session states as a lifecycle ([example](archify/examples/session-states.lifecycle.json)) |
| 4 | **Connection details on click** | Done | Protocol, port, sync/async, authentication, encryption, and data classification for each arrow |
| 5 | **Security overlay** | Done | Badges for internet-facing and sensitive components, red dashed unencrypted connections, and a findings list ([example](archify/examples/secure-web-app.architecture.json)) |

## Install into your AI agent

Blueprint Lens is an agent Skill: you describe a system to your AI coding agent
(Claude Code, Codex, Cursor, and others) and it produces the diagram. Install it
straight from this repository with the [Skills CLI](https://www.npmjs.com/package/skills)
(Node.js 18 or later).

**Claude Code** (all projects):

```bash
npx -y skills@latest add SandyeepSharma/blueprint-lens --skill archify --skill archify-pr --agent claude-code --global --copy --yes
```

**Other agents:** replace `claude-code` with `cursor`, `codex`, `opencode`,
`github-copilot`, or `devin`. Repeat `--agent` to install into several agents at once:

```bash
npx -y skills@latest add SandyeepSharma/blueprint-lens --skill archify --skill archify-pr --agent claude-code --agent cursor --agent codex --global --copy --yes
```

- Leave out `--global` to install for the current project only.
- `archify-pr` is the optional pull request companion. Leave out `--skill archify-pr`
  if you only want diagrams.
- To update, run the same command again. To remove:

  ```bash
  npx -y skills@latest remove archify archify-pr --agent claude-code --global --yes
  ```

**Claude.ai:** download [`archify.zip`](https://github.com/SandyeepSharma/blueprint-lens/raw/main/archify.zip)
and upload it under **Settings → Capabilities → Skills**.

**Manual copy:** clone the repository and copy the `archify` folder into your agent's
skills folder, for example `~/.claude/skills/archify` for Claude Code.

> [!IMPORTANT]
> - **The skill keeps the name `archify`.** Installing Blueprint Lens replaces an
>   upstream Archify install for the same agent, and the other way round.
> - **Turn off upstream update reminders.** The built-in update reminder points to
>   upstream Archify. Following it would replace Blueprint Lens with the original.
>   Set these environment variables in your shell profile:
>
>   ```bash
>   export ARCHIFY_UPDATE_CHECK_DISABLED=1
>   export ARCHIFY_UPDATE_NOTICE_DISABLED=1
>   ```
>
> - **Private repository:** if this repository is private, the install command needs
>   Git access to it (for example, signed in with `gh auth login`).

### Use it

Ask your agent in plain language:

```text
Use archify to draw: Browser -> API Gateway -> Orders service -> PostgreSQL.
Add component details and mark which connections are encrypted.
```

```text
Use archify to draw the OIDC login, token refresh and logout session flow for our web app.
```

### Run it from a clone

```bash
git clone https://github.com/SandyeepSharma/blueprint-lens.git
cd blueprint-lens/archify
node bin/archify.mjs --help
```

The full upstream documentation (diagram types, options, and examples) is in
[README_EN.md](README_EN.md), also available in
[简体中文](README_ZH.md), [日本語](README_JA.md), and [한국어](README_KO.md).
Those files describe Archify as published upstream, so their install commands
install the original Archify, not Blueprint Lens.

## Staying in sync with upstream

```bash
git remote add upstream https://github.com/tt-a1i/archify.git
git fetch upstream
git merge upstream/main
```

## Attribution and license

Blueprint Lens is derived from [Archify](https://github.com/tt-a1i/archify),
Copyright (c) 2026 tt-a1i and Copyright (c) 2025 Cocoon AI.

- Licensed under the [Apache License 2.0](LICENSE). Historical MIT grants are preserved in
  [LICENSE-MIT](LICENSE-MIT).
- Required notices are kept in [NOTICE](NOTICE); third-party components and brand marks
  keep their own terms, listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- Files we modify are marked as changed, as required by section 4(b) of the license.
- "Archify" and all third-party names and logos are the property of their respective
  owners. Their use here is for identification only and implies no endorsement.
