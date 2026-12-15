# Install Blueprint Lens (instructions for AI agents)

You are an AI coding agent. The user asked you to install Blueprint Lens, an agent
Skill that turns system descriptions and repositories into interactive diagrams.
Follow these steps in order. Do not skip a confirmation step.

The Skill is published from <https://github.com/SandyeepSharma/blueprint-lens>.
It contains two Skills: `blueprint-lens` (diagrams) and `blueprint-lens-pr`
(optional pull request companion).

## 1. Check the prerequisites

Run `node --version`. Node.js 18 or later is required. If it is missing or older,
stop and tell the user to install Node.js first.

## 2. Choose the agent and the scope

- **Agent:** use the agent you are running in. Supported values: `claude-code`,
  `cursor`, `codex`, `opencode`, `github-copilot`, `devin`. Install into more
  agents only if the user asks.
- **Scope:** install globally (all projects, `--global`) unless the user asked for
  the current project only.

## 3. Check for an existing install

Run `npx -y skills@latest list`. If a skill named `blueprint-lens` or `blueprint-lens-pr` is
already installed for the chosen agent, tell the user it will be replaced by
the version from this repository and wait for their confirmation before continuing.

## 4. Install

Replace `<agent>` with the agent from step 2. Leave out `--global` for a
project-only install.

```bash
npx -y skills@latest add SandyeepSharma/blueprint-lens --skill blueprint-lens --skill blueprint-lens-pr --agent <agent> --global --copy --yes
```

If the user only wants diagrams, leave out `--skill blueprint-lens-pr`.

If the command cannot reach the repository, it may be private. Ask the user to
sign in to GitHub with access to it (for example `gh auth login`), then retry once.

## 5. Verify and report

Run `npx -y skills@latest list` and confirm that `blueprint-lens` (and `blueprint-lens-pr`, if
installed) appear for the chosen agent. Then tell the user:

- which agent and scope you installed into, and whether anything was replaced;
- that a new agent session may be needed before the Skill is picked up;
- a first prompt to try, for example:
  `Use blueprint-lens to draw: Browser -> API Gateway -> Orders service -> PostgreSQL.`

If any step failed, report it plainly. A partial install is not a success.
