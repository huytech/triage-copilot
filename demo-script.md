# Demo video script — Triage Copilot (target: under 4 minutes)

Public YouTube, under 5 minutes (Codegeist requirement). Record on the
demo site with the seeded issues from README.md. No facecam needed;
screen + voiceover is fine.

## 0:00–0:25 — The problem
"Every morning, someone on the team opens Jira and faces a pile of
untriaged issues. Who looks at this first? How urgent is it? Who knows
this part of the codebase? Today that triage is manual, slow, and
inconsistent — and reporters wait days for a first response."
Show: a Jira project with several unassigned, unlabeled issues.

## 0:25–1:30 — The issue panel
Open PROJ-101 ("Production outage: login crashes with 500 error").
Click the Triage Copilot panel.
- "It reads the issue, then checks team context: who fixed similar login
  issues before, and who is free right now."
- Show the suggestion: Highest priority with reasons, labels bug + auth,
  assignee Lan with reasons, similar past issue PROJ-88.
- Show the editable draft first response.
- Click "Apply triage": priority, labels, assignee update live, and the
  comment posts.
Say the line: "Every suggestion explains itself — no black box."

## 1:30–2:30 — The Rovo agent
Open Rovo Chat. Ask: "Triage the newest untriaged issues in PROJ."
- The agent calls the same triage tools, summarizes the batch, and asks
  for confirmation before applying anything.
- Confirm one, show the issue updating in Jira.
Say the line: "Same engine, two surfaces — the panel for one issue,
the agent for the whole backlog. And the agent never applies anything
without your OK."

## 2:30–3:20 — How it works (30 seconds of architecture)
Quick overlay (no live coding):
- Forge app: issue panel + Rovo agent + reusable issue-triage skill.
- Deterministic engine grounds every suggestion in live Jira data.
- Rovo LLM reasons over that structure; Forge LLM (Haiku) refinement
  is optional, off by default, capped at 50/day — about $0.004 a triage.
- Rovo usage is billed to the customer org, not the developer.

## 3:20–3:50 — Close
"Triage Copilot turns a raw issue into routed work in seconds — with
reasons, not guesses. Built on Forge, for the Apps for Software Teams
category and the Best Agents — Rovo bonus."
End card: app name, Devpost project link, GitHub repo link.

## Recording checklist
- [ ] Demo site has the 3–4 seeded issues + a few resolved lookalikes
- [ ] Panel shows "No LLM call was made" (default) — say so on camera
- [ ] Capture the Apply click and the issue updating in one take
- [ ] Keep the whole video under 5:00; aim for ~4:00
