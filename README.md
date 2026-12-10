# Triage Copilot — Codegeist 2026

**Category:** Apps for Software Teams
**Bonus:** Best Agents — Rovo/Assignable agents ($1,500)

Context-aware Jira issue triage. New issues arrive raw; Triage Copilot turns
them into routed work — priority, labels, assignee, and a draft first
response — grounded in the issue itself and in team context (who has done
similar work, who is currently loaded). Two surfaces, one engine:

1. **Jira issue panel** (`jira:issuePanel`) — open any issue, get a
   suggestion with reasons, edit the draft first response, and apply
   priority + labels + assignee + comment in one click.
2. **Rovo agent** (`rovo:agent` + `rovo:skill`) — chat with Triage Copilot:
   "Triage the newest untriaged issues in PROJ", "Triage PROJ-123",
   "Who should handle this issue?". The agent applies a suggestion only
   after you confirm it. The `issue-triage` skill is reusable, so other
   agents can invoke the same triage tools.

## How the AI works (and what it costs)

- **Primary AI: the Rovo agent.** Its LLM reasoning is billed to the
  customer organization's pooled Rovo credits — **$0 to the developer**.
- **Grounding: a deterministic engine** (`src/triage.js`). Priority bands,
  a label taxonomy, and assignee ranking (similar past work first, current
  load as tiebreaker) are plain, explainable rules over live Jira data
  fetched via the Forge API. The Rovo LLM reasons over this structured
  output instead of guessing.
- **Optional Forge LLM refinement** (`src/llm.js`, Haiku 4.5): OFF by
  default. Enable with `forge variables set USE_FORGE_LLM true`. Capped
  at 50 calls/day per installation. Forge LLMs have **no free allowance**:
  Haiku 4.5 costs $1 per 1M input tokens and $5 per 1M output tokens, so
  one triage refinement (~2,000 in + ~400 out tokens) is roughly **$0.004**.
  100 triages ≈ $0.40. Any LLM failure falls back to the deterministic
  suggestion.

## Project layout

```
manifest.yml                  # modules, permissions, app.rovo metadata
src/
  index.js                    # Rovo action handlers + resolver export
  jira.js                     # Jira REST helpers (asApp)
  triage.js                   # deterministic triage engine (pure, tested)
  pipeline.js                 # shared triage pipeline (panel + agent)
  llm.js                      # optional Forge LLM refinement (gated, capped)
  resolvers/index.js          # UI Kit resolver: getIssue/getSuggestion/applySuggestion
  frontend/index.jsx          # issue panel UI (@forge/react)
skills/issue-triage/          # reusable Rovo skill (SKILL.md + playbook)
resource/agent/prompts/       # Rovo agent prompt
static/icons/triage.svg
test/triage.test.js           # unit tests for the engine (no Jira needed)
```

## Build & test locally (no Atlassian login needed)

```bash
npm install
npm test          # unit tests for the triage engine
npx forge lint    # manifest + bundle validation (CLI 16.1.0)
```

## Deploy & install (needs Atlassian login)

```bash
forge login                       # or FORGE_EMAIL + FORGE_API_TOKEN
forge register                    # assigns the real app ID in manifest.yml
forge deploy                      # deploy to development
forge install                     # install on https://huynpdev.atlassian.net
# — or provision a separate demo site: forge install --demo-site
forge tunnel                      # local dev with hot reload
```

Requirements on the site: **Rovo must be activated** (the agent needs it).
The existing site https://huynpdev.atlassian.net already has Jira +
Confluence + JSM on the linked Atlassian account — check Rovo is turned
on there (Atlassian admin → Rovo) before installing. Demo sites from
`forge install --demo-site` include Rovo and seeded data, and stay active
for 90 days.

## Optional: turn on Forge LLM refinement

```bash
forge variables set USE_FORGE_LLM true --environment production
```

Watch the spend in the Developer Console (usage by model). The 50/day cap
is enforced in code per installation; the panel always shows whether a
suggestion was LLM-refined or built with no LLM call.

## Demo data (for the video)

Create 3–4 issues on the demo site before recording, for example:

- `PROJ-101` Bug, "Production outage: login crashes with 500 error",
  no assignee, no labels → expects Highest, labels bug + auth.
- `PROJ-102` Story, "Feature request: dark mode for the dashboard" →
  expects Low.
- `PROJ-103` Bug, "Checkout page is slow on mobile" → performance +
  mobile labels.
- A few older resolved issues with matching labels so the assignee
  ranking has similar work to find.

## Submission checklist (Devpost, closes Dec 22 2026 12:00 PM PT)

- [ ] `forge deploy` to production, `forge install` on the demo site
- [ ] Create an installation link for the judges (developer console →
      Start sharing your app) and test it in a fresh browser
- [ ] Record the demo video (< 5 min, public YouTube) — see demo-script.md
- [ ] Devpost form: category "Apps for Software Teams", bonus
      "Best Agents - Rovo/Assignable agents", public GitHub repo link,
      installation link, video link, explanation of the Forge + Rovo
      integration
- [ ] Submit before Dec 22 2026 12:00 PM PT (Dec 23 03:00 Vietnam time)

## Costs to the developer

- Forge platform: free monthly allowance covers demo-scale use (200,000
  GB-seconds of function time, etc.). No payment method is needed for the
  free tier.
- Forge LLM: $0 while `USE_FORGE_LLM` is off (default). ~$0.004/triage
  when on (Haiku 4.5, capped at 50/day).
- Rovo agent usage: billed to the customer org, not the developer.
