import React from 'react';
import { getFieldValue } from '../../utils/jiraFields';
import { renderNotSet, formatDate, isDateOlderThan, formatJiraWikiMarkup } from '../../utils/releaseVersionUtils';

export function renderStatusUpdateDateCell(item, columnKey) {
  let dateValue = getFieldValue(item, 'statusUpdateDate');
  if (dateValue && typeof dateValue === 'object' && !(dateValue instanceof Date)) {
    dateValue = dateValue.value || dateValue.date || dateValue;
  }
  const isOld = dateValue ? isDateOlderThan(dateValue, 10) : false;
  const formattedDate = dateValue ? formatDate(dateValue) : renderNotSet();
  return (
    <td key={columnKey} style={{ padding: '6px', border: '1px solid #dee2e6', wordWrap: 'break-word', textAlign: 'left', verticalAlign: 'top' }}>
      {isOld && dateValue ? (
        <span style={{ backgroundColor: '#fff3cd', color: '#856404', padding: '4px 8px', borderRadius: '4px', fontWeight: 600, border: '1px solid #ffc107', display: 'inline-block' }}>{formattedDate}</span>
      ) : formattedDate}
    </td>
  );
}

export function renderStatusUpdateCell(item, columnKey) {
  const statusUpdateValue = getFieldValue(item, 'statusUpdate');
  let displayHtml = '';
  if (statusUpdateValue) {
    if (typeof statusUpdateValue === 'string') {
      const trimmed = statusUpdateValue.trim();
      if (trimmed.startsWith('<')) displayHtml = trimmed;
      else displayHtml = formatJiraWikiMarkup(trimmed);
    } else if (typeof statusUpdateValue === 'object' && statusUpdateValue.value) {
      const val = String(statusUpdateValue.value).trim();
      displayHtml = val.startsWith('<') ? val : formatJiraWikiMarkup(val);
    }
  }
  return (
    <td key={columnKey} style={{ padding: '8px', border: '1px solid #dee2e6', wordWrap: 'break-word', textAlign: 'left', verticalAlign: 'top', fontSize: '12px', lineHeight: '1.4', maxHeight: '200px', overflow: 'auto' }}>
      {displayHtml ? (<div style={{ margin: 0, padding: 0, lineHeight: '1.4', wordBreak: 'break-word' }} dangerouslySetInnerHTML={{ __html: displayHtml }} />) : renderNotSet()}
    </td>
  );
}

export function renderExecutiveSummaryCell(item, columnKey, columnsConfig, itemExecutiveSummary) {
  const execSummaryConfig = columnsConfig?.columns?.executiveSummary;
  const mode = execSummaryConfig?.mode || 'generated';
  const generatedSummary = itemExecutiveSummary || '';
  const jiraSummaryValue = getFieldValue(item, 'executiveStatusUpdate');
  let jiraSummary = '';
  let jiraSummaryIsHtml = false;
  if (jiraSummaryValue) {
    if (typeof jiraSummaryValue === 'string') {
      const trimmed = jiraSummaryValue.trim();
      if (trimmed.startsWith('<')) { jiraSummary = trimmed; jiraSummaryIsHtml = true; } else { jiraSummary = formatJiraWikiMarkup(trimmed); jiraSummaryIsHtml = true; }
    } else if (typeof jiraSummaryValue === 'object' && jiraSummaryValue.value) {
      const val = String(jiraSummaryValue.value).trim();
      jiraSummary = val.startsWith('<') ? val : formatJiraWikiMarkup(val);
      jiraSummaryIsHtml = true;
    }
  }
  let displayContent = null;
  if (mode === 'generated') {
    displayContent = generatedSummary ? (<div style={{ margin: 0, padding: 0, lineHeight: '1.4', whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: '12px' }}>{generatedSummary}</div>) : renderNotSet();
  } else if (mode === 'jira') {
    displayContent = jiraSummary ? (jiraSummaryIsHtml ? (<div style={{ margin: 0, padding: 0, lineHeight: '1.4', wordBreak: 'break-word', fontSize: '12px' }} dangerouslySetInnerHTML={{ __html: jiraSummary }} />) : (<div style={{ margin: 0, padding: 0, lineHeight: '1.4', whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: '12px' }}>{jiraSummary}</div>)) : renderNotSet();
  } else if (mode === 'both') {
    displayContent = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div><strong style={{ fontSize: '11px', color: '#666', display: 'block', marginBottom: '4px' }}>Generated:</strong><div style={{ margin: 0, padding: 0, fontSize: '12px', lineHeight: '1.4', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{generatedSummary || renderNotSet()}</div></div>
        <div><strong style={{ fontSize: '11px', color: '#666', display: 'block', marginBottom: '4px' }}>JIRA:</strong>{jiraSummary && jiraSummaryIsHtml ? (<div style={{ margin: 0, padding: 0, fontSize: '12px', lineHeight: '1.4', wordBreak: 'break-word' }} dangerouslySetInnerHTML={{ __html: jiraSummary }} />) : (<div style={{ margin: 0, padding: 0, fontSize: '12px', lineHeight: '1.4', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{jiraSummary || renderNotSet()}</div>)}</div>
      </div>
    );
  }
  return (<td key={columnKey} style={{ padding: '8px', border: '1px solid #dee2e6', wordWrap: 'break-word', textAlign: 'left', verticalAlign: 'top', fontSize: '12px', lineHeight: '1.4', maxHeight: '200px', overflow: 'auto' }}>{displayContent}</td>);
}

export function renderExecutiveUpdateCell(item, columnKey) {
  const executiveUpdateValue = getFieldValue(item, 'executiveStatusUpdate');
  let displayValue = '';
  if (executiveUpdateValue) {
    if (typeof executiveUpdateValue === 'string') displayValue = executiveUpdateValue.trim();
    else if (typeof executiveUpdateValue === 'object' && executiveUpdateValue.value) displayValue = String(executiveUpdateValue.value).trim();
    else if (typeof executiveUpdateValue === 'object' && executiveUpdateValue.content) displayValue = String(executiveUpdateValue.content).trim();
  }
  return (
    <td key={columnKey} style={{ padding: '8px', border: '1px solid #dee2e6', wordWrap: 'break-word', textAlign: 'left', verticalAlign: 'top', fontSize: '12px', lineHeight: '1.4', maxHeight: '200px', overflow: 'auto' }}>
      {displayValue ? (<div style={{ margin: 0, padding: 0, lineHeight: '1.4', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{displayValue}</div>) : renderNotSet()}
    </td>
  );
}
