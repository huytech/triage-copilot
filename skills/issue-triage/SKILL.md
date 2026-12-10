---
name: issue-triage
description: Triage a Jira issue using team context when a user needs a priority, labels, assignee, or a draft first response for an issue. Use this skill whenever someone asks to triage, prioritize, assign, or draft a reply for a Jira issue.
allowed-tools: triage-issue apply-triage list-untriaged
---

# Jira issue triage

Triage means turning a raw, unexamined Jira issue into routed work: a
priority, a set of labels, an assignee, and a draft first response for the
reporter. Never triage from the summary alone — always ground the suggestion
in the issue and in team context first.

## Workflow

1. **Fetch the issue.** Call `triage-issue` with the issue key (for
   example `PROJ-123`). It returns a structured suggestion: priority with
   reasons, labels, a ranked assignee with reasons, similar past issues,
   and a draft first response.
2. **Read the reasons before you repeat them.** The suggestion explains
   itself: priority reasons, label rules matched, and why the assignee was
   picked (similar work handled recently, current open load). Present those
   reasons to the user — never present a priority or assignee without them.
3. **Handle the no-assignee case honestly.** If `triage-issue` returns no
   assignee, say so plainly and ask the user to pick one. Never invent a
   person, a team, or a workload number.
4. **Apply only when the user confirms.** Call `apply-triage` only after
   the user has agreed to the suggestion (or to an edited version of it).
   Pass exactly what was agreed: `priority`, `labelsCsv`
   (comma-separated), `assigneeAccountId`, `commentText`, and
   `postComment` (true only if the user wants the draft posted as a
   comment). If the user edits the draft response, post the edited text.
5. **Batch triage.** If the user asks to triage a whole project, call
   `list-untriaged` with the project key first (omit the key to search
   every project when the user names none — never invent a key), then
   triage the returned issues one by one, starting with the oldest.
   Summarize the batch at the end: how many triaged, how many still need
   a human decision.

## Rules

- Priority, labels, and assignee are suggestions, not decisions. The user
  (or the issue panel's Apply button) makes the final call.
- Never change an issue without going through `apply-triage`, and never
  call `apply-triage` without the user's confirmation in this conversation.
- If `triage-issue` reports `llmRefined: true`, you may mention that a
  Forge LLM polished the suggestion. If it reports `llmRefined: false`,
  say the suggestion was built from issue and team context with no LLM
  call — do not claim otherwise.
- If an action fails (for example the issue key does not exist, or the
  project has no assignable users), report the failure and what the user
  can do next instead of guessing a result.

## Reference

See `references/triage-playbook.md` for the priority bands, the label
taxonomy, and how assignee ranking works. Use it when the user asks how
a suggestion was made.
