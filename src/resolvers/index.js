// Triage Copilot — UI Kit resolver (issue panel backend).
// Thin by design: all triage logic lives in src/pipeline.js, shared with
// the Rovo agent actions in src/index.js.

import ResolverModule from '@forge/resolver';
// @forge/resolver is CommonJS: in Forge's webpack bundle the default
// import resolves to the module namespace object, not the constructor,
// so `new Resolver()` throws "out_namespaceObject is not a constructor"
// at module load (see Forge logs). Take the real constructor explicitly.
const Resolver = ResolverModule.default || ResolverModule;
import { getIssue, getPriorities, updateIssue, addComment } from '../jira.js';
import { runTriage } from '../pipeline.js';

const resolver = new Resolver();

resolver.define('getIssue', async ({ payload }) => {
  const issue = await getIssue(payload.issueKey);
  const fields = issue.fields || {};
  return {
    key: issue.key,
    summary: fields.summary || '',
    status: fields.status?.name || '',
    issueType: fields.issuetype?.name || '',
    priority: fields.priority?.name || null,
    assignee: fields.assignee?.displayName || null,
    labels: fields.labels || [],
  };
});

resolver.define('getSuggestion', async ({ payload }) => runTriage(payload.issueKey));

resolver.define('applySuggestion', async ({ payload }) => {
  const { issueKey, priority, labels, assigneeAccountId, commentText, postComment } = payload;
  const fields = {};
  if (priority) {
    const priorities = await getPriorities();
    const match = priorities.find((p) => p.name.toLowerCase() === String(priority).toLowerCase());
    if (match) fields.priority = { id: match.id };
  }
  if (Array.isArray(labels) && labels.length > 0) fields.labels = labels;
  if (assigneeAccountId) fields.assignee = { accountId: assigneeAccountId };
  if (Object.keys(fields).length > 0) await updateIssue(issueKey, fields);
  let commentAdded = false;
  if (postComment && commentText && String(commentText).trim()) {
    await addComment(issueKey, String(commentText).trim());
    commentAdded = true;
  }
  return { ok: true, updatedFields: Object.keys(fields), commentAdded };
});

export const handler = resolver.getDefinitions();
