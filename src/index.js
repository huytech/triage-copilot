// Triage Copilot — Forge function entry point.
// Exports the UI Kit resolver plus the three Rovo action handlers.
// Action handlers return strings: Rovo passes the return value to the
// agent's LLM as the action result, and a JSON string keeps it structured.

import { handler } from './resolvers/index.js';
import { runTriage } from './pipeline.js';
import { getPriorities, updateIssue, addComment, searchIssues } from './jira.js';
import { stripInlineMarkdown } from './adf.js';

export { handler };

export async function triageIssue(payload) {
  const suggestion = await runTriage(payload.issueKey);
  // Rovo chat shows the draft literally, markdown markers included;
  // hand the agent a plain-text draft. The panel keeps the formatted one.
  return JSON.stringify(
    { ...suggestion, draftResponse: stripInlineMarkdown(suggestion.draftResponse) },
    null,
    2,
  );
}

export async function applyTriage(payload) {
  const { issueKey, priority, labelsCsv, assigneeAccountId, commentText, postComment } = payload;
  const fields = {};
  if (priority) {
    const priorities = await getPriorities();
    const match = priorities.find((p) => p.name.toLowerCase() === String(priority).toLowerCase());
    if (match) fields.priority = { id: match.id };
  }
  const labels = String(labelsCsv || '')
    .split(',')
    .map((label) => label.trim())
    .filter(Boolean);
  if (labels.length > 0) fields.labels = labels;
  if (assigneeAccountId) fields.assignee = { accountId: assigneeAccountId };
  if (Object.keys(fields).length > 0) await updateIssue(issueKey, fields);
  let commentAdded = false;
  const wantsComment = postComment === true || postComment === 'true';
  if (wantsComment && commentText && String(commentText).trim()) {
    await addComment(issueKey, String(commentText).trim());
    commentAdded = true;
  }
  const applied = [];
  if (fields.priority) applied.push(`priority → ${priority}`);
  if (fields.labels) applied.push(`labels → ${labels.join(', ')}`);
  if (fields.assignee) applied.push('assignee updated');
  if (commentAdded) applied.push('first-response comment posted');
  return applied.length > 0
    ? `Applied triage to ${issueKey}: ${applied.join('; ')}.`
    : `Nothing to apply on ${issueKey} — no changes were requested.`;
}

export async function listUntriaged(payload) {
  // projectKey is optional. When the user does not name a project, Rovo
  // has no way to discover real project keys, so it used to invent them
  // (SCRUM/KAN/TEST on the demo site — none exist — and the batch starter
  // always came back empty). Search every project instead.
  const projectKey = String(payload.projectKey || '').trim().toUpperCase();
  const max = Math.min(Math.max(parseInt(payload.maxResults || '10', 10) || 10, 1), 50);
  const projectClause = projectKey ? `project = ${projectKey} AND ` : '';
  const issues = await searchIssues(
    `${projectClause}assignee is EMPTY AND labels is EMPTY ORDER BY created DESC`,
    ['summary', 'issuetype', 'created', 'reporter', 'project'],
    max,
  );
  if (issues.length === 0) {
    return projectKey
      ? `No untriaged issues found in ${projectKey}.`
      : 'No untriaged issues found in any project.';
  }
  return JSON.stringify(
    issues.map((issue) => ({ key: issue.key, project: issue.projectKey, summary: issue.summary, created: issue.created })),
    null,
    2,
  );
}
