import React, { useState } from 'react';

export default function DenseReleaseEmailButton({
  selectedVersion,
  intelligence,
  items,
  aiSummary,
  jiraToken,
  username,
  emailRecipients,
  setEmailRecipients,
  emailRecipientsError,
  setEmailRecipientsError,
  onSuccess,
  checkpointHistory,
  breakdownDataMap,
  gateDates,
  aiAssessments,
  briefingStatus,
}) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [previewHtml, setPreviewHtml] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [meta, setMeta] = useState(null);
  const [generatedAssessments, setGeneratedAssessments] = useState(null);
  const [assessmentStatus, setAssessmentStatus] = useState('');
  // single-flight guard: prevent duplicate concurrent POST /api/ai/project-assessments
  const [assessmentsFetching, setAssessmentsFetching] = useState(false);

  const canSend = selectedVersion && intelligence && items && items.length > 0 && jiraToken && username;
  const briefingReady = briefingStatus ? briefingStatus === 'done' : !!aiSummary; // guard: if briefingStatus provided, require 'done'; else fallback to aiSummary presence
  const blockReason = !canSend ? 'Load a release and generate AI briefing first.' : !briefingReady ? 'Generate AI briefing first — briefing must be done before preview.' : '';

  const plainBreakdownDataMap = () => {
    if (!breakdownDataMap) return null;
    return breakdownDataMap instanceof Map ? Object.fromEntries(breakdownDataMap) : breakdownDataMap;
  };

  const buildPayload = (previewOnly, assessmentsOverride = null) => {
    return {
      selectedVersion,
      aiSummary: aiSummary || '',
      intelligence,
      items,
      emailRecipients: emailRecipients || '',
      previewOnly,
      emailOnlyToSelf: true, // safety default — leadership DLs not added until you explicitly opt in
      checkpointHistory: checkpointHistory || null,
      breakdownDataMap: plainBreakdownDataMap(),
      gateDates: gateDates || intelligence?.dateMetrics || null,
      aiAssessments: assessmentsOverride || generatedAssessments?.map || aiAssessments || null,
    };
  };

  const ensureAiAssessments = async () => {
    const existing = generatedAssessments?.version === selectedVersion
      ? generatedAssessments.map
      : aiAssessments;
    if (existing && typeof existing === 'object' && Object.keys(existing).length > 0) {
      return existing;
    }
    // Guard: do not call project-assessments concurrently; single-flight per version
    if (assessmentsFetching) throw new Error('AI assessments already in progress — wait for current request.');

    setAssessmentsFetching(true);
    setAssessmentStatus('Generating per-project AI assessments…');
    try {
      // NOTE: Preview must ONLY call POST /api/ai/project-assessments (if needed, once per version)
      // and must NEVER trigger POST /api/ai/release-summary — briefing aiSummary is passed through from parent.
      const resp = await fetch('/api/ai/project-assessments', {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({
          version: selectedVersion,
          items,
          checkpointHistory: checkpointHistory || null,
          breakdownDataMap: plainBreakdownDataMap(),
          gateDates: gateDates || intelligence?.dateMetrics || null,
          intelligence,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || `AI assessments failed (${resp.status})`);
      const assessments = data.aiAssessments || {};
      if (Object.keys(assessments).length === 0) {
        throw new Error('No AI assessments returned — retry preview before sending.');
      }
      setGeneratedAssessments({ version: selectedVersion, map: assessments });
      return assessments;
    } finally {
      setAssessmentsFetching(false);
      setAssessmentStatus('');
    }
  };

  const headers = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${jiraToken}`,
    'x-username': username,
  });

  const handlePreview = async () => {
    if (!canSend || !briefingReady) { setError(blockReason || 'Generate AI briefing first — briefing must be done before preview.'); return; }
    if (assessmentsFetching) { setError('AI assessments already in progress — wait.'); return; }
    setError(''); setSending(true);
    try {
      const assessments = await ensureAiAssessments();
      const resp = await fetch('/api/email/send-dense-release-versions', {
        method: 'POST', headers: headers(), body: JSON.stringify(buildPayload(true, assessments)),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || `Preview failed (${resp.status})`);
      setPreviewHtml(data.htmlBody || '');
      setMeta({ to: data.to, cc: data.cc, subject: data.subject });
      setShowPreview(true);
    } catch (e) { setError(e.message); } finally { setSending(false); }
  };

  const handleSend = async () => {
    if (!canSend || !briefingReady) { setError(blockReason || 'Generate AI briefing first — briefing must be done before preview.'); return; }
    if (assessmentsFetching) { setError('AI assessments already in progress — wait.'); return; }
    setError(''); setSending(true);
    try {
      const assessments = await ensureAiAssessments();
      const resp = await fetch('/api/email/send-dense-release-versions', {
        method: 'POST', headers: headers(), body: JSON.stringify(buildPayload(false, assessments)),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || `Send failed (${resp.status})`);
      setShowPreview(false); setPreviewHtml('');
      setSuccess(`Dense email sent for ${selectedVersion} — ${data.messageId || 'ok'}`);
      if (onSuccess) onSuccess(`Dense email sent for ${selectedVersion}`);
      setTimeout(()=>setSuccess(''), 5000);
    } catch (e) { setError(e.message); } finally { setSending(false); }
  };

  const copyToClipboard = async () => {
    try { await navigator.clipboard.writeText(previewHtml); setError(''); } catch { setError('Copy failed — select preview HTML manually.'); }
  };

  return (
    <div style={{ marginTop: '0.75rem', padding: '0.75rem', background: '#fff', border: '1px solid #dee2e6', borderRadius: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#1a1a1a' }}>Dense email <span style={{ fontWeight: 400, color: '#666' }}>(new — 2026-03-19 .eml format, no PNG)</span></span>
        <span style={{ fontSize: '0.75rem', color: '#666' }}>Review before sending · PNG added manually in Outlook</span>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div style={{ flex: '1 1 260px', minWidth: 0 }}>
          <label htmlFor="dense-email-recipients" style={{ display: 'block', marginBottom: 4, fontSize: '0.8rem', fontWeight: 500 }}>Additional recipients (optional)</label>
          <input
            id="dense-email-recipients"
            type="text"
            value={emailRecipients}
            onChange={e => { setEmailRecipients(e.target.value); setEmailRecipientsError(''); setError(''); }}
            placeholder="user@nutanix.com, username (comma-separated)"
            className="text-input"
            style={{ width: '100%', padding: '0.5rem', fontSize: '0.85rem', borderColor: emailRecipientsError ? '#c53030' : '#ddd' }}
          />
          {emailRecipientsError && <div style={{ color: '#c53030', fontSize: '0.75rem', marginTop: 4 }}>{emailRecipientsError}</div>}
          <small style={{ fontSize: '0.7rem', color: '#666' }}>Safety: Preview/Send goes <strong>only to you</strong> until approved. Leadership DLs disabled. Separate from legacy email — old way kept until you approve delete.</small>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={handlePreview} disabled={sending || !canSend || !briefingReady || assessmentsFetching} style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem', cursor: sending || !canSend || !briefingReady ? 'not-allowed' : 'pointer', background: '#fff', border: '1px solid #1a1a1a', borderRadius: 4, opacity: sending || !canSend || !briefingReady ? 0.6 : 1 }} title={!briefingReady ? 'Generate AI briefing first' : ''}>
            {sending ? 'Loading…' : 'Preview dense email'}
          </button>
          <button type="button" onClick={handleSend} disabled={sending || !canSend || !briefingReady || assessmentsFetching} style={{ padding: '0.5rem 0.9rem', fontSize: '0.85rem', cursor: sending || !canSend || !briefingReady ? 'not-allowed' : 'pointer', background: '#1a1a1a', color: '#fff', border: '1px solid #1a1a1a', borderRadius: 4, opacity: sending || !canSend || !briefingReady ? 0.6 : 1 }} title={!briefingReady ? 'Generate AI briefing first' : ''}>
            {sending ? 'Sending…' : 'Send only to me'}
          </button>
        </div>
      </div>
      {assessmentStatus && <div style={{ marginTop: 8, padding: '6px 8px', background: '#e7f3ff', borderLeft: '3px solid #0052cc', color: '#0c5460', fontSize: '0.8rem' }}>{assessmentStatus}</div>}
      {error && <div style={{ marginTop: 8, padding: '6px 8px', background: '#fff5f5', borderLeft: '3px solid #c92a2a', color: '#721c24', fontSize: '0.8rem' }}>{error}</div>}
      {success && <div style={{ marginTop: 8, padding: '6px 8px', background: '#e6f4ea', borderLeft: '3px solid #137333', color: '#137333', fontSize: '0.8rem' }}>{success}</div>}
      {!canSend && <div style={{ marginTop: 6, fontSize: '0.75rem', color: '#856404' }}>Load a release and click <strong>✦ AI Briefing</strong> to enable dense email.</div>}
      {canSend && !briefingReady && <div style={{ marginTop: 6, fontSize: '0.75rem', color: '#856404' }}>AI briefing not ready — click <strong>✦ AI Briefing</strong> (status must be done) before preview. Preview will not regenerate briefing.</div>}

      {showPreview && (
        <div style={{ marginTop: 12, border: '1px solid #dee2e6', borderRadius: 4, overflow: 'hidden' }}>
          <div style={{ padding: '8px 10px', background: '#f8f9fa', borderBottom: '1px solid #dee2e6', display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', fontSize: '0.8rem' }}>
            <span><strong>To:</strong> {meta?.to || '—'} &nbsp; <strong>CC:</strong> {meta?.cc || '—'}</span>
            <span><strong>Subject:</strong> {meta?.subject || '—'}</span>
          </div>
          <div style={{ padding: 8, display: 'flex', gap: 8, borderBottom: '1px solid #eee' }}>
            <button type="button" onClick={copyToClipboard} style={{ padding: '4px 8px', fontSize: '0.8rem', cursor: 'pointer' }}>Copy HTML</button>
            <button type="button" onClick={() => setShowPreview(false)} style={{ padding: '4px 8px', fontSize: '0.8rem', cursor: 'pointer' }}>Close preview</button>
            <span style={{ fontSize: '0.75rem', color: '#666', alignSelf: 'center' }}>Manually attach Gantt PNG in Outlook before sending.</span>
          </div>
          <div style={{ maxHeight: 480, overflow: 'auto', padding: 12, background: '#fff' }} dangerouslySetInnerHTML={{ __html: previewHtml }} />
        </div>
      )}
    </div>
  );
}
