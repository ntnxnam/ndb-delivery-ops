import React from 'react';
import { renderNotSet } from '../../utils/releaseVersionUtils';

export function getStatusDisplayValue(item) {
  const raw = item?.status;
  if (raw == null) return '';
  return typeof raw === 'string' ? raw : (raw?.name || raw?.value || '');
}

/** Match item's JIRA status against config list (case-insensitive). Config lists exact JIRA status names. */
export function isJiraStatusWithTick(statusStr, statusesWithTick) {
  if (!statusStr || typeof statusStr !== 'string' || !Array.isArray(statusesWithTick) || statusesWithTick.length === 0) return false;
  const normalized = statusStr.trim().toLowerCase();
  return statusesWithTick.some(s => String(s).trim().toLowerCase() === normalized);
}

export function stripHtmlTags(html) {
  return String(html)
    .replace(/<\/(p|div|h[1-6]|li|tr|ul|ol|blockquote|pre)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/\n{2,}/g, '\n')
    .trim();
}

export function plainFieldText(value) {
  if (value == null || value === '') return '';
  if (typeof value === 'string') {
    const t = value.trim();
    if (t.startsWith('<') && /<\/?[a-z][\s\S]*>/i.test(t)) return stripHtmlTags(t);
    return t;
  }
  if (typeof value === 'object') {
    return String(value.value || value.url || value.name || '').trim();
  }
  return String(value).trim();
}

export function renderLinkOrText(value) {
  const text = plainFieldText(value);
  if (!text || text === 'N/A' || text === 'NA' || text === 'Not Set') return renderNotSet();
  if (/^https?:\/\//i.test(text)) {
    return (
      <a href={text} target="_blank" rel="noopener noreferrer" className="rv-link">
        Link
      </a>
    );
  }
  return text;
}

export function isDriveUrl(url) {
  return /drive\.google\.com|docs\.google\.com/i.test(url);
}

export function getCollateralLinkLabel(url) {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  return isDriveUrl(url) ? 'Drive' : 'Confluence';
}

export function renderCollateralAnchor(value) {
  const text = plainFieldText(value);
  if (!text || text === 'N/A' || text === 'NA' || text === 'Not Set') return renderNotSet();
  if (/^https?:\/\//i.test(text)) {
    const label = getCollateralLinkLabel(text);
    return (
      <a href={text} target="_blank" rel="noopener noreferrer" style={{ color: '#0065ff', textDecoration: 'none' }}>
        {label}
      </a>
    );
  }
  return text;
}

export function StatusWithTick({ statusValue, statusesWithTick }) {
  if (!statusValue) return null;
  const showTick = isJiraStatusWithTick(statusValue, statusesWithTick);
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
      {showTick && (
        <span style={{ color: '#28a745', fontWeight: 'bold', fontSize: '14px' }} title="JIRA status met">✓</span>
      )}
      <span>{statusValue}</span>
    </span>
  );
}
