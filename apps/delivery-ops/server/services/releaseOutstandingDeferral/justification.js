const { extractTextFieldValue } = require('./constants');

/**
 * JIRA Deferral Justification default / preset (field schema default).
 * Empty = deleted OR never answered beyond this scaffold.
 */
const JUSTIFICATION_PRESET_LINES = [
  'why is the bug being deferred',
  'impact to customers',
  'workaround available',
  'frequency of the issue intermittent or consistent',
];

/** Plain text from textarea / ADF deferral justification (keeps line breaks). */
function plainDeferralJustification(raw) {
  const extracted = extractTextFieldValue(raw);
  if (!extracted) return '';
  return String(extracted)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function normalizeJustificationCompare(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[*_#>`]+/g, ' ')
    .replace(/[?:;,./\\|()[\]{}'"]+/g, ' ')
    .replace(/[-–—]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * True when deleted/empty OR only the JIRA default preset (no real answers added).
 */
function isMissingJustification(text) {
  const raw = String(text || '').trim();
  if (!raw) return true;
  let remainder = normalizeJustificationCompare(raw);
  for (const line of JUSTIFICATION_PRESET_LINES) {
    remainder = remainder.split(line).join(' ');
  }
  remainder = remainder.replace(/\s+/g, ' ').trim();
  return remainder.length < 3;
}

module.exports = {
  JUSTIFICATION_PRESET_LINES,
  plainDeferralJustification,
  normalizeJustificationCompare,
  isMissingJustification,
};
