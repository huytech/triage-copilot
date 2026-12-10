// Triage Copilot — OPTIONAL Forge LLM refinement.
//
// Design decision: the app works fully WITHOUT Forge LLMs. The Rovo agent
// supplies the LLM reasoning (billed to the customer org's Rovo credits,
// not to the developer), and the deterministic engine in src/triage.js
// supplies grounded, explainable suggestions.
//
// This module is an optional polish step for the issue panel only:
//   - OFF by default. It runs only when the USE_FORGE_LLM environment
//     variable is set to "true" (forge variables set USE_FORGE_LLM true).
//   - Capped at 50 calls/day per installation (Forge KVS), so a runaway
//     bill is impossible.
//   - Cheapest capable model: claude-haiku-4-5 — $1 per 1M input tokens,
//     $5 per 1M output tokens (Forge LLMs pricing, no free allowance).
//     A triage refinement is ~2,000 input + ~400 output tokens, i.e.
//     roughly $0.004 per triage. 100 triages ≈ $0.40. Demo-scale cost is
//     effectively zero, but it is still a real charge on the developer's
//     monthly Forge bill — hence default OFF.
//   - Any failure (cap, timeout, bad JSON, model error) falls back to the
//     deterministic suggestion. The LLM never gets the final say.

import { chat } from '@forge/llm';
import { GlobalStorage, getStorageInstanceWithQuery } from '@forge/storage';
import { __requestAtlassianAsApp, __getRuntime } from '@forge/api';

// @forge/api v8 no longer exports `storage`, so rebuild the same KVS
// instance the platform itself constructs internally: a GlobalStorage
// adapter over the app's Atlassian request client, wrapped with the query
// API. Same get/set behaviour as the old `storage` singleton.
const storage = getStorageInstanceWithQuery(
  new GlobalStorage(__requestAtlassianAsApp, () => __getRuntime().metrics)
);
import { PRIORITIES, adfToText } from './triage.js';

const MODEL = 'claude-haiku-4-5';
const DAILY_CAP = 50;

export function llmEnabled() {
  return process.env.USE_FORGE_LLM === 'true';
}

async function underDailyCap() {
  const today = new Date().toISOString().slice(0, 10);
  const key = `llm-calls-${today}`;
  const current = (await storage.get(key)) || 0;
  if (current >= DAILY_CAP) return false;
  await storage.set(key, current + 1);
  return true;
}

function extractText(response) {
  const content = response?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((block) => (typeof block === 'string' ? block : block?.text || ''))
      .join('');
  }
  return '';
}

function stripFences(text) {
  return String(text || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
}

export async function refineSuggestionWithLlm(issue, suggestion) {
  if (!llmEnabled()) return null;
  try {
    if (!(await underDailyCap())) {
      console.log('Triage Copilot: Forge LLM daily cap reached, using the deterministic suggestion.');
      return null;
    }
    const issueText = `${issue.fields?.summary || ''}\n${adfToText(issue.fields?.description)}`.slice(0, 4000);
    const response = await chat({
      model: MODEL,
      temperature: 0.2,
      max_completion_tokens: 600,
      messages: [
        {
          role: 'system',
          content:
            `You refine Jira triage suggestions. Reply with JSON only, no markdown fences: ` +
            `{"priority": one of ${PRIORITIES.join(', ')}, "labels": ["kebab-case labels"], ` +
            `"draftResponse": "short first-response draft", "reasons": ["short reason"]}. ` +
            `Never invent people, data, or facts not present in the input. ` +
            `If unsure about anything, keep the draft suggestion unchanged.`,
        },
        {
          role: 'user',
          content: JSON.stringify({
            issue: issueText,
            issueType: suggestion.issueType,
            draftSuggestion: {
              priority: suggestion.priority,
              labels: suggestion.labels,
              draftResponse: suggestion.draftResponse,
            },
          }),
        },
      ],
    });
    const parsed = JSON.parse(stripFences(extractText(response)));
    if (!PRIORITIES.includes(parsed.priority)) return null;
    const labels = (parsed.labels || [])
      .filter((label) => /^[a-z0-9][a-z0-9-]*$/.test(label))
      .slice(0, 5);
    if (typeof parsed.draftResponse !== 'string' || !parsed.draftResponse.trim()) return null;
    return {
      priority: parsed.priority,
      labels,
      draftResponse: parsed.draftResponse,
      priorityReasons: [...(suggestion.priorityReasons || []), ...(parsed.reasons || []).slice(0, 2)],
      llmModel: MODEL,
    };
  } catch (error) {
    console.log(`Triage Copilot: Forge LLM refinement failed, using the deterministic suggestion. ${error.message}`);
    return null;
  }
}
