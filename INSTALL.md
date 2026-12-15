# Install Blueprint Lens (instructions for AI agents)

You are an AI coding agent. The user asked you to install Blueprint Lens, an agent
Skill that turns system descriptions and repositories into interactive diagrams.
Follow these steps in order. Do not skip a confirmation step.

The Skill is published from <https://github.com/SandyeepSharma/blueprint-lens>.
Inside the package the Skill folders keep their internal names `archify` (diagrams)
and `archify-pr` (optional pull request companion). Install those two names from
this repository only. Do not install from `tt-a1i/archify` or `archify.si`: those
are the upstream project and do not contain Blueprint Lens.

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

Run `npx -y skills@latest list`. If a skill named `archify` or `archify-pr` is
already installed for the chosen agent, tell the user it will be replaced by
Blueprint Lens and wait for their confirmation before continuing.

## 4. Install

Replace `<agent>` with the agent from step 2. Leave out `--global` for a
project-only install.

```bash
npx -y skills@latest add SandyeepSharma/blueprint-lens --skill archify --skill archify-pr --agent <agent> --global --copy --yes
```

If the user only wants diagrams, leave out `--skill archify-pr`.

If the command cannot reach the repository, it may be private. Ask the user to
sign in to GitHub with access to it (for example `gh auth login`), then retry once.

## 5. Turn off upstream update reminders

The installed Skill contains an update reminder that points to upstream Archify.
Following it would replace Blueprint Lens with the original project. Ask the user
before editing their shell profile, then add:

```bash
export ARCHIFY_UPDATE_CHECK_DISABLED=1
export ARCHIFY_UPDATE_NOTICE_DISABLED=1
```

## 6. Verify and report

Run `npx -y skills@latest list` and confirm that `archify` (and `archify-pr`, if
installed) appear for the chosen agent. Then tell the user:

- which agent and scope you installed into, and whether anything was replaced;
- whether the update reminder variables were added;
- that a new agent session may be needed before the Skill is picked up;
- a first prompt to try, for example:
  `Use archify to draw: Browser -> API Gateway -> Orders service -> PostgreSQL.`

If any step failed, report it plainly. A partial install is not a success.
