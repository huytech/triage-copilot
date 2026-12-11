// Unit tests for the deterministic triage engine (src/triage.js).
// Pure functions — no Forge, no Jira site, no network. Run with `npm test`.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adfToText,
  scorePriority,
  suggestLabels,
  rankAssignees,
  triageIssue,
} from '../src/triage.js';

const outageBug = {
  key: 'PROJ-101',
  fields: {
    summary: 'Production outage: login crashes with 500 error',
    description: {
      type: 'doc',
      version: 1,
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Users cannot log in since this morning. The login page returns a 500 error and the service is down.' }] },
      ],
    },
    issuetype: { name: 'Bug' },
    priority: { name: 'Medium' },
    labels: [],
    reporter: { displayName: 'Mai' },
    assignee: null,
    components: [],
  },
};

const featureRequest = {
  key: 'PROJ-102',
  fields: {
    summary: 'Feature request: dark mode for the dashboard',
    description: {
      type: 'doc',
      version: 1,
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'It would be nice to have a dark mode. How do other teams handle this?' }] },
      ],
    },
    issuetype: { name: 'Story' },
    priority: { name: 'Medium' },
    labels: [],
    reporter: { displayName: 'An' },
    assignee: null,
    components: [],
  },
};

test('adfToText extracts plain text from an ADF document', () => {
  const text = adfToText(outageBug.fields.description);
  assert.match(text, /cannot log in/);
  assert.match(text, /500 error/);
});

test('outage bug scores Highest with reasons', () => {
  const { priority, score, reasons } = scorePriority(
    'Production outage: login crashes with 500 error\nUsers cannot log in, service is down.',
    'Bug',
  );
  assert.equal(priority, 'Highest');
  assert.ok(score >= 50);
  assert.ok(reasons.length >= 2);
});

test('feature request scores Low, not an incident', () => {
  const { priority } = scorePriority(
    'Feature request: dark mode for the dashboard\nIt would be nice to have a dark mode.',
    'Story',
  );
  assert.equal(priority, 'Low');
});

test('plain task with no signals scores Medium', () => {
  const { priority } = scorePriority('Update the onboarding checklist', 'Task');
  assert.equal(priority, 'Medium');
});

test('suggestLabels finds auth + bug and skips labels the issue already has', () => {
  const { labels } = suggestLabels(
    'Production outage: login crashes with 500 error',
    ['bug'],
  );
  assert.ok(labels.includes('auth'));
  assert.ok(!labels.includes('bug'), 'must not re-suggest an existing label');
});

test('rankAssignees prefers similar work, then lighter load', () => {
  const ranked = rankAssignees([
    { accountId: 'a1', displayName: 'Lan', similarCount: 0, openCount: 1 },
    { accountId: 'a2', displayName: 'Minh', similarCount: 3, openCount: 8 },
    { accountId: 'a3', displayName: 'Thu', similarCount: 3, openCount: 2 },
  ]);
  assert.equal(ranked[0].accountId, 'a3', 'same similar work, lighter load wins');
  assert.equal(ranked[1].accountId, 'a2');
  assert.equal(ranked[2].accountId, 'a1');
});

test('rankAssignees returns empty when nobody is assignable', () => {
  assert.deepEqual(rankAssignees([]), []);
});

test('triageIssue end-to-end returns a complete, explainable suggestion', () => {
  const suggestion = triageIssue(outageBug, {
    candidates: [
      { accountId: 'a1', displayName: 'Lan', similarCount: 2, openCount: 5 },
      { accountId: 'a2', displayName: 'Minh', similarCount: 0, openCount: 1 },
    ],
    similarIssues: [{ key: 'PROJ-88', summary: 'Login returns 500 after deploy', status: 'Done' }],
  });
  assert.equal(suggestion.issueKey, 'PROJ-101');
  assert.equal(suggestion.priority, 'Highest');
  assert.ok(suggestion.labels.includes('auth'));
  assert.ok(suggestion.labels.includes('bug'));
  assert.equal(suggestion.assignee.displayName, 'Lan');
  assert.ok(suggestion.draftResponse.includes('Mai'), 'draft addresses the reporter');
  assert.match(suggestion.draftResponse, /steps to reproduce/i, 'bug without repro steps asks for them');
  assert.equal(suggestion.similarIssues[0].key, 'PROJ-88');
  assert.equal(suggestion.confidence, 'high');
});

test('draft does not ask for repro steps when they are already present', () => {
  const withRepro = JSON.parse(JSON.stringify(outageBug));
  withRepro.fields.description.content[0].content[0].text =
    'Steps to reproduce: 1. Open the login page. 2. Enter credentials. Expected: dashboard. Actual result: 500 error.';
  const suggestion = triageIssue(withRepro, { candidates: [], similarIssues: [] });
  assert.doesNotMatch(suggestion.draftResponse, /steps to reproduce/i);
  assert.equal(suggestion.assignee, null, 'no candidates means no invented assignee');
});

test('feature request triage stays low-key', () => {
  const suggestion = triageIssue(featureRequest, { candidates: [], similarIssues: [] });
  assert.equal(suggestion.priority, 'Low');
  assert.equal(suggestion.assignee, null);
});

test('textToAdf renders inline markdown as ADF marks, not literal markers', async () => {
  const { textToAdf } = await import('../src/adf.js');
  const doc = textToAdf("I've triaged this bug as **Medium** and tagged it `performance`.\n\nHi *there*.");
  assert.equal(doc.type, 'doc');
  assert.equal(doc.content.length, 3, 'blank line becomes an empty paragraph');
  const [first, , third] = doc.content;
  const bold = first.content.find((n) => n.text === 'Medium');
  assert.deepEqual(bold.marks, [{ type: 'strong' }], 'bold renders as strong mark');
  const code = first.content.find((n) => n.text === 'performance');
  assert.deepEqual(code.marks, [{ type: 'code' }], 'code renders as code mark');
  assert.ok(!first.content.some((n) => n.text.includes('**')), 'no literal ** markers left');
  assert.ok(!first.content.some((n) => n.text.includes('`')), 'no literal backticks left');
  const italic = third.content.find((n) => n.text === 'there');
  assert.deepEqual(italic.marks, [{ type: 'em' }], 'italic renders as em mark');
});

test('textToAdf keeps plain text untouched', async () => {
  const { textToAdf } = await import('../src/adf.js');
  const doc = textToAdf('Hello world');
  assert.deepEqual(doc.content, [
    { type: 'paragraph', content: [{ type: 'text', text: 'Hello world' }] },
  ]);
});

test('stripInlineMarkdown removes markers for plain-text surfaces', async () => {
  const { stripInlineMarkdown } = await import('../src/adf.js');
  assert.equal(
    stripInlineMarkdown("triaged as **Medium**, tagged `performance`, hi *there*"),
    'triaged as Medium, tagged performance, hi there',
  );
});
