// baseUrl/model/timeout/apiKey resolved by aiConnector (shared/src/connectors/aiConnector.ts); only maxTokens capped locally here.
const NAI_MAX_TOKENS = parseInt(process.env.NAI_MAX_TOKENS || process.env.AI_MAX_TOKENS || '4096', 10);

const MAX_STATUS_TEXT_CHARS = 1500;

// ── Low-level NAI call ──────────────────────────────────────────────────────
async function chatCompletion(messages, options = {}) {
  const shared = await import('@portfolio-delivery-ops/shared');
  try {
    return await shared.chatCompletion(messages, {
      maxTokens: options.maxTokens || NAI_MAX_TOKENS,
      temperature: options.temperature ?? 0.3,
    });
  } catch (err) {
    if (err.message && /NAI_API_KEY/.test(err.message)) {
      throw new Error('NAI API key not configured. Set NAI_API_KEY in server/.env');
    }
    throw err;
  }
}

module.exports = { NAI_MAX_TOKENS, MAX_STATUS_TEXT_CHARS, chatCompletion };
