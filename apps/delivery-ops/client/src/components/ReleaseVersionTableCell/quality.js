import React from 'react';

function qualityCellValue(qi, run, passed, failed, rate) {
  return (
    <div className="rv-collaterals__hint">
      <div>QI {qi != null ? `${qi}%` : '—'}</div>
      <div>Run {run ?? '—'}</div>
      <div>Passed {passed ?? '—'}</div>
      <div>Failed {failed ?? '—'}</div>
      <div>Rate {rate != null ? `${rate}%` : '—'}</div>
    </div>
  );
}

function renderQualityTable(title, rowData) {
  const rows = [
    { label: 'Functional', key: 'functional' },
    { label: 'System', key: 'system' },
  ];
  return (
    <div style={{ marginBottom: '8px' }}>
      <div className="rv-quality__title">{title}</div>
      <table className="rv-quality__table">
        <thead>
          <tr>
            <th scope="col" aria-label="Test scope"></th>
            <th scope="col">Manual</th>
            <th scope="col">Automation</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(r => {
            const row = rowData?.[r.key] ?? (r.key === 'system' ? rowData?.overall : null);
            const manual = row?.manual;
            const auto = row?.automation;
            return (
              <tr key={r.key}>
                <th scope="row">{r.label}</th>
                <td>
                  {manual ? qualityCellValue(manual.qi, manual.run, manual.passed, manual.failed, manual.rate) : <span className="rv-notset">Not Set</span>}
                </td>
                <td>
                  {auto ? qualityCellValue(auto.qi, auto.run, auto.passed, auto.failed, auto.rate) : <span className="rv-notset">Not Set</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function renderQualityCell(item, selectedVersion) {
  let q = item.tcmsQuality || item.tcmsQI;
  if (!q) {
    return <span className="rv-notset">Not Set</span>;
  }
  if (q.master && q.branch && !q.releaseOverall) {
    const toCell = (src) => {
      if (!src) return null;
      if (src.manual || src.automation) return src;
      return { qi: src.qi ?? src.QI ?? null, run: src.run ?? src.total ?? null, passed: src.passed ?? null, failed: src.failed ?? null, rate: src.qi ?? src.QI ?? src.rate ?? null };
    };
    const toManualAuto = (src) => {
      if (!src) return { manual: null, automation: null };
      if (src.manual || src.automation) return { manual: toCell(src.manual), automation: toCell(src.automation) };
      const c = toCell(src);
      return { manual: c, automation: c };
    };
    const branchMA = toManualAuto(q.branch);
    const masterMA = toManualAuto(q.master);
    const mkTable = (ma) => ma.manual || ma.automation ? { functional: { manual: ma.manual, automation: ma.automation }, system: { manual: ma.manual, automation: ma.automation } } : null;
    q = {
      releaseOverall: mkTable(branchMA),
      releaseLast3Weeks: null,
      masterOverall: mkTable(masterMA),
      masterLast3Weeks: null,
    };
  }
  const tables = [
    { title: `Release ${selectedVersion || ''} — Overall`, data: q.releaseOverall },
    { title: `Release ${selectedVersion || ''} — Last 4 weeks`, data: q.releaseLast4Weeks ?? q.releaseLast3Weeks },
    { title: 'Master — Overall', data: q.masterOverall },
    { title: 'Master — Last 4 weeks', data: q.masterLast4Weeks ?? q.masterLast3Weeks },
  ];
  const hasData = (d) => d && (d.functional || d.system || d.overall);
  const visibleTables = tables.filter(t => hasData(t.data));
  if (visibleTables.length === 0) return <span className="rv-notset">Not Set</span>;
  return (
    <div className="rv-quality">
      {visibleTables.map(t => <div key={t.title}>{renderQualityTable(t.title, t.data)}</div>)}
      {visibleTables.length < tables.length && <div className="rv-quality__hint">— No runs in other windows</div>}
      <div className="rv-quality__footnote">Functional = NOT SystemTest/, System = SystemTest/ (via test_case.test_sets)</div>
    </div>
  );
}
