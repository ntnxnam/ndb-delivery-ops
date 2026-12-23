import React from 'react';

export default function PublishPreview({ preview, previewLoading, previewError, publishResult, publishLoading, publishError, onConfirm, onCancel, onFetchPreview }) {
  const isLoading = previewLoading;
  const hasPreview = Boolean(preview);

  // Not yet fetched — show fetch trigger? Parent handles disabled note
  if (!hasPreview && !isLoading && !previewError) {
    return (
      <div className="ql-callout">
        <div className="ql-callout-title">Publish preview</div>
        <div className="ql-callout-meta">Preview the Confluence page before publishing.</div>
        <div className="ql-callout-actions">
          <button type="button" className="ql-btn-primary" onClick={onFetchPreview}>Load preview</button>
          <button type="button" className="ql-btn-ghost" onClick={onCancel}>Cancel</button>
        </div>
      </div>
    );
  }

  if (publishResult && publishResult.url) {
    return (
      <div className="ql-callout">
        <div className="ql-callout-title">Published: {publishResult.title || preview?.title}</div>
        <div className="ql-callout-meta">{preview?.spaceKey || 'NE'} › {preview?.parentTitle || 'Support Metrics'}</div>
        <div className="ql-callout-actions">
          <a className="ql-btn-primary" href={publishResult.url} target="_blank" rel="noreferrer">Open page ↗</a>
          <button type="button" className="ql-btn-ghost" onClick={onCancel}>Close</button>
        </div>
      </div>
    );
  }

  if (isLoading) return <div className="ql-callout">Loading preview…</div>;
  if (previewError) return <div className="ql-error">{previewError}</div>;

  // Has preview data
  const title = preview?.title || '';
  const parentTitle = preview?.parentTitle || 'Support Metrics';
  const spaceKey = preview?.spaceKey || 'NE';
  const previewStory = preview?.preview?.storyLine || '';

  return (
    <div className="ql-callout">
      <div className="ql-callout-title">Preview: {title}</div>
      <div className="ql-callout-meta">{spaceKey} › {parentTitle}</div>
      {previewStory && <div style={{ fontSize: 'var(--fs-small)', color: 'var(--text)', marginTop: 6 }}>{previewStory}</div>}
      <div style={{ fontSize: 'var(--fs-muted)', color: 'var(--muted)', marginTop: 6 }}>
        The page will contain the loop summary, stage table, and the 9-row scorecard with status colours and the month-end footnote.
      </div>
      {publishError && <div className="ql-error" style={{ marginTop: 8 }}>{publishError}</div>}
      <div className="ql-callout-actions">
        <button type="button" className="ql-btn-primary" onClick={onConfirm} disabled={publishLoading}>
          {publishLoading ? 'Publishing…' : 'Confirm publish'}
        </button>
        <button type="button" className="ql-btn-ghost" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}
