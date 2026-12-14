/**
 * Browser-side helpers for the two-turn clarification loop.
 * The server remains the source of truth for question IDs and contract shape.
 */

function priorAnswers(clarification) {
  const answers = clarification?.answers;
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return {};
  return Object.fromEntries(
    Object.entries(answers)
      .map(([id, value]) => [id, String(value || '').trim()])
      .filter(([, value]) => value)
  );
}

export function buildClarificationAnswers(clarification, text, override) {
  const accumulated = priorAnswers(clarification);
  if (override && Object.keys(override).length) {
    return { ...accumulated, ...override };
  }
  const question = clarification?.questions?.[0];
  if (!question?.id) return null;
  return { ...accumulated, [question.id]: String(text || '').trim() };
}

export function clarificationFromResponse(data) {
  const clarification = data?.clarification;
  if (!clarification || !Array.isArray(clarification.questions) || clarification.questions.length === 0) {
    return null;
  }
  return clarification;
}

export function clarificationDraftForRequest(clarification) {
  return clarification?.draft || null;
}
