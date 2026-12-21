import React from 'react';
import { getFieldValue } from '../../utils/jiraFields';
import { renderNotSet } from '../../utils/releaseVersionUtils';
import { renderRiskDetails } from './riskDetails';

export function renderRiskDetailsCell(item, columnKey) {
  return (<td key={columnKey} style={{ padding: '6px', border: '1px solid #dee2e6', wordWrap: 'break-word', textAlign: 'left', verticalAlign: 'top' }}>{renderRiskDetails(item)}</td>);
}

export function renderRiskIndicatorCell(item, columnKey) {
  const riskIndicator = getFieldValue(item, 'riskIndicator');
  const riskValue = riskIndicator?.value || riskIndicator || 'Not Set';
  const riskColor = riskIndicator?.color || 'transparent';
  const isNotSet = !riskValue || riskValue === 'Not Set' || riskValue === 'N/A' || String(riskValue).trim() === '';
  let riskBgColor = 'transparent';
  let riskTextColor = 'inherit';
  if (isNotSet) { riskBgColor = '#fff3cd'; riskTextColor = 'inherit'; }
  else if (riskColor && riskColor !== 'transparent') { riskBgColor = riskColor; riskTextColor = '#ffffff'; }
  else if (typeof riskValue === 'string') {
    const lower = riskValue.toLowerCase().trim();
    if (lower.startsWith('deep red')) { riskBgColor = '#8b0000'; riskTextColor = '#ffffff'; }
    else {
      const colorMatch = riskValue.match(/^(Green|Yellow|Red|Blue|Orange)/i);
      if (colorMatch) {
        const colorName = colorMatch[1].toLowerCase();
        const colorMap = { 'green': '#00875a', 'yellow': '#ff8b00', 'red': '#de350b', 'blue': '#0052cc', 'orange': '#ff8b00' };
        if (colorMap[colorName]) { riskBgColor = colorMap[colorName]; riskTextColor = (colorName === 'yellow' || colorName === 'orange') ? '#212529' : '#ffffff'; }
      }
    }
  }
  return (
    <td key={columnKey} style={{ padding: '6px', border: '1px solid #dee2e6', backgroundColor: riskBgColor, color: riskTextColor, fontWeight: isNotSet ? 600 : (riskBgColor !== 'transparent' ? 600 : 'normal'), textAlign: 'left', verticalAlign: 'top', wordWrap: 'break-word' }}>
      {isNotSet ? renderNotSet() : riskValue}
    </td>
  );
}
