// Triage Copilot — deterministic triage engine.
//
// Pure functions only: no Forge imports, so this file can be unit-tested
// with plain Node (`npm test`). The engine is the grounding layer for both
// surfaces of the app:
//   - the Jira issue panel (src/resolvers/index.js -> src/pipeline.js)
//   - the Rovo agent (src/index.js -> src/pipeline.js), whose LLM reasons
//     over the structured output of this engine instead of guessing.
// An optional Forge LLM refinement (Haiku) can polish the suggestion — see
// src/llm.js. It is OFF by default and never required.

export const PRIORITIES = ['Highest', 'High', 'Medium', 'Low', 'Lowest'];

// ---------------------------------------------------------------------------
// Plain-text extraction from Jira ADF (Atlassian Document Format) bodies.
// Jira stores issue descriptions as ADF JSON, not plain text.
// ---------------------------------------------------------------------------
export function adfToText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(adfToText).join('\n');
  if (typeof node !== 'object') return '';
  if (node.type === 'text') return node.text || '';
  if (node.type === 'mention') return node.attrs?.text || '';
  if (node.type === 'hardBreak') return '\n';
  if (Array.isArray(node.content)) {
    const sep = node.type === 'paragraph' || node.type === 'heading' ? '\n' : ' ';
    return node.content.map(adfToText).join(sep);
  }
  return '';
}

// ---------------------------------------------------------------------------
// Priority scoring. Base 15 (a plain, unremarkable issue lands on Medium).
// Signals add or subtract weight; the band mapping is in scorePriority().
// ---------------------------------------------------------------------------
const PRIORITY_SIGNALS = [
  { pattern: /\b(outage|service down|production down|crash|data loss|data-loss|security breach|breach|vulnerab|exploit|sev-?1|\bp0\b)\b/i, weight: 45, reason: 'Mentions an outage, crash, data loss or security issue' },
  { pattern: /\b(urgent|critical|blocker|blocked|blocking|sev-?2|\bp1\b)\b/i, weight: 30, reason: 'Marked urgent, critical or blocking' },
  { pattern: /\b(error|exception|500|fails|failing|broken|not working|can'?t (log ?in|save|load|access|open))\b/i, weight: 18, reason: 'Describes an error or broken functionality' },
  { pattern: /\b(slow|latency|timeout|performance|memory leak|hangs|freezes)\b/i, weight: 10, reason: 'Performance-related report' },
  { pattern: /\b(feature request|enhancement|improvement|nice to have|question|how (do|can|to))\b/i, weight: -18, reason: 'Reads like a feature request or question, not an incident' },
  { pattern: /\b(typo|wording|copy|label|translation|color|colour|spacing)\b/i, weight: -12, reason: 'Minor copy, wording or cosmetic issue' },
];

const ISSUE_TYPE_WEIGHTS = {
  Bug: 12,
  Incident: 25,
  Task: 0,
  Story: 0,
  Epic: -5,
  'Sub-task': 0,
};

export function scorePriority(issueText, issueType) {
  const text = issueText || '';
  let score = 15;
  const reasons = [];
  for (const signal of PRIORITY_SIGNALS) {
    if (signal.pattern.test(text)) {
      score += signal.weight;
      reasons.push(signal.reason);
    }
  }
  const typeWeight = ISSUE_TYPE_WEIGHTS[issueType] ?? 0;
  if (typeWeight !== 0) {
    score += typeWeight;
    reasons.push(`Issue type is ${issueType}`);
  }
  let priority;
  if (score >= 50) priority = 'Highest';
  else if (score >= 35) priority = 'High';
  else if (score >= 15) priority = 'Medium';
  else if (score >= -5) priority = 'Low';
  else priority = 'Lowest';
  return { score, priority, reasons };
}

// ---------------------------------------------------------------------------
// Label taxonomy. Keyword rules only — labels are always explainable.
// ---------------------------------------------------------------------------
export const LABEL_RULES = [
  { pattern: /\b(crash|exception|error|500|stack ?trace)\b/i, label: 'bug' },
  { pattern: /\b(log ?in|login|auth|sso|password|permission|access denied|403|oauth)\b/i, label: 'auth' },
  { pattern: /\b(slow|latency|timeout|performance|memory|cpu)\b/i, label: 'performance' },
  { pattern: /\b(ui|layout|css|button|modal|alignment|responsive|design)\b/i, label: 'ui' },
  { pattern: /\b(api|endpoint|webhook|integration)\b/i, label: 'api' },
  { pattern: /\b(billing|payment|invoice|subscription|refund|charge)\b/i, label: 'billing' },
  { pattern: /\b(security|vulnerab|xss|csrf|injection|exploit)\b/i, label: 'security' },
  { pattern: /\b(mobile|ios|android|iphone)\b/i, label: 'mobile' },
  { pattern: /\b(doc|documentation|docs|readme|guide)\b/i, label: 'docs' },
  { pattern: /\b(onboard|onboarding|setup|getting started)\b/i, label: 'onboarding' },
  { pattern: /\b(export|import|csv|report)\b/i, label: 'data' },
  { pattern: /\b(email|notification|slack|alert)\b/i, label: 'notifications' },
];

export function suggestLabels(issueText, existingLabels = []) {
  const text = issueText || '';
  const labels = [];
  const labelReasons = [];
  for (const rule of LABEL_RULES) {
    if (rule.pattern.test(text) && !labels.includes(rule.label)) {
      labels.push(rule.label);
      labelReasons.push(`Matched keyword rule for "${rule.label}"`);
    }
  }
  // Never suggest a label the issue already has; keep the final list tidy.
  const fresh = labels.filter((label) => !existingLabels.includes(label));
  return { labels: fresh, labelReasons, alreadyHad: labels.filter((label) => existingLabels.includes(label)) };
}

// ---------------------------------------------------------------------------
// Assignee ranking. Candidates come from src/jira.js (assignable users +
// their recent similar work + current open load). Score: similar work wins,
// current load breaks ties. Never invents a person — no candidates, no pick.
// ---------------------------------------------------------------------------
export function rankAssignees(candidates) {
  const ranked = (candidates || [])
    .map((c) => {
      const similar = c.similarCount || 0;
      const open = c.openCount || 0;
      const score = similar * 10 - Math.min(open, 10);
      const reasons = [];
      if (similar > 0) reasons.push(`Handled ${similar} similar issue${similar === 1 ? '' : 's'} recently`);
      reasons.push(`Currently has ${open} open issue${open === 1 ? '' : 's'}`);
      return { ...c, score, reasons };
    })
    .sort((a, b) => b.score - a.score || a.openCount - b.openCount);
  return ranked;
}

// ---------------------------------------------------------------------------
// Inline markdown -> ADF. The draft first response uses **bold**, `code`
// and *italic*; Jira comments are ADF, so a plain-text wrap would show the
// markers literally (seen on the demo site: "**Medium**, `performance`").
// Pure function, no Forge dependency, so it is unit-tested.
// ---------------------------------------------------------------------------
export { textToAdf } from './adf.js';

// ---------------------------------------------------------------------------
// Draft first response. Template-based, honest about being a suggestion,
// and asks for the missing info that actually blocks a fix.
// ---------------------------------------------------------------------------
export function draftFirstResponse(issue, suggestion) {
  const reporter = issue.fields?.reporter?.displayName || 'there';
  const summary = issue.fields?.summary || '';
  const type = issue.fields?.issuetype?.name || 'issue';
  const lines = [];
  lines.push(`Hi ${reporter}, thanks for reporting this.`);
  lines.push('');
  lines.push(
    `I've triaged this ${type.toLowerCase()} as **${suggestion.priority}**` +
      (suggestion.labels.length ? ` and tagged it ${suggestion.labels.map((l) => '`' + l + '`').join(', ')}` : '') +
      '.',
  );
  if (suggestion.assignee) {
    lines.push(`${suggestion.assignee.displayName} looks like the best person to take a look next — ${suggestion.assignee.reasons.join('; ').toLowerCase()}.`);
  } else {
    lines.push('No assignee suggested yet — a maintainer will pick this up.');
  }
  lines.push('');
  // Ask for the one thing that most often blocks a fix, only when missing.
  const text = `${summary}\n${adfToText(issue.fields?.description)}`.toLowerCase();
  if ((type === 'Bug' || type === 'Incident') && !/(steps to reproduce|repro|expected|actual result)/.test(text)) {
    lines.push('Could you share the steps to reproduce and which environment (browser/app version) you saw this on? That will help us fix it faster.');
    lines.push('');
  }
  lines.push('Suggested by Triage Copilot — please confirm before acting on it.');
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Full pipeline entry point. `issue` is the raw Jira issue object.
// `context` = { candidates, similarIssues } gathered by src/jira.js.
// Returns a plain JSON-able suggestion the panel, the agent and the skill
// all share, so every surface explains itself the same way.
// ---------------------------------------------------------------------------
export function triageIssue(issue, context = {}) {
  const fields = issue.fields || {};
  const issueText = `${fields.summary || ''}\n${adfToText(fields.description)}`;
  const issueType = fields.issuetype?.name || 'Task';

  const { score, priority, reasons } = scorePriority(issueText, issueType);
  const { labels, labelReasons } = suggestLabels(issueText, fields.labels || []);
  const rankedAssignees = rankAssignees(context.candidates || []);
  const assignee = rankedAssignees[0] || null;

  const suggestion = {
    issueKey: issue.key,
    summary: fields.summary || '',
    issueType,
    currentPriority: fields.priority?.name || null,
    currentAssignee: fields.assignee?.displayName || null,
    priority,
    priorityScore: score,
    priorityReasons: reasons,
    labels,
    labelReasons,
    assignee: assignee
      ? { accountId: assignee.accountId, displayName: assignee.displayName, reasons: assignee.reasons }
      : null,
    assigneeAlternatives: rankedAssignees.slice(1, 3).map((a) => ({ accountId: a.accountId, displayName: a.displayName })),
    similarIssues: (context.similarIssues || []).map((s) => ({ key: s.key, summary: s.summary, status: s.status })),
    confidence: labels.length + reasons.length >= 2 ? 'high' : 'medium',
  };
  suggestion.draftResponse = draftFirstResponse(issue, suggestion);
  return suggestion;
}
