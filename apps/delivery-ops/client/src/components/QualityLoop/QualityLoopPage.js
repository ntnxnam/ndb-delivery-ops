import React, { useState, useCallback, useMemo } from 'react';
import useQualityLoop, { getPeriodPills } from '../../hooks/useQualityLoop';
import LoopHero from './LoopHero';
import StageDrill from './StageDrill';
import TrendPanel from './TrendPanel';
import CohortStrip from './CohortStrip';
import Scorecard from './Scorecard';
import SalesforceSection from './SalesforceSection';
import PublishPreview from './PublishPreview';
import OnCallHeroCard from './OnCallHeroCard';
import ShippedLedger from './ShippedLedger';
import SvpPulseSection from './SvpPulse/SvpPulseSection';
import './QualityLoop.css';
import './SvpPulse/SvpPulse.css';
import './ShippedLedger.css';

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
  const [hasSubmitted, setHasSubmitted] = useState(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      return sp.has('period') || sp.has('value') || sp.has('release');
    } catch { return false; }
  });
  const {
    data, loading, error,
    period, value, release,
    setPeriod, setRelease, toggleRelease,
    preview, previewLoading, previewError, publishResult, publishLoading, publishError, fetchPreview, publish, resetPreview,
    saveManual, saveHighlight,
    refresh,
  } = useQualityLoop({ autoFetch: hasSubmitted });

  const [selectedStage, setSelectedStage] = useState(null);
  const [showPublish, setShowPublish] = useState(false);
  const [cascadeYear, setCascadeYear] = useState('');
  const [cascadeQuarter, setCascadeQuarter] = useState('');
  const [cascadeMonth, setCascadeMonth] = useState('');
  const [yearMode, setYearMode] = useState('FY'); // CY or FY — Nutanix FY starts Aug
  // Sync cascade picks from URL so Submit idempotent check works and filters reflect current window
  React.useEffect(() => {
    if (period === 'year' && value) { setCascadeYear(value); setCascadeQuarter(''); setCascadeMonth(''); setYearMode(value.startsWith('FY') ? 'FY' : 'CY'); }
    else if (period === 'quarter' && value) { const y = value.includes('FY') ? value.split('-')[0] : value.split('-')[0]; setCascadeYear(y); setCascadeQuarter(value); setCascadeMonth(''); setYearMode(value.startsWith('FY') ? 'FY' : 'CY'); }
    else if (period === 'month' && value) { // month implies quarter+year not known, keep yearMode as FY if value month in FY Q? Keep current
      setCascadeMonth(value);
    } else if (period === 'overall') { /* keep cascade as is for next pick; don't clear */ }
  }, [period, value]);

  const yearOptions = useMemo(() => {
    const now = new Date();
    const fy = (() => { const y = now.getFullYear(), m = now.getMonth()+1, ending = m >= 8 ? y+1 : y; return `FY${String(ending).slice(-2)}`; })();
    const fyNum = Number(fy.slice(2));
    const fyList = Array.from({ length: 5 }, (_, i) => `FY${String(fyNum - i).padStart(2,'0')}`);
    const cyList = Array.from({ length: 5 }, (_, i) => String(now.getFullYear() - i));
    return yearMode === 'CY' ? cyList : fyList;
  }, [yearMode]);
  const quarterOptions = useMemo(() => {
    if (!cascadeYear) return [];
    if (yearMode === 'CY') return ['Q1','Q2','Q3','Q4'].map(q => `${cascadeYear}-${q}`);
    return ['Q1','Q2','Q3','Q4'].map(q => `${cascadeYear}-${q}`);
  }, [cascadeYear, yearMode]);
  const monthOptions = useMemo(() => {
    if (!cascadeQuarter) return [];
    const todayMonth = new Date().toISOString().slice(0, 7);
    let opts = [];
    // Map FY quarter to months, CY quarter to months
    if (yearMode === 'FY') {
      const q = cascadeQuarter.split('-')[1];
      const fy = Number(cascadeQuarter.slice(2,4));
      const fyStart = 2000 + fy - 1;
      const map = { Q1: [`${fyStart}-08`,`${fyStart}-09`,`${fyStart}-10`], Q2: [`${fyStart}-11`,`${fyStart}-12`,`${fyStart+1}-01`], Q3: [`${fyStart+1}-02`,`${fyStart+1}-03`,`${fyStart+1}-04`], Q4: [`${fyStart+1}-05`,`${fyStart+1}-06`,`${fyStart+1}-07`] };
      opts = map[q] || [];
    } else {
      const y = cascadeQuarter.split('-')[0];
      const q = cascadeQuarter.split('-')[1];
      const map = { Q1: [`${y}-01`,`${y}-02`,`${y}-03`], Q2: [`${y}-04`,`${y}-05`,`${y}-06`], Q3: [`${y}-07`,`${y}-08`,`${y}-09`], Q4: [`${y}-10`,`${y}-11`,`${y}-12`] };
      opts = map[q] || [];
    }
    // Hide future months beyond today (e.g. FY27 Q4 May-Jul 2027)
    return opts.filter(m => m <= todayMonth);
  }, [cascadeQuarter, yearMode]);

  // Generic range labels for CY/FY preview (fixes blank "2025 =" for CY)
  const formatYearRange = useCallback((y) => {
    if (!y) return '';
    if (y.startsWith('FY')) {
      const n = Number(y.slice(2)); const s = 2000 + n - 1;
      return `Aug ${String(s).slice(-2)}–Jul ${String(s+1).slice(-2)}`;
    }
    return `Jan ${y.slice(-2)}–Dec ${y.slice(-2)}`;
  }, []);
  const formatQuarterRange = useCallback((q) => {
    if (!q) return '';
    if (q.startsWith('FY')) {
      const map = { Q1: 'Aug–Oct', Q2: 'Nov–Jan', Q3: 'Feb–Apr', Q4: 'May–Jul' };
      const qq = q.split('-')[1]; return map[qq] || qq;
    }
    const [, qq] = q.split('-'); const map = { Q1: 'Jan–Mar', Q2: 'Apr–Jun', Q3: 'Jul–Sep', Q4: 'Oct–Dec' }; return map[qq] || qq;
  }, []);

  const windowLabel = data?.window?.label || periodDisplayLabel(period, value, null);
  const canPublish = (period === 'month' || period === 'quarter') && Boolean(value) && !release;

  const productName = useMemo(() => {
    if (data?.config?.productDisplayName) return data.config.productDisplayName;
    if (data?.window?.productDisplayName) return data.window.productDisplayName;
    const first = data?.releases?.[0]?.release || '';
    if (first.includes('-')) return first.split('-')[0];
    return 'Product';
  }, [data]);

  const handleCascadeYearChange = useCallback((y) => {
    setCascadeYear(y); setCascadeQuarter(''); setCascadeMonth('');
  }, []);
  const handleCascadeQuarterChange = useCallback((q) => {
    setCascadeQuarter(q); setCascadeMonth('');
  }, []);
  const handleCascadeMonthChange = useCallback((m) => {
    setCascadeMonth(m);
  }, []);
  const handleCascadeSubmit = useCallback((e) => {
    if (e) e.preventDefault();
    setHasSubmitted(true);
    setSelectedStage(null); resetPreview(); setShowPublish(false);
    const targetPeriod = cascadeMonth ? 'month' : cascadeQuarter ? 'quarter' : cascadeYear ? 'year' : 'overall';
    const targetValue = cascadeMonth || cascadeQuarter || cascadeYear || '';
    if (targetPeriod === period && targetValue === value) {
      refresh();
      return;
    }
    if (cascadeMonth) setPeriod('month', cascadeMonth);
    else if (cascadeQuarter) setPeriod('quarter', cascadeQuarter);
    else if (cascadeYear) setPeriod('year', cascadeYear);
    else setPeriod('overall', '');
  }, [cascadeYear, cascadeQuarter, cascadeMonth, setPeriod, resetPreview, period, value, refresh]);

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

  // Scaffolding mode — no auto-fetch until hero spec is given — cascading: CY/FY → Year → Q → Month
  if (!data && !loading && !error) {
    const handleCascadeApply = () => {
      if (cascadeMonth) setPeriod('month', cascadeMonth);
      else if (cascadeQuarter) setPeriod('quarter', cascadeQuarter);
      else if (cascadeYear) setPeriod('year', cascadeYear);
      else setPeriod('overall', '');
    };
    return (
      <div className="ql-page">
        <div className="ql-header">
          <div>
            <h1 className="ql-title">Quality Loop</h1>
            <p className="ql-subtitle">Scaffolding ready — pick a period, no auto-load</p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', padding: 12, border: '1px solid #e5e7eb', borderRadius: 8, background: '#f9fafb' }}>
          <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            Year type:
            <select className="ql-select" value={yearMode} onChange={(e) => { setYearMode(e.target.value); setCascadeYear(''); setCascadeQuarter(''); setCascadeMonth(''); }} aria-label="Year mode">
              <option value="FY">FY (Aug–Jul)</option>
              <option value="CY">CY (Jan–Dec)</option>
            </select>
          </label>
          <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            Year:
            <select className="ql-select" value={cascadeYear} onChange={(e) => { setCascadeYear(e.target.value); setCascadeQuarter(''); setCascadeMonth(''); }} aria-label="Year">
              <option value="">Overall</option>
              {yearOptions.map(y => <option key={y} value={y}>{yearMode === 'CY' ? `CY ${y}` : y}</option>)}
            </select>
          </label>
          <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            Quarter:
            <select className="ql-select" value={cascadeQuarter} onChange={(e) => { setCascadeQuarter(e.target.value); setCascadeMonth(''); }} aria-label="Quarter" disabled={!cascadeYear}>
              <option value="">{cascadeYear ? 'All quarters' : '—'}</option>
              {quarterOptions.map(q => <option key={q} value={q}>{q}</option>)}
            </select>
          </label>
          <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            Month:
            <select className="ql-select" value={cascadeMonth} onChange={(e) => setCascadeMonth(e.target.value)} aria-label="Month" disabled={!cascadeQuarter}>
              <option value="">{cascadeQuarter ? 'All months' : '—'}</option>
              {monthOptions.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
          <button type="button" className="ql-btn-primary" onClick={handleCascadeSubmit}>Submit</button>
          <span style={{ fontSize: 11, color: '#6b7280' }}>Don’t pick month → data for Q. Don’t pick Q → data for year. Pick Overall → Overall.</span>
        </div>
        {(cascadeYear || cascadeQuarter || cascadeMonth) && (
          <div style={{ marginTop: 8, fontSize: 12, color: '#374151', background: '#f0f9ff', padding: '6px 10px', borderRadius: 6, border: '1px solid #bae6fd' }}>
            {cascadeMonth ? `${cascadeMonth}` : cascadeQuarter ? `${cascadeQuarter.startsWith('FY') ? cascadeQuarter : `CY${cascadeQuarter}`} = ${formatQuarterRange(cascadeQuarter)} ${cascadeQuarter.startsWith('FY') ? cascadeQuarter.slice(2,4) : cascadeQuarter.slice(0,4).slice(-2)}` : `${cascadeYear.startsWith('FY') ? cascadeYear : `CY${cascadeYear}`} = ${formatYearRange(cascadeYear)}`}
          </div>
        )}
        <div style={{ marginTop: 12, padding: 24, color: '#6b7280', border: '1px dashed #d1d5db', borderRadius: 8, textAlign: 'center' }}>
          Choose CY or FY, then year → quarter → month. Waiting for your first hero card spec.
        </div>
        <OnCallHeroCard period={cascadeMonth ? 'month' : cascadeQuarter ? 'quarter' : cascadeYear ? 'year' : 'overall'} value={cascadeMonth || cascadeQuarter || cascadeYear || ''} data={null} />
        <ShippedLedger releases={[]} windowLabel={cascadeMonth ? cascadeMonth : cascadeQuarter ? `${cascadeQuarter} = ${formatQuarterRange(cascadeQuarter)} ${cascadeQuarter.startsWith('FY') ? cascadeQuarter.slice(2,4) : cascadeQuarter.slice(0,4).slice(-2)}` : cascadeYear ? `${cascadeYear.startsWith('FY') ? cascadeYear : `CY${cascadeYear}`} = ${formatYearRange(cascadeYear)}` : 'Overall'} period={cascadeMonth ? 'month' : cascadeQuarter ? 'quarter' : cascadeYear ? 'year' : 'overall'} value={cascadeMonth || cascadeQuarter || cascadeYear || ''} productName={productName || 'Product'} />
        <div style={{ marginTop: 16, border: '1px solid #e5e7eb', borderRadius: 8, padding: 8, background: 'white' }}>
          <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 6 }}>Serviceability Dashboard — static image as of Dec 3, 2026</div>
          <img src="/assets/serviceability-ndb.png" alt="Serviceability NDB dashboard" style={{ width: '100%', borderRadius: 6, border: '1px solid #e5e7eb' }} loading="lazy" />
        </div>
      </div>
    );
  }
  if (loading && !data) return <div className="ql-loading">Loading Quality Loop — {period}{value ? ` ${value}` : ''}… <button type="button" className="ql-btn-ghost" onClick={refresh}>Retry</button></div>;
  if (error) return <div className="ql-page"><div className="ql-error">Failed to load Quality Loop: {error} <button type="button" className="ql-btn-ghost" onClick={refresh}>Retry</button></div><div style={{ marginTop: 8, fontSize: 'var(--fs-small)', color: 'var(--muted)' }}>Route: /api/quality-loop?period={period}{value ? `&value=${value}` : ''}{release ? `&release=${release}` : ''}</div></div>;
  if (!data) return <div className="ql-page"><div className="ql-error">No data for this period — please try again. <button type="button" className="ql-btn-ghost" onClick={refresh}>Retry</button></div><div style={{ marginTop: 8, fontSize: 'var(--fs-small)', color: 'var(--muted)' }}>Route: /api/quality-loop?period={period}{value ? `&value=${value}` : ''}{release ? `&release=${release}` : ''}</div></div>;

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
          <h1 className="ql-title">Quality Loop</h1>
          <p className="ql-subtitle">{productName} · from release to field and back into the product</p>
        </div>
        <div className="ql-header-actions" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            Year type:
            <select className="ql-select" value={yearMode} onChange={(e) => { setYearMode(e.target.value); setCascadeYear(''); setCascadeQuarter(''); setCascadeMonth(''); }} aria-label="Year mode">
              <option value="FY">FY (Aug–Jul)</option>
              <option value="CY">CY (Jan–Dec)</option>
            </select>
          </label>
          <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            Year:
            <select className="ql-select" value={cascadeYear} onChange={(e) => handleCascadeYearChange(e.target.value)} aria-label="Year">
              <option value="">Overall</option>
              {yearOptions.map(y => <option key={y} value={y}>{yearMode === 'CY' ? `CY ${y}` : y}</option>)}
            </select>
          </label>
          <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            Quarter:
            <select className="ql-select" value={cascadeQuarter} onChange={(e) => handleCascadeQuarterChange(e.target.value)} aria-label="Quarter" disabled={!cascadeYear}>
              <option value="">{cascadeYear ? 'All quarters' : '—'}</option>
              {quarterOptions.map(q => <option key={q} value={q}>{q}</option>)}
            </select>
          </label>
          <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            Month:
            <select className="ql-select" value={cascadeMonth} onChange={(e) => handleCascadeMonthChange(e.target.value)} aria-label="Month" disabled={!cascadeQuarter}>
              <option value="">{cascadeQuarter ? 'All months' : '—'}</option>
              {monthOptions.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
          <button type="button" className="ql-btn-primary" onClick={handleCascadeSubmit}>Submit</button>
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
      <div style={{ fontSize: 12, color: '#374151', background: '#f0f9ff', padding: '6px 10px', borderRadius: 6, border: '1px solid #bae6fd', marginTop: 8 }}>
        {period === 'quarter' && value ? `${value.startsWith('FY') || value.includes('-Q') && isNaN(Number(value[0])) ? value : `CY${value}`} = ${formatQuarterRange(value)} ${value.startsWith('FY') ? value.slice(2,4) : value.slice(0,4).slice(-2)}` : period === 'year' && value ? `${value.startsWith('FY') ? value : `CY${value}`} = ${formatYearRange(value)}` : period === 'month' && value ? `${value}` : `Overall`}
      </div>
      {!canPublish && (
        <div className="ql-publish-note">Publishing is available for a month or a quarter.</div>
      )}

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

      <OnCallHeroCard period={period} value={value} data={data} />
      <ShippedLedger releases={data.releases || data.stages?.find(s=>s.id==='shipped')?.breakdown?.releases || []} windowLabel={windowLabel} period={period} value={value} productName={productName} jiraUrl={data.stages?.find(s=>s.id==='shipped')?.jiraUrl} onReleaseClick={handleGaMarker} />
      <div style={{ marginTop: 12, border: '1px solid #e5e7eb', borderRadius: 8, padding: 8, background: 'white' }}>
        <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 6 }}>Serviceability Dashboard — static image as of Dec 3, 2026</div>
        <img src="/assets/serviceability-ndb.png" alt="Serviceability NDB dashboard" style={{ width: '100%', borderRadius: 6, border: '1px solid #e5e7eb' }} loading="lazy" />
      </div>

      {/* Story line */}
      <div className="ql-story">{data.storyLine}</div>

      {/* Loop hero */}
      <LoopHero stages={data.stages} selectedStage={selectedStage} onSelect={handleStageSelect} />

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
        <div style={{ marginBottom: 12, fontSize: 'var(--fs-small)', color: 'var(--muted)' }}>
          Fixed in split: {data.fixedIn.map(f => `${f.fixRelease} (${f.count})`).join(', ')}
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

      {/* Salesforce section collapsed by default */}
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

      <div style={{ marginTop: 16, fontSize: 'var(--fs-muted)', color: 'var(--muted)' }}>
        window: {data.window.start || '—'} → {data.window.end} · period: {period} {value} {release ? `· release=${release}` : ''}
      </div>
    </div>
  );
}
