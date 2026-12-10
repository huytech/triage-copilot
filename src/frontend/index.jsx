// Triage Copilot — Jira issue panel (UI Kit, @forge/react).
// Shows the triage suggestion for the open issue, lets the user edit the
// draft first response, and applies priority + labels + assignee + comment
// with one click. Every suggestion explains itself (reasons are shown).

import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Text,
  Button,
  Stack,
  Inline,
  Box,
  SectionMessage,
  Badge,
  Lozenge,
  TextArea,
  useProductContext,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const PRIORITY_APPEARANCE = {
  Highest: 'removed',
  High: 'moved',
  Medium: 'inprogress',
  Low: 'default',
  Lowest: 'new',
};

const App = () => {
  const context = useProductContext();
  const issueKey = context?.extension?.issue?.key;
  const [issue, setIssue] = useState(null);
  const [suggestion, setSuggestion] = useState(null);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState(null);
  const [applied, setApplied] = useState(null);

  const loadSuggestion = async () => {
    if (!issueKey) return;
    setLoading(true);
    setError(null);
    setApplied(null);
    try {
      const result = await invoke('getSuggestion', { issueKey });
      setSuggestion(result);
      setDraft(result.draftResponse || '');
    } catch (e) {
      setError(`Could not build a triage suggestion: ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!issueKey) return;
    invoke('getIssue', { issueKey })
      .then(setIssue)
      .catch(() => {});
    loadSuggestion();
  }, [issueKey]);

  const apply = async () => {
    if (!suggestion) return;
    setApplying(true);
    setError(null);
    try {
      const result = await invoke('applySuggestion', {
        issueKey,
        priority: suggestion.priority,
        labels: suggestion.labels,
        assigneeAccountId: suggestion.assignee?.accountId || null,
        commentText: draft,
        postComment: true,
      });
      setApplied(result);
    } catch (e) {
      setError(`Could not apply the suggestion: ${e.message}`);
    } finally {
      setApplying(false);
    }
  };

  if (!issueKey) {
    return <Text>Open this panel on a Jira issue to triage it.</Text>;
  }

  return (
    <Stack space="space.200">
      {issue && (
        <Text>
          {issue.key} — {issue.summary} ({issue.status})
        </Text>
      )}
      {error && (
        <SectionMessage appearance="error" title="Something went wrong">
          <Text>{error}</Text>
        </SectionMessage>
      )}
      {applied && (
        <SectionMessage appearance="confirmation" title="Triage applied">
          <Text>
            Updated: {applied.updatedFields.join(', ') || 'nothing'}
            {applied.commentAdded ? ' · first-response comment posted' : ''}
          </Text>
        </SectionMessage>
      )}
      {loading && <Text>Analysing the issue and team context…</Text>}
      {suggestion && !loading && (
        <>
          <Box>
            <Text>Priority</Text>
            <Lozenge appearance={PRIORITY_APPEARANCE[suggestion.priority] || 'default'}>
              {suggestion.priority} ({suggestion.priorityScore} pts)
            </Lozenge>
            {suggestion.priorityReasons.map((reason, i) => (
              <Text key={i}>· {reason}</Text>
            ))}
          </Box>
          <Box>
            <Text>Labels</Text>
            {suggestion.labels.length > 0 ? (
              <Inline space="space.100">
                {suggestion.labels.map((label) => (
                  <Badge key={label} appearance="added">
                    {label}
                  </Badge>
                ))}
              </Inline>
            ) : (
              <Text>No new labels suggested.</Text>
            )}
          </Box>
          <Box>
            <Text>Assignee</Text>
            {suggestion.assignee ? (
              <>
                <Text>{suggestion.assignee.displayName}</Text>
                {suggestion.assignee.reasons.map((reason, i) => (
                  <Text key={i}>· {reason}</Text>
                ))}
              </>
            ) : (
              <Text>No confident assignee — please pick one manually.</Text>
            )}
          </Box>
          {suggestion.similarIssues?.length > 0 && (
            <Box>
              <Text>Similar past issues</Text>
              {suggestion.similarIssues.map((s) => (
                <Text key={s.key}>
                  {s.key} — {s.summary} ({s.status})
                </Text>
              ))}
            </Box>
          )}
          <Box>
            <Text>Draft first response (editable)</Text>
            <TextArea
              value={draft}
              onChange={(e) => setDraft(typeof e === 'string' ? e : e?.target?.value ?? '')}
            />
          </Box>
          <Text>
            {suggestion.llmRefined
              ? 'Refined with Forge LLM (Haiku).'
              : 'Built from issue + team context. No LLM call was made.'}
          </Text>
          <Inline space="space.100">
            <Button appearance="primary" onClick={apply} isDisabled={applying}>
              {applying ? 'Applying…' : 'Apply triage'}
            </Button>
            <Button onClick={loadSuggestion} isDisabled={loading}>
              Re-run suggestion
            </Button>
          </Inline>
        </>
      )}
      {!suggestion && !loading && !error && (
        <Button appearance="primary" onClick={loadSuggestion}>
          Suggest triage
        </Button>
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
