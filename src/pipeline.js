// Triage Copilot — shared triage pipeline.
//
// One code path serves every surface (issue panel resolver + Rovo actions),
// so the panel and the agent can never disagree about an issue:
//   1. fetch the issue            (src/jira.js)
//   2. suggest labels             (src/triage.js — deterministic)
//   3. gather team context        (src/jira.js — assignees, similar work)
//   4. run the deterministic engine (src/triage.js)
//   5. optionally refine with Forge LLM (src/llm.js — OFF by default)

import { getIssue, getAssigneeCandidates } from './jira.js';
import { suggestLabels, triageIssue, adfToText } from './triage.js';
import { refineSuggestionWithLlm, llmEnabled } from './llm.js';

export async function runTriage(issueKey) {
  if (!issueKey || typeof issueKey !== 'string') {
    throw new Error('runTriage requires an issue key, for example PROJ-123.');
  }
  const issue = await getIssue(issueKey.trim().toUpperCase());
  const fields = issue.fields || {};
  const issueText = `${fields.summary || ''}\n${adfToText(fields.description)}`;
  const { labels } = suggestLabels(issueText, fields.labels || []);
  const { candidates, similarIssues } = await getAssigneeCandidates(issue, labels);
  const suggestion = triageIssue(issue, { candidates, similarIssues });

  const refined = await refineSuggestionWithLlm(issue, suggestion);
  return {
    ...suggestion,
    llmEnabled: llmEnabled(),
    llmRefined: Boolean(refined),
    ...(refined || {}),
  };
}
