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

## Getting started

Blueprint Lens is an agent Skill: you describe a system to your AI coding agent
(Claude Code, Codex, Cursor, and others) and it produces the diagram.

```bash
git clone https://github.com/SandyeepSharma/blueprint-lens.git
cd blueprint-lens/archify
node bin/archify.mjs --help
```

The full upstream documentation (installation options, diagram types, and examples) is
in [README_EN.md](README_EN.md), also available in
[简体中文](README_ZH.md), [日本語](README_JA.md), and [한국어](README_KO.md).
Those files describe Archify as published upstream.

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
