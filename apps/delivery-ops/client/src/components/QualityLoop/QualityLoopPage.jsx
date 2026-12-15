import React, { useState, useCallback, useMemo, useEffect } from 'react';
import useQualityLoop, { getPeriodPills, getYearOptions, getQuarterOptionsForYear, getMonthsForQuarter, getMonthsForYear } from '../../hooks/useQualityLoop';
import LoopHero from './LoopHero';
import StageDrill from './StageDrill';
import TrendPanel from './TrendPanel';
import CohortStrip from './CohortStrip';
import Scorecard from './Scorecard';
import SalesforceSection from './SalesforceSection';
import PublishPreview from './PublishPreview';
import PastReleasesSection from './PastReleasesSection';
import './QualityLoop.css';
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
    period, value, release, yearMode, setYearMode,
    setPeriod, setRelease, toggleRelease,
    preview, previewLoading, previewError, publishResult, publishLoading, publishError, fetchPreview, publish, resetPreview,
    saveManual, saveHighlight,
    refresh,
  } = useQualityLoop({ autoFetch: true });

  const [selectedStage, setSelectedStage] = useState(null);
  const [showPublish, setShowPublish] = useState(false);

  // Cascading picker state — year -> quarter -> month, Go picks most specific, manual fallback
  const [cascadeYear, setCascadeYear] = useState('');
  const [cascadeQuarter, setCascadeQuarter] = useState('');
  const [cascadeMonth, setCascadeMonth] = useState('');
  const [manualValue, setManualValue] = useState('');

  const pills = useMemo(() => getPeriodPills(yearMode), [yearMode]);
  const yearOptions = useMemo(() => getYearOptions(yearMode), [yearMode]);
  const quarterOptions = useMemo(() => cascadeYear ? getQuarterOptionsForYear(cascadeYear) : [], [cascadeYear]);
  const monthOptions = useMemo(() => {
    if (cascadeQuarter) return getMonthsForQuarter(cascadeQuarter);
    if (cascadeYear) return getMonthsForYear(cascadeYear);
    return [];
  }, [cascadeQuarter, cascadeYear]);

  // Reset cascading selects when calendar system changes so FY->CY doesn't keep stale FY year
  useEffect(() => {
    setCascadeYear('');
    setCascadeQuarter('');
    setCascadeMonth('');
  }, [yearMode]);

  const windowLabel = data?.window?.label || periodDisplayLabel(period, value, null);
  const canPublish = (period === 'month' || period === 'quarter') && Boolean(value) && !release;

  const productName = useMemo(() => {
    if (data?.config?.productDisplayName) return data.config.productDisplayName;
    if (data?.window?.productDisplayName) return data.window.productDisplayName;
    const first = data?.releases?.[0]?.release || '';
    if (first.includes('-')) return first.split('-')[0];
    return 'Product';
  }, [data]);

  const releases = data?.releases || [];

  const handlePill = useCallback((p) => {
    setSelectedStage(null);
    resetPreview();
    setShowPublish(false);
    if (p.period === 'overall') setPeriod('overall', '');
    else setPeriod(p.period, p.value);
  }, [setPeriod, resetPreview]);

  const handleCascadeGo = useCallback(() => {
    const manual = manualValue.trim();
    if (manual) {
      if (/^\d{4}-\d{2}$/.test(manual)) {
        setSelectedStage(null); resetPreview(); setShowPublish(false);
        setPeriod('month', manual);
        return;
      }
      if (/^FY\d{2,4}-Q[1-4]$/i.test(manual) || /^(?:CY\s*)?\d{4}-Q[1-4]$/i.test(manual)) {
        setSelectedStage(null); resetPreview(); setShowPublish(false);
        setPeriod('quarter', manual);
        return;
      }
      if (/^FY\d{2,4}$/i.test(manual) || /^(?:CY\s*)?\d{4}$/i.test(manual) || /^CY\d{2}$/i.test(manual)) {
        setSelectedStage(null); resetPreview(); setShowPublish(false);
        setPeriod('year', manual);
        return;
      }
      return;
    }
    if (cascadeMonth) {
      setSelectedStage(null); resetPreview(); setShowPublish(false);
      setPeriod('month', cascadeMonth);
      return;
    }
    if (cascadeQuarter) {
      setSelectedStage(null); resetPreview(); setShowPublish(false);
      setPeriod('quarter', cascadeQuarter);
      return;
    }
    if (cascadeYear) {
      setSelectedStage(null); resetPreview(); setShowPublish(false);
      setPeriod('year', cascadeYear);
      return;
    }
  }, [manualValue, cascadeMonth, cascadeQuarter, cascadeYear, setPeriod, resetPreview]);

  const handleYearChange = useCallback((e) => {
    const v = e.target.value;
    setCascadeYear(v);
    setCascadeQuarter('');
    setCascadeMonth('');
  }, []);

  const handleQuarterChange = useCallback((e) => {
    const v = e.target.value;
    setCascadeQuarter(v);
    setCascadeMonth('');
  }, []);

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
    return data.stages.find(s => s.id === selectedStage) || null;
  }, [selectedStage, data]);

  const [scorecardDrill, setScorecardDrill] = useState(null);
  const handleScorecardClick = useCallback((rowId) => {
    const row = data?.scorecard?.find(r => r.id === rowId);
    if (!row || !row.jql) return;
    setScorecardDrill({ label: row.label, value: row.value, jql: row.jql, jiraUrl: row.jiraUrl, id: row.id, breakdown: { note: row.breakdown }, status: row.status });
    setSelectedStage(null);
  }, [data]);

  const handlePublishClick = useCallback(async () => {
    setShowPublish(true);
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
    const monthKey = period === 'month' && value ? value : (data?.window?.end ? data.window.end.slice(0,7) : null);
    if (!monthKey) return;
    await saveHighlight(monthKey, text);
  }, [period, value, data, saveHighlight]);

  const handleSaveManual = useCallback(async (monthKey, num) => {
    await saveManual(monthKey, num);
  }, [saveManual]);

  // Header with pills + CY/FY toggle + cascading picker — always visible (outside guards)
  const renderHeader = () => (
    <div className="ql-header">
      <div>
        <h1 className="ql-title">Release Quality</h1>
        <p className="ql-subtitle">{productName} · from release to field and back into the product</p>
      </div>
      <div className="ql-header-actions">
        <span className="ql-yearmode-label" aria-hidden="true">Calendar</span>
        <div className="ql-yearmode" role="group" aria-label="Calendar system">
          <button type="button" className={`ql-pill ${yearMode === 'FY' ? 'active' : ''}`} onClick={() => setYearMode('FY')} aria-pressed={yearMode === 'FY'} aria-label="Fiscal year" title="Fiscal year Aug–Jul">FY</button>
          <button type="button" className={`ql-pill ${yearMode === 'CY' ? 'active' : ''}`} onClick={() => setYearMode('CY')} aria-pressed={yearMode === 'CY'} aria-label="Calendar year" title="Calendar year Jan–Dec">CY</button>
        </div>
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
        <div className="ql-picker" aria-label="Cascading period picker">
          <select className="ql-select" value={cascadeYear} onChange={handleYearChange} aria-label="Year">
            <option value="">Year</option>
            {yearOptions.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <select className="ql-select" value={cascadeQuarter} onChange={handleQuarterChange} aria-label="Quarter" disabled={!cascadeYear}>
            <option value="">Quarter</option>
            {quarterOptions.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <select className="ql-select" value={cascadeMonth} onChange={(e) => setCascadeMonth(e.target.value)} aria-label="Month" disabled={monthOptions.length === 0}>
            <option value="">Month</option>
            {monthOptions.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <button type="button" className="ql-btn-secondary" onClick={handleCascadeGo} aria-label="Apply period from cascading picker">Go</button>
          <input
            className="ql-input ql-picker-input"
            placeholder="or YYYY-MM / FY27-Q2 / CY2026"
            value={manualValue}
            onChange={(e) => setManualValue(e.target.value)}
            aria-label="Direct period value"
          />
        </div>
        <select className="ql-select" value={release || ''} onChange={handleReleasePick} aria-label="Release picker">
          <option value="">{releases.length ? 'All releases' : 'Loading releases…'}</option>
          {releases.map((r) => (
            <option key={r.release} value={r.release}>{r.release}</option>
          ))}
        </select>
        <div className="ql-publish-wrap">
          <button type="button" className="ql-btn-primary" disabled={!canPublish} onClick={handlePublishClick} title={canPublish ? 'Publish this period to Confluence' : 'Publishing is available for a month or a quarter (clear release filter)' } aria-describedby="ql-publish-hint">
            Publish to Confluence
          </button>
          {!canPublish && (
            <div id="ql-publish-hint" className="ql-publish-hint" role="note">Month or quarter only</div>
          )}
        </div>
      </div>
    </div>
  );

  const trend = data?.trend;
  const burndown = data?.burndown;
  const scorecard = data?.scorecard || [];
  const gaMarkers = data?.gaMarkers || [];
  const salesforceUrl = data?.salesforce?.dashboardUrl || data?.config?.salesforceDashboardUrl;
  const manual = data?.salesforce?.manual || null;
  const highlights = data?.highlights || '';
  const isReleaseScope = Boolean(release);

  const renderQualityLoopSection = () => {
    if (loading && !data) return <div className="ql-quality-loop-header ql-header-gap-top" role="status" aria-live="polite"><h1 className="ql-title">Quality Loop</h1><p className="ql-subtitle">Shipped → field → OnCall → became CFD/CFI → critical → back in product</p><div className="ql-loading">Loading Quality Loop — {period}{value ? ` ${value}` : ''}… <button type="button" className="ql-btn-ghost" onClick={refresh}>Retry</button></div></div>;
    if (error) return <div className="ql-quality-loop-header ql-header-gap-top" role="alert"><h1 className="ql-title">Quality Loop</h1><p className="ql-subtitle">Shipped → field → OnCall → became CFD/CFI → critical → back in product</p><div className="ql-error">Failed to load Quality Loop: {error} <button type="button" className="ql-btn-ghost" onClick={refresh}>Retry</button></div></div>;
    if (!data) return <div className="ql-quality-loop-header ql-header-gap-top" role="status"><h1 className="ql-title">Quality Loop</h1><p className="ql-subtitle">Shipped → field → OnCall → became CFD/CFI → critical → back in product</p><div className="ql-loading">Loading… <button type="button" className="ql-btn-ghost" onClick={refresh}>Retry</button></div></div>;
    return null;
  };
  const qualityLoopFallback = renderQualityLoopSection();
  // Per requirement, data is never fully null when period is valid — Overall always has past releases (ERA versions released:true). Even with no GA in window, server returns 6 stages with Shipped 0 + "No GA in window" + track_trend, not null. The !data case is unreachable; soft-fail per stage via safeCount handles empties.

  return (
    <div className="ql-page">
      {renderHeader()}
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

      <PastReleasesSection />
      <hr className="ql-divider" />

      {qualityLoopFallback || (
        <>
          <div className="ql-quality-loop-header ql-header-gap-top">
            <h1 className="ql-title">Quality Loop</h1>
            <p className="ql-subtitle">Shipped → field → OnCall → became CFD/CFI → critical → back in product</p>
          </div>
          <div className="ql-story" role="note" aria-label="Story line">{data?.storyLine || ''}</div>

      <LoopHero stages={data?.stages || []} selectedStage={selectedStage} onSelect={handleStageSelect} />

      {(selectedStageObj || scorecardDrill) && (
        <StageDrill
          stage={scorecardDrill || selectedStageObj}
          windowLabel={windowLabel}
          jiraBaseUrl={data.config?.jiraBaseUrl}
          onClose={() => { setSelectedStage(null); setScorecardDrill(null); }}
        />
      )}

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
        <div className="ql-fixedin-note">
          Fixed in split: {data.fixedIn.map(f => `${f.fixRelease} (${f.count})`).join(', ')}
        </div>
      )}

      <Scorecard
        scorecard={scorecard}
        windowLabel={data.scorecardMonth?.monthLabel || data.scorecardMonth?.monthKey || data.window?.label || windowLabel}
        periodLabel={data.scorecardMonth?.monthLabel || windowLabel}
        highlights={highlights}
        onSaveHighlight={handleSaveHighlight}
        onStageClick={handleScorecardClick}
      />

        </>
      )}

      <SalesforceSection
        dashboardUrl={salesforceUrl}
        manual={manual}
        period={period}
        value={value}
        release={release}
        onSaveManual={handleSaveManual}
      />

      <div className="ql-window-foot">
        window: {data?.window?.start || '—'} → {data?.window?.end || '—'} · period: {period} {value} {release ? `· release=${release}` : ''} · yearMode={yearMode}
      </div>
    </div>
  );
}
