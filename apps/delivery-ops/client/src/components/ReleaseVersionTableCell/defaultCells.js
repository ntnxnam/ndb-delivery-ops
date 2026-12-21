import React from 'react';
import { getFieldValue } from '../../utils/jiraFields';
import { getStatusDisplayValue, isJiraStatusWithTick, StatusWithTick, renderLinkOrText } from './fieldHelpers';
import { buildTcmsQueryUrl, getTcmsVersionNum } from '../../utils/tcmsUtils';

const renderQIRow = (data, label) => {
  if (!data) return null;
  const qiVal = data.qi;
  const qiColor = qiVal == null ? '#aaa' : qiVal >= 80 ? '#28a745' : qiVal >= 60 ? '#fd7e14' : '#dc3545';
  return (
    <div style={{ fontSize: '9px', lineHeight: '1.5' }}>
      <span style={{ color: '#666', fontWeight: 600 }}>{label}: </span>
      {qiVal != null ? <span style={{ color: qiColor, fontWeight: 600 }}>QI {Math.round(qiVal)}%</span> : <span style={{ color: '#aaa' }}>QI N/A</span>}
      {data.total != null && (<span style={{ color: '#aaa' }}> · {data.passed ?? '?'}/{data.total} runs</span>)}
    </div>
  );
};

const renderComponents = (components) => {
  if (!components || components.length === 0) return null;
  return (
    <div style={{ marginTop: '2px' }}>
      {components.map((c, i) => {
        const cColor = c.qi == null ? '#aaa' : c.qi >= 80 ? '#28a745' : c.qi >= 60 ? '#fd7e14' : '#dc3545';
        return (
          <div key={i} style={{ fontSize: '8px', color: '#666', lineHeight: '1.4' }}>
            <span style={{ color: '#888' }}>{c.name}: </span>
            {c.qi != null ? <span style={{ color: cColor, fontWeight: 600 }}>{Math.round(c.qi)}%</span> : <span style={{ color: '#aaa' }}>N/A</span>}
            {c.total != null && <span style={{ color: '#bbb' }}> ({c.passed ?? '?'}/{c.total})</span>}
          </div>
        );
      })}
    </div>
  );
};

export function renderDefaultCell(item, columnKey, columnsConfig, selectedVersion, selectedTeam, jiraBaseUrl) {
  let cellContent = 'N/A';
  let cellStyle = { padding: '6px', border: '1px solid #dee2e6', wordWrap: 'break-word', textAlign: 'left', verticalAlign: 'top' };
  const col = columnsConfig?.columns?.[columnKey];
  if (columnKey === 'key') {
    const tcmsRaw = getFieldValue(item, 'tcmsLink');
    const manualTcmsUrl = tcmsRaw?.value?.url || (typeof tcmsRaw === 'string' && /^https?:\/\//i.test(tcmsRaw) ? tcmsRaw : null);
    const tcmsVersion = getTcmsVersionNum(selectedVersion, selectedTeam);
    const constructedTcmsUrl = tcmsVersion ? buildTcmsQueryUrl(item.key, selectedVersion, selectedTeam) : null;
    const statusStr = (typeof item.status === 'string' ? item.status : item.status?.name || '').toLowerCase().trim();
    const isAdvancedStatus = ['code complete met', 'commit gate met', 'promotion gate met', 'closed'].includes(statusStr);
    const shouldWarnTcms = isAdvancedStatus && !manualTcmsUrl;
    if (shouldWarnTcms) { cellStyle.borderLeft = '3px solid #fd7e14'; cellStyle.backgroundColor = '#fff8f0'; }
    cellStyle.verticalAlign = 'top';
    cellContent = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
        <a href={`${jiraBaseUrl}/browse/${item.key}`} target="_blank" rel="noopener noreferrer" style={{ color: '#0065ff', textDecoration: 'none', fontWeight: 600 }}>{item.key}</a>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          {constructedTcmsUrl && (<a href={constructedTcmsUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#0052cc', textDecoration: 'none', fontSize: '10px' }} title="View test cases linked to this feature in TCMS">🔍 TCMS Tests</a>)}
          {manualTcmsUrl ? (<a href={manualTcmsUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#5a6776', textDecoration: 'none', fontSize: '10px' }} title="TCMS link set on Jira ticket">🔗 TCMS Suite</a>) : (shouldWarnTcms && (<span style={{ fontSize: '10px', color: '#fd7e14', fontWeight: 600 }}>⚠ TCMS not set</span>))}
        </div>
      </div>
    );
    cellStyle.fontWeight = 500;
  } else if (columnKey === 'summary') {
    const statusValue = getStatusDisplayValue(item);
    const summaryText = item.summary || 'N/A';
    const statusesWithTick = columnsConfig?.statusesWithTick || [];
    const qi = item.tcmsQI;
    cellContent = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {statusValue ? (<span style={{ display: 'inline-flex', alignItems: 'center', alignSelf: 'flex-start', gap: '6px', fontSize: '11px', fontWeight: 600, color: '#495057', backgroundColor: '#e9ecef', padding: '2px 8px', borderRadius: '4px', border: '1px solid #dee2e6' }}>{isJiraStatusWithTick(statusValue, statusesWithTick) && (<span style={{ color: '#28a745', fontWeight: 'bold', fontSize: '12px' }} title="JIRA status met">✓</span>)}{statusValue}</span>) : null}
        <span>{summaryText}</span>
        {qi && (<div style={{ marginTop: '2px', borderTop: '1px dashed #e0e0e0', paddingTop: '4px' }}>{renderQIRow(qi.master, 'master')}{qi.branch && renderQIRow(qi.branch, selectedVersion)}{renderComponents((qi.master?.components || qi.branch?.components || []).slice(0, 5))}</div>)}
      </div>
    );
  } else if (columnKey === 'status') {
    const statusValue = getStatusDisplayValue(item);
    const statusesWithTick = columnsConfig?.statusesWithTick || [];
    cellContent = statusValue ? <StatusWithTick statusValue={statusValue} statusesWithTick={statusesWithTick} /> : 'N/A';
  } else if (columnKey === 'priority') { cellContent = item.priority || 'N/A';
  } else if (columnKey === 'fixVersion') { cellContent = item.fixVersions || 'N/A';
  } else if (columnKey === 'assignee') { const assignee = item.assignee; cellContent = (typeof assignee === 'string' ? assignee : (assignee?.displayName || assignee?.name || assignee?.emailAddress || 'N/A'));
  } else if (columnKey === 'uxOwner') { const uxOwner = getFieldValue(item, 'uxOwner'); cellContent = (typeof uxOwner === 'string' ? uxOwner : (uxOwner?.displayName || uxOwner?.name || uxOwner?.emailAddress || 'N/A'));
  } else if (columnKey === 'qaContact') {
    const qaContact = getFieldValue(item, 'qaContact');
    const testLead = getFieldValue(item, 'testLead');
    const qaContactDisplay = qaContact ? (typeof qaContact === 'string' ? qaContact : (qaContact?.displayName || qaContact?.name || qaContact?.emailAddress || 'N/A')) : null;
    const testLeadDisplay = testLead ? (typeof testLead === 'string' ? testLead : (testLead?.displayName || testLead?.name || testLead?.emailAddress || 'N/A')) : null;
    if (qaContactDisplay || testLeadDisplay) {
      cellContent = (<div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>{qaContactDisplay && (<div style={{ fontSize: '11px' }}><span style={{ fontWeight: 500, color: '#666' }}>QA:</span> {qaContactDisplay}</div>)}{testLeadDisplay && (<div style={{ fontSize: '11px' }}><span style={{ fontWeight: 500, color: '#666' }}>TL:</span> {testLeadDisplay}</div>)}</div>);
    } else cellContent = 'N/A';
  } else if (columnKey === 'guiLead') { const guiLead = getFieldValue(item, 'guiLead'); cellContent = (typeof guiLead === 'string' ? guiLead : (guiLead?.displayName || guiLead?.name || guiLead?.emailAddress || 'N/A'));
  } else if (columnKey === 'tpmOwner') { const tpmOwner = getFieldValue(item, 'tpmOwner'); cellContent = (typeof tpmOwner === 'string' ? tpmOwner : (tpmOwner?.displayName || tpmOwner?.name || tpmOwner?.emailAddress || 'N/A'));
  } else if (columnKey === 'riskAssessment' || columnKey === 'pathToGreen') { cellContent = renderLinkOrText(col?.customField ? item[col.customField] : null);
  } else if (columnKey === 'teamMembers') {
    const teamMembers = getFieldValue(item, 'teamMembers');
    if (!teamMembers) cellContent = 'N/A';
    else if (Array.isArray(teamMembers)) { cellContent = teamMembers.map((member, index) => { const name = typeof member === 'string' ? member : (member?.displayName || member?.name || member?.emailAddress || 'N/A'); return <div key={index} style={{ marginBottom: index < teamMembers.length - 1 ? '2px' : 0 }}>{name}</div>; }); }
    else if (typeof teamMembers === 'string') cellContent = teamMembers;
    else cellContent = (teamMembers?.displayName || teamMembers?.name || teamMembers?.emailAddress || 'N/A');
  }
  return { cellContent, cellStyle };
}
