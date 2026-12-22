import React from 'react';
import { getFieldValue } from '../../utils/jiraFields';
import { renderNotSet } from '../../utils/releaseVersionUtils';
import { renderLinkOrText } from './fieldHelpers';

export function renderRiskDetails(item) {
  const riskIndicator = getFieldValue(item, 'riskIndicator');
  const riskValue = riskIndicator?.value || riskIndicator || '';
  const riskColor = riskIndicator?.color || 'transparent';
  const isRiskNotSet = !riskValue || riskValue === 'Not Set' || riskValue === 'N/A' || String(riskValue).trim() === '';

  let riskBgColor = 'transparent';
  let riskTextColor = 'inherit';
  if (isRiskNotSet) {
    riskBgColor = '#fff3cd';
  } else if (riskColor && riskColor !== 'transparent') {
    riskBgColor = riskColor;
    const darkTextBg = ['#ff8b00', '#fff3cd'];
    riskTextColor = darkTextBg.includes(riskColor.toLowerCase()) ? '#212529' : '#ffffff';
  } else if (typeof riskValue === 'string') {
    const lower = riskValue.toLowerCase().trim();
    if (lower.startsWith('deep red')) {
      riskBgColor = '#8b0000'; riskTextColor = '#ffffff';
    } else {
      const colorMatch = riskValue.match(/^(Green|Yellow|Red|Blue|Orange)/i);
      if (colorMatch) {
        const colorName = colorMatch[1].toLowerCase();
        const colorMap = { green: '#00875a', yellow: '#ff8b00', red: '#de350b', blue: '#0052cc', orange: '#ff8b00' };
        if (colorMap[colorName]) {
          riskBgColor = colorMap[colorName];
          riskTextColor = (colorName === 'yellow' || colorName === 'orange') ? '#212529' : '#ffffff';
        }
      }
    }
  }

  const badgeMap = {
    '#00875a': 'rv-badge--green',
    '#ff8b00': 'rv-badge--yellow',
    '#de350b': 'rv-badge--red',
    '#0052cc': 'rv-badge--blue',
    '#8b0000': 'rv-badge--deep-red',
    '#fff3cd': 'rv-badge--notset',
    'transparent': 'rv-badge--transparent',
  };
  const badgeModifier = badgeMap[(riskBgColor || '').toLowerCase()];
  const badgeClass = isRiskNotSet
    ? 'rv-badge rv-badge--notset'
    : badgeModifier
      ? `rv-badge ${badgeModifier}`
      : 'rv-badge';
  const badgeStyle = badgeModifier ? undefined : { backgroundColor: riskBgColor, color: riskTextColor };

  const riskIndicatorContent = isRiskNotSet ? renderNotSet() : (
    <span className={badgeClass} style={badgeStyle}>{riskValue}</span>
  );

  const fields = [
    { label: 'Risk Indicator', content: riskIndicatorContent },
    { label: 'Risk Assessment', content: renderLinkOrText(getFieldValue(item, 'riskAssessment')) },
    { label: 'Path to Green', content: renderLinkOrText(getFieldValue(item, 'pathToGreen')) },
  ];

  return (
    <div className="rv-stack">
      {fields.map((f) => (
        <div key={f.label} className="rv-stack-row">
          <div className="rv-stack-label">{f.label}:</div>
          <div className="rv-stack-value">{f.content}</div>
        </div>
      ))}
    </div>
  );
}
