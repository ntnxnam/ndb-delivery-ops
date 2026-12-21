const { chatCompletion } = require('./chat');

// ── Page briefing (What ails the team): facet → stitch → optional compress ───

const PAGE_BRIEFING_FACET_SYSTEM_PROMPT = `You are a senior TPM writing ONE facet of an executive "what ails the team" brief for a VP / team-exec reader. They skim in seconds.

⚠️ TICKET KEY INTEGRITY — ABSOLUTE RULE:
- Copy ticket keys character-for-character from VALID TICKET KEYS in the user message.
- NEVER generate, invent, approximate, or reconstruct ticket keys.
- If unsure of a key, omit that entry entirely.

OUTPUT (exact):
## Facet: <FACET_TITLE>
RAG: RED|YELLOW|GREEN
• ≤4 bullets. Plain English. Name owners when present. Cite keys only from VALID TICKET KEYS.
• No JQL. No JSON. No scoring commentary.
`;

const PAGE_BRIEFING_STITCH_SYSTEM_PROMPT = `You are a senior TPM stitching facet briefs into ONE executive "what ails the team" story for a VP / team-exec.

⚠️ TICKET KEY INTEGRITY — ABSOLUTE RULE:
- Copy ticket keys character-for-character from VALID TICKET KEYS.
- NEVER invent keys. If unsure, omit.

OUTPUT (exact order):
## What ails the team: <RED|YELLOW|GREEN>
<1–2 sentence TLDR — verdict first, dominant ailment second>

## Where it hurts
• ≤4 bullets — the material risks only

## Chase this week
• ≤3 bullets — named owner + concrete ask when known

Rules: no JQL, no dump of every facet, no triple RAG chrome language, no fabricated keys.
`;

const PAGE_BRIEFING_COMPRESS_SYSTEM_PROMPT = `Compress the executive briefing for a VP skim (≤10 seconds). Keep the same three sections and RAG verdict. Drop secondary detail.

⚠️ TICKET KEY INTEGRITY — ABSOLUTE RULE:
- Copy ticket keys character-for-character from VALID TICKET KEYS in the user message.
- NEVER generate, invent, approximate, or reconstruct ticket keys.
- If unsure of a key, omit that entry entirely.
- Before writing any ticket key, confirm it appears verbatim in VALID TICKET KEYS.

OUTPUT (exact order):
## What ails the team: <RED|YELLOW|GREEN>
<1 sentence TLDR>

## Where it hurts
• ≤3 bullets

## Chase this week
• ≤2 bullets
`;

function formatValidKeysBlock(keys) {
  const list = [...new Set((keys || []).filter(Boolean))];
  if (!list.length) {
    return 'VALID TICKET KEYS (copy these exactly — do not alter, combine, or generate new ones):\n  (none — do not cite any ticket keys)';
  }
  return `VALID TICKET KEYS (copy these exactly — do not alter, combine, or generate new ones):\n${list
    .map((k, i) => `  ${i + 1}. ${k}`)
    .join('\n')}`;
}

function buildPageFacetPrompt(facet) {
  const keysBlock = formatValidKeysBlock(facet.validKeys);
  return `${keysBlock}

SURFACE: ${facet.surface || 'unknown'}
FACET_ID: ${facet.id}
FACET_TITLE: ${facet.title}
CONTEXT_LABEL: ${facet.contextLabel || ''}

FACET_DATA (ground truth — reason only from this + VALID TICKET KEYS):
${typeof facet.data === 'string' ? facet.data : JSON.stringify(facet.data, null, 2)}

Write the facet brief now. When citing ticket keys, use ONLY the keys listed in VALID TICKET KEYS above.`;
}

function buildPageStitchPrompt({ contextLabel, surface, facetBriefs, validKeys }) {
  const keysBlock = formatValidKeysBlock(validKeys);
  const facetsBlock = (facetBriefs || [])
    .map((f, i) => `--- FACET ${i + 1}: ${f.title || f.id} ---\n${f.text}`)
    .join('\n\n');
  return `${keysBlock}

SURFACE: ${surface}
CONTEXT: ${contextLabel || ''}

FACET BRIEFS TO STITCH:
${facetsBlock}

Write the stitched executive story now. When citing ticket keys, use ONLY the keys listed in VALID TICKET KEYS above.`;
}

async function generatePageFacetBrief(facet) {
  if (!facet?.title || !facet?.data) {
    throw new Error('facet.title and facet.data are required');
  }
  const messages = [
    { role: 'system', content: PAGE_BRIEFING_FACET_SYSTEM_PROMPT },
    { role: 'user', content: buildPageFacetPrompt(facet) },
  ];
  // Do not cap below NAI_MAX_TOKENS — reasoning models burn small caps to empty output.
  const text = await chatCompletion(messages, { temperature: 0.25 });
  const trimmed = text.trim();
  if (!trimmed) throw new Error(`NAI returned empty facet brief for ${facet.id}`);
  return trimmed;
}

async function generatePageStitchBrief({ contextLabel, surface, facetBriefs, validKeys }) {
  const messages = [
    { role: 'system', content: PAGE_BRIEFING_STITCH_SYSTEM_PROMPT },
    { role: 'user', content: buildPageStitchPrompt({ contextLabel, surface, facetBriefs, validKeys }) },
  ];
  // Do not cap below NAI_MAX_TOKENS — reasoning models burn small caps to empty output.
  const text = await chatCompletion(messages, { temperature: 0.25 });
  const trimmed = text.trim();
  if (!trimmed) throw new Error('NAI returned empty stitch brief');
  return trimmed;
}

async function generatePageCompressBrief(story, validKeys = []) {
  if (!story) throw new Error('story is required for compress');
  const keysBlock = formatValidKeysBlock(validKeys);
  const messages = [
    { role: 'system', content: PAGE_BRIEFING_COMPRESS_SYSTEM_PROMPT },
    {
      role: 'user',
      content: `${keysBlock}\n\nCompress this briefing. When citing ticket keys, use ONLY the keys listed in VALID TICKET KEYS above.\n\n${story}`,
    },
  ];
  // Do not cap below NAI_MAX_TOKENS — reasoning models burn small caps to empty output.
  const text = await chatCompletion(messages, { temperature: 0.2 });
  const trimmed = text.trim();
  if (!trimmed) throw new Error('NAI returned empty compressed brief');
  return trimmed;
}

module.exports = {
  PAGE_BRIEFING_FACET_SYSTEM_PROMPT,
  PAGE_BRIEFING_STITCH_SYSTEM_PROMPT,
  PAGE_BRIEFING_COMPRESS_SYSTEM_PROMPT,
  formatValidKeysBlock,
  buildPageFacetPrompt,
  buildPageStitchPrompt,
  generatePageFacetBrief,
  generatePageStitchBrief,
  generatePageCompressBrief,
};
