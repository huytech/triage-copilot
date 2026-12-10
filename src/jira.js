// Triage Copilot — Jira REST helpers (Forge `asApp` identity).
// All calls run as the installed app, so the app only ever sees the data
// its scopes allow: read:jira-work, write:jira-work, read:jira-user.

import api, { route } from '@forge/api';

// NOTE: Forge's `route` tag rejects a pre-built path passed as one
// interpolation (`route`${path}`` throws "Disallowing path manipulation
// attempt"). Every call site below passes a literal route template and
// interpolates only single values (issue key, project key, ...).
async function jiraFetch(url, options = {}) {
  const response = await api.asApp().requestJira(url, {
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    ...options,
  });
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`Jira API ${response.status}: ${body.slice(0, 300)}`);
  }
  // PUT update-issue returns 204 No Content: parsing an empty body as
  // JSON throws "Unexpected end of JSON input" AFTER the change already
  // landed server-side, so Apply looked failed while the fields changed.
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

export async function getIssue(issueKey) {
  return jiraFetch(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,issuetype,priority,labels,components,reporter,assignee,status,created,project`,
  );
}

export async function getPriorities() {
  const data = await jiraFetch(route`/rest/api/3/priority`);
  return data.map((p) => ({ id: p.id, name: p.name }));
}

export async function searchIssues(jql, fields = ['summary', 'status', 'assignee', 'labels'], maxResults = 10) {
  const data = await jiraFetch(route`/rest/api/3/search/jql`, {
    method: 'POST',
    body: JSON.stringify({ jql, fields, maxResults }),
  });
  return (data.issues || []).map((issue) => ({
    key: issue.key,
    summary: issue.fields?.summary || '',
    status: issue.fields?.status?.name || '',
    assigneeAccountId: issue.fields?.assignee?.accountId || null,
    assigneeName: issue.fields?.assignee?.displayName || null,
    labels: issue.fields?.labels || [],
    created: issue.fields?.created || '',
    reporter: issue.fields?.reporter?.displayName || '',
  }));
}

export async function updateIssue(issueKey, fields) {
  await jiraFetch(route`/rest/api/3/issue/${issueKey}`, {
    method: 'PUT',
    body: JSON.stringify({ fields }),
  });
}

function textToAdf(text) {
  return {
    type: 'doc',
    version: 1,
    content: String(text)
      .split(/\n/)
      .map((line) => ({
        type: 'paragraph',
        content: line ? [{ type: 'text', text: line }] : [],
      })),
  };
}

export async function addComment(issueKey, text) {
  await jiraFetch(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    body: JSON.stringify({ body: textToAdf(text) }),
  });
}

// ---------------------------------------------------------------------------
// Team context for one issue: who can take it, who has done similar work,
// and who is currently loaded. Two JQL calls, both bounded.
// Returns { candidates, similarIssues }.
//   candidates: [{ accountId, displayName, similarCount, openCount }]
//   similarIssues: [{ key, summary, status }] (newest first, max 5)
// ---------------------------------------------------------------------------
export async function getAssigneeCandidates(issue, labels = []) {
  const fields = issue.fields || {};
  const projectKey = fields.project?.key;
  if (!projectKey) return { candidates: [], similarIssues: [] };

  const assignable = await jiraFetch(
    route`/rest/api/3/user/assignable/search?projectKey=${projectKey}&issueKey=${issue.key}&maxResults=50`,
  );
  // Exclude the app's own account: the app user is assignable to issues,
  // and with 0 open issues it would outrank every human and get suggested
  // as the owner. The app is not a person.
  let appAccountId = null;
  try {
    const self = await jiraFetch(route`/rest/api/3/myself`);
    appAccountId = self?.accountId || null;
  } catch (error) {
    console.log(`Triage Copilot: could not read own account (${error.message}); continuing without the exclusion.`);
  }
  const people = (assignable || [])
    .filter((u) => u.active !== false && u.accountId !== appAccountId)
    .slice(0, 12)
    .map((u) => ({ accountId: u.accountId, displayName: u.displayName, similarCount: 0, openCount: 0 }));
  if (people.length === 0) return { candidates: [], similarIssues: [] };

  // 1) Current load: one JQL for all candidates, counted client-side.
  try {
    const ids = people.map((p) => p.accountId).join(',');
    const open = await searchIssues(
      `project = ${projectKey} AND assignee in (${ids}) AND resolution = Unresolved`,
      ['assignee'],
      100,
    );
    for (const row of open) {
      const person = people.find((p) => p.accountId === row.assigneeAccountId);
      if (person) person.openCount += 1;
    }
  } catch (error) {
    console.log(`Triage Copilot: open-load lookup failed (${error.message}); continuing without load data.`);
  }

  // 2) Similar past work: same labels (or components) already resolved.
  let similarIssues = [];
  const labelList = (labels || []).filter((l) => /^[a-z0-9][a-z0-9-]*$/.test(l));
  const components = (fields.components || []).map((c) => c.name).filter(Boolean);
  try {
    let jql = null;
    if (labelList.length > 0) {
      jql = `project = ${projectKey} AND labels in (${labelList.join(',')}) AND resolution != Unresolved ORDER BY updated DESC`;
    } else if (components.length > 0) {
      const quoted = components.map((c) => `"${c.replace(/"/g, '')}"`).join(',');
      jql = `project = ${projectKey} AND component in (${quoted}) AND resolution != Unresolved ORDER BY updated DESC`;
    }
    if (jql) {
      similarIssues = await searchIssues(jql, ['summary', 'status', 'assignee', 'labels'], 20);
      for (const row of similarIssues) {
        const person = people.find((p) => p.accountId === row.assigneeAccountId);
        if (person) person.similarCount += 1;
      }
    }
  } catch (error) {
    console.log(`Triage Copilot: similar-work lookup failed (${error.message}); continuing without it.`);
  }

  return { candidates: people, similarIssues: similarIssues.slice(0, 5) };
}
