import React, { useState, useCallback, useMemo } from 'react';
import useQualityLoop, { getPeriodPills } from '../../hooks/useQualityLoop';
import LoopHero from './LoopHero';
import StageDrill from './StageDrill';
import TrendPanel from './TrendPanel';
import CohortStrip from './CohortStrip';
import Scorecard from './Scorecard';
import SalesforceSection from './SalesforceSection';
import PublishPreview from './PublishPreview';
import SvpPulseSection from './SvpPulse/SvpPulseSection';
import PastReleasesSection from './PastReleasesSection';
import './QualityLoop.css';
import './SvpPulse/SvpPulse.css';
import './PastReleasesSection.css';

function monthLabel(value) {
  if (!value) return '';
  const m = value.match(/^(\d{4})-(\d{2})$/);
  if (!m) return value;
  const names = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${names[Number(m[2])-1]} ${m[1]}`;
}

function periodDisplayLabel(period, value, windowLabel) {
  if (windowLabel) return windowLabel;
  if (period === 'overall') return 'Overall';
  if (period === 'month' && value) return monthLabel(value);
  if (period === 'quarter' && value) return value.replace('FY','FY ');
  if (period === 'year' && value) return value.replace('FY','FY ');
  return `${period} ${value || ''}`.trim();
}

export default function QualityLoopPage() {
  const {
    data, loading, error,
    period, value, release,
    setPeriod, setRelease, toggleRelease,
    preview, previewLoading, previewError, publishResult, publishLoading, publishError, fetchPreview, publish, resetPreview,
    saveManual, saveHighlight,
    refresh,
  } = useQualityLoop({ autoFetch: true });

  const [selectedStage, setSelectedStage] = useState(null);
  const [showPublish, setShowPublish] = useState(false);
  const [pickerType, setPickerType] = useState('month');
  const [pickerValue, setPickerValue] = useState('');

  const pills = useMemo(() => getPeriodPills(), []);

  const windowLabel = data?.window?.label || periodDisplayLabel(period, value, null);
  const canPublish = (period === 'month' || period === 'quarter') && Boolean(value) && !release;

  const productName = useMemo(() => {
    if (data?.config?.productDisplayName) return data.config.productDisplayName;
    if (data?.window?.productDisplayName) return data.window.productDisplayName;
    const first = data?.releases?.[0]?.release || '';
    if (first.includes('-')) return first.split('-')[0];
    return 'Product';
  }, [data]);

  const handlePill = useCallback((p) => {
    setSelectedStage(null);
    resetPreview();
    setShowPublish(false);
    if (p.period === 'overall') setPeriod('overall', '');
    else setPeriod(p.period, p.value);
  }, [setPeriod, resetPreview]);

  const handlePickerGo = useCallback(() => {
    if (!pickerValue.trim()) return;
    const v = pickerValue.trim();
    // validate loosely
    if (pickerType === 'month' && !/^\d{4}-\d{2}$/.test(v)) return;
    if (pickerType === 'quarter' && !/^FY\d{2,4}-Q[1-4]$/i.test(v)) return;
    if (pickerType === 'year' && !/^FY\d{2,4}$/i.test(v)) return;
    setSelectedStage(null);
    resetPreview();
    setShowPublish(false);
    setPeriod(pickerType, v);
  }, [pickerType, pickerValue, setPeriod, resetPreview]);

  const handleReleasePick = useCallback((e) => {
    const val = e.target.value;
    setSelectedStage(null);
    if (!val) setRelease('');
    else setRelease(val);
  }, [setRelease]);

  const handleGaMarker = useCallback((releaseName) => {
    toggleRelease(releaseName);
    setSelectedStage(null);
  }, [toggleRelease]);

  const handleCohortCard = useCallback((releaseName) => {
    toggleRelease(releaseName);
    setSelectedStage(null);
  }, [toggleRelease]);

  const handleStageSelect = useCallback((id) => {
    setSelectedStage(prev => prev === id ? null : id);
  }, []);

  const selectedStageObj = useMemo(() => {
    if (!selectedStage || !data?.stages) return null;
    // stages contain the stage; for back_in_product release scope, fixedIn is on stage
    return data.stages.find(s => s.id === selectedStage) || null;
  }, [selectedStage, data]);

  // Scorecard click maps to drill: find stage by scorecard id? For now, show synthetic drill for scorecard row
  const [scorecardDrill, setScorecardDrill] = useState(null);
  const handleScorecardClick = useCallback((rowId) => {
    const row = data?.scorecard?.find(r => r.id === rowId);
    if (!row || !row.jql) return;
    // reuse StageDrill with row as pseudo-stage
    setScorecardDrill({ label: row.label, value: row.value, jql: row.jql, jiraUrl: row.jiraUrl, id: row.id, breakdown: { note: row.breakdown }, status: row.status });
    setSelectedStage(null);
  }, [data]);

  const handlePublishClick = useCallback(async () => {
    setShowPublish(true);
    // auto fetch preview if not yet
    if (!preview && !previewLoading) {
      await fetchPreview();
    }
  }, [preview, previewLoading, fetchPreview]);

  const handleConfirmPublish = useCallback(async () => {
    try { await publish(); } catch {}
  }, [publish]);

  const handleCancelPublish = useCallback(() => {
    setShowPublish(false);
    resetPreview();
  }, [resetPreview]);

  const handleSaveHighlight = useCallback(async (text) => {
    // derive month key for highlight: use value if month, else window end slice
    const monthKey = period === 'month' && value ? value : (data?.window?.end ? data.window.end.slice(0,7) : null);
    if (!monthKey) return;
    await saveHighlight(monthKey, text);
  }, [period, value, data, saveHighlight]);

  const handleSaveManual = useCallback(async (monthKey, num) => {
    await saveManual(monthKey, num);
  }, [saveManual]);

  if (loading && !data) return (
    <div className="ql-page">
      <div className="ql-loading">Loading Quality Loop — {period}{value ? ` ${value}` : ''}… <button type="button" className="ql-btn-ghost" onClick={refresh}>Retry</button></div>
      <hr className="ql-divider" aria-hidden="true" />
      <PastReleasesSection />
    </div>
  );
  if (error) return (
    <div className="ql-page">
      <div className="ql-error">Failed to load Quality Loop: {error} <button type="button" className="ql-btn-ghost" onClick={refresh}>Retry</button></div>
      <div className="ql-route-note">Route: /api/quality-loop?period={period}{value ? `&value=${value}` : ''}{release ? `&release=${release}` : ''}</div>
      <hr className="ql-divider" aria-hidden="true" />
      <PastReleasesSection />
    </div>
  );
  if (!data) return (
    <div className="ql-page">
      <div className="ql-loading">No data</div>
      <hr className="ql-divider" aria-hidden="true" />
      <PastReleasesSection />
    </div>
  );

  const trend = data.trend;
  const burndown = data.burndown;
  const releases = data.releases || [];
  const scorecard = data.scorecard || [];
  const gaMarkers = data.gaMarkers || [];
  const salesforceUrl = data.salesforce?.dashboardUrl || data.config?.salesforceDashboardUrl;
  const manual = data.salesforce?.manual || null;
  const highlights = data.highlights || '';

  const isReleaseScope = Boolean(release);

  return (
    <div className="ql-page">
      {/* Header row */}
      <div className="ql-header">
        <div>
          <h1 className="ql-title">Release Quality</h1>
          <p className="ql-subtitle">{productName} · Quality Loop — from release to field and back into the product</p>
        </div>
        <div className="ql-header-actions">
          <div className="ql-pills" role="tablist" aria-label="Period">
            {pills.map((p) => {
              const active = period === p.period && (p.period === 'overall' ? true : value === p.value);
              return (
                <button key={`${p.period}-${p.value}`} type="button" role="tab" aria-selected={active} className={`ql-pill ${active ? 'active' : ''}`} onClick={() => handlePill(p)}>
                  {p.label}
                </button>
              );
            })}
          </div>
          <div className="ql-picker" aria-label="Picker for any month/quarter/year">
            <select className="ql-select" value={pickerType} onChange={(e) => setPickerType(e.target.value)} aria-label="Period type">
              <option value="month">Month</option>
              <option value="quarter">Quarter</option>
              <option value="year">Year</option>
            </select>
            <input
              className="ql-input ql-input--picker"
              placeholder={pickerType === 'month' ? '2026-08' : pickerType === 'quarter' ? 'FY27-Q2' : 'FY27'}
              value={pickerValue}
              onChange={(e) => setPickerValue(e.target.value)}
              aria-label="Period value"
            />
            <button type="button" className="ql-btn-secondary" onClick={handlePickerGo}>Go</button>
          </div>
          <select className="ql-select" value={release || ''} onChange={handleReleasePick} aria-label="Release picker">
            <option value="">All releases</option>
            {releases.map((r) => (
              <option key={r.release} value={r.release}>{r.release}</option>
            ))}
          </select>
          <div className="ql-publish-wrap">
            <button type="button" className="ql-btn-primary" disabled={!canPublish} onClick={handlePublishClick}>
              Publish to Confluence
            </button>
          </div>
        </div>
      </div>
      {!canPublish && (
        <div className="ql-publish-note">Publishing is available for a month or a quarter.</div>
      )}

      {/* Story line */}
      <div className="ql-story">{data.storyLine}</div>

      {showPublish && (
        <PublishPreview
          preview={preview}
          previewLoading={previewLoading}
          previewError={previewError}
          publishResult={publishResult}
          publishLoading={publishLoading}
          publishError={publishError}
          onConfirm={handleConfirmPublish}
          onCancel={handleCancelPublish}
          onFetchPreview={fetchPreview}
        />
      )}

      {/* Loop hero */}
      <LoopHero stages={data.stages} selectedStage={selectedStage} onSelect={handleStageSelect} windowEnd={data.window?.end} />

      {/* Stage drill inline below loop — only one open */}
      {(selectedStageObj || scorecardDrill) && (
        <StageDrill
          stage={scorecardDrill || selectedStageObj}
          windowLabel={windowLabel}
          jiraBaseUrl={data.config?.jiraBaseUrl}
          onClose={() => { setSelectedStage(null); setScorecardDrill(null); }}
        />
      )}

      {/* Trend + cohorts side-by-side 3fr/2fr */}
      <div className="ql-mid">
        <TrendPanel
          trend={trend}
          burndown={burndown}
          windowLabel={data.window?.label || windowLabel}
          gaMarkers={gaMarkers}
          onReleaseClick={handleGaMarker}
          selectedRelease={release}
        />
        <CohortStrip releases={releases} selectedRelease={release} onReleaseClick={handleCohortCard} />
      </div>
      {isReleaseScope && data.fixedIn && data.fixedIn.length > 0 && (
        <div className="ql-fixedin-note" style={{ marginBottom: 12, fontSize: 'var(--fs-small)', color: 'var(--muted)' }}>
          Fixed in split:{' '}
          {data.fixedIn.map((f, idx) => (
            <span key={f.fixRelease}>
              {idx > 0 ? ', ' : ''}
              {f.fixRelease} ({f.count})
              {f.jiraUrl && (
                <>
                  {' '}
                  <a className="ql-jira-link" href={f.jiraUrl} target="_blank" rel="noreferrer">Open in JIRA ↗</a>
                </>
              )}
            </span>
          ))}
        </div>
      )}

      {/* Scorecard 9 rows */}
      <Scorecard
        scorecard={scorecard}
        windowLabel={data.window?.label || windowLabel}
        periodLabel={windowLabel}
        highlights={highlights}
        onSaveHighlight={handleSaveHighlight}
        onStageClick={handleScorecardClick}
      />

      {/* density exception: Salesforce collapsed by default, hidden in release scope per embed-fallback §4 */}
      <SalesforceSection
        dashboardUrl={salesforceUrl}
        manual={manual}
        period={period}
        value={value}
        release={release}
        onSaveManual={handleSaveManual}
      />

      <hr className="ql-divider" aria-hidden="true" />
      {/* TODO(weave-svp-pulse-stat-expand#post-approval): delete old view on same page — keep beneath until SVP approved */}
      <SvpPulseSection data={data} windowLabel={windowLabel} period={period} value={value} release={release} onSaveManual={handleSaveManual} />

      <hr className="ql-divider" aria-hidden="true" />
      <PastReleasesSection />

      <div className="ql-window-foot">
        window: {data.window.start || '—'} → {data.window.end} · period: {period} {value} {release ? `· release=${release}` : ''}
      </div>
    </div>
  );
}
