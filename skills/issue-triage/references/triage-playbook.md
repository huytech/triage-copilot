# Triage playbook (reference for the issue-triage skill)

How Triage Copilot builds a suggestion. Use this when the user asks how
a priority, label, or assignee was chosen.

## Priority bands

The engine scores the issue text (summary + description) starting from a
base of 15, then maps the score to a priority:

| Score | Priority |
| ----- | -------- |
| >= 50 | Highest |
| >= 35 | High |
| >= 15 | Medium |
| >= -5 | Low |
| < -5  | Lowest |

Weights: outage/crash/data loss/security +45; urgent/critical/blocking
+30; error/broken +18; performance +10; feature request/question −18;
copy/wording −12. Issue type also weighs in: Bug +12, Incident +25,
Epic −5.

## Label taxonomy

Keyword rules, always explainable:

| Keywords | Label |
| -------- | ----- |
| crash, exception, error, 500, stack trace | bug |
| login, auth, SSO, password, permission, 403 | auth |
| slow, latency, timeout, performance, memory | performance |
| UI, layout, CSS, button, modal, responsive | ui |
| API, endpoint, webhook, integration | api |
| billing, payment, invoice, subscription, refund | billing |
| security, vulnerability, XSS, CSRF, injection | security |
| mobile, iOS, Android | mobile |
| docs, documentation, guide | docs |
| onboarding, setup, getting started | onboarding |
| export, import, CSV, report | data |
| email, notification, Slack, alert | notifications |

Labels the issue already has are never suggested again.

## Assignee ranking

Candidates are the users assignable to the issue. Each is scored as
`similar issues handled recently × 10 − current open issues (capped at 10)`.
"Similar" means resolved issues with the same labels (or components) in
the same project. The ranking prefers real experience first and uses
current load only as a tiebreaker. If nobody has similar experience, the
least-loaded assignable person ranks first, and the suggestion says so.

## Draft first response

Template-based: acknowledges the reporter, states the suggested priority
and labels, names the suggested assignee with reasons, and — for bugs and
incidents missing them — asks for steps to reproduce and the environment.
It is always labelled as a suggestion, never posted without confirmation.
