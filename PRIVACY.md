# Privacy Policy — Triage Copilot

Last updated: December 10, 2026.

Triage Copilot is a Forge app for Jira, built for the Atlassian Codegeist 2026 hackathon by huytech (Nguyễn Phát Huy, huynp.dev@gmail.com).

## What the app accesses

When you open the Triage Copilot issue panel or use the Triage Copilot Rovo agent, the app reads the following from your Jira site, using the scopes you granted at install time (`read:jira-work`, `write:jira-work`, `read:jira-user`):

- The open issue's summary, description, type, priority, labels and status.
- The project's assignable users (display name and account ID) and their open issues, only to suggest an assignee.
- Issues similar to the open one, only to ground the suggestion.

This data is processed in memory for a single triage request and is **not** copied to any server outside Atlassian's Forge platform.

## What the app stores

- **Nothing personal.** The app does not store display names, account IDs, issue content or comments.
- The only thing kept in Forge storage is an anonymous counter used by the optional Forge LLM refinement: the number of refinement calls made per day, to enforce a 50-calls-per-day cap. The counter holds no user or issue information.
- Forge LLM refinement is **off by default**. It runs only if the site admin sets the `USE_FORGE_LLM` variable to `true`.

## What the app changes

Only when you press **Apply triage** (or confirm in the Rovo agent chat): the app sets the issue's priority, labels and assignee, and optionally posts the draft first-response comment you approved. Nothing is changed without your confirmation.

## Third parties

The app sends no data to any third party. The optional LLM refinement uses Atlassian's Forge LLM service (Claude Haiku) and only when explicitly enabled.

## Contact

Questions about this policy: huynp.dev@gmail.com.
