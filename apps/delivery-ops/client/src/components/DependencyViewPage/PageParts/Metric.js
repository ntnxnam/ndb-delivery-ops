import React from 'react';

export function Metric({ section, label }) {
  if (!section) return null;
  const count = section.count ?? section.issues?.length ?? 0;
  const href = section.jiraUrl;
  if (!href) {
    return (
      <span className="dv-meta">
        {label}: {count}
      </span>
    );
  }
  return (
    <a
      className="dv-meta"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={section.jql || ''}
      aria-label={`${label}: ${count} — open in JIRA`}
    >
      {label}: {count}
    </a>
  );
}
