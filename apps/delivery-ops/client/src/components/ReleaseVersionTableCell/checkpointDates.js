import React from 'react';
import { getFieldValue } from '../../utils/jiraFields';
import { hasCodeCompleteExtensionLabel, getExtensionColor, normalizeDateForComparison } from '../../utils/releaseVersionUtils';
import { formatDateWithHistory } from '../../utils/dateHistoryDisplay';

export function renderAllCheckpointDates(item, selectedVersion, checkpointHistory) {
  const dates = [
    { label: 'FS/DS Done Date', field: 'fsdsDone', value: getFieldValue(item, 'fsdsDone') },
    { label: 'Test Plan Date', field: 'testPlan', value: getFieldValue(item, 'testPlan') },
    { label: 'Code Complete Date', field: 'codeComplete', value: getFieldValue(item, 'codeComplete') },
    { label: 'Commit Gate Ready Estimation Date', field: 'commitGate', value: getFieldValue(item, 'commitGate') },
    { label: 'Promotion Gate Ready Estimation Date', field: 'promotionGate', value: getFieldValue(item, 'promotionGate') }
  ];
  const hasExtension = hasCodeCompleteExtensionLabel(item);
  const fsdsDate = normalizeDateForComparison(getFieldValue(item, 'fsdsDone'));
  const testPlanDate = normalizeDateForComparison(getFieldValue(item, 'testPlan'));
  let fsdsHighlight = null;
  let testPlanHighlight = null;
  if (fsdsDate instanceof Date && testPlanDate instanceof Date) {
    const fsdsYear = fsdsDate.getFullYear();
    const fsdsMonth = fsdsDate.getMonth();
    const fsdsDay = fsdsDate.getDate();
    const testPlanYear = testPlanDate.getFullYear();
    const testPlanMonth = testPlanDate.getMonth();
    const testPlanDay = testPlanDate.getDate();
    if (fsdsYear === testPlanYear && fsdsMonth === testPlanMonth && fsdsDay === testPlanDay) {
      fsdsHighlight = 'yellow';
      testPlanHighlight = 'yellow';
    } else if (fsdsDate.getTime() > testPlanDate.getTime()) {
      fsdsHighlight = 'red';
      testPlanHighlight = 'red';
    }
  }
  return (
    <div style={{ lineHeight: '1.8', fontSize: '11px' }}>
      {dates.map((date, index) => {
        let highlightStyle = null;
        if (date.field === 'fsdsDone' && fsdsHighlight) {
          highlightStyle = fsdsHighlight === 'red' 
            ? { border: '2px solid #de350b', borderRadius: '4px', padding: '4px', backgroundColor: '#ffeaea' }
            : { border: '2px solid #ffc107', borderRadius: '4px', padding: '4px', backgroundColor: '#fffbf0' };
        } else if (date.field === 'testPlan' && testPlanHighlight) {
          highlightStyle = testPlanHighlight === 'red'
            ? { border: '2px solid #de350b', borderRadius: '4px', padding: '4px', backgroundColor: '#ffeaea' }
            : { border: '2px solid #ffc107', borderRadius: '4px', padding: '4px', backgroundColor: '#fffbf0' };
        }
        let extensionHighlightStyle = null;
        if (date.field === 'codeComplete' && hasExtension) {
          const extensionColor = getExtensionColor();
          extensionHighlightStyle = { backgroundColor: extensionColor.backgroundColor };
        } else if (date.field === 'codeComplete') {
        }
        let finalStyle = {};
        if (date.field === 'codeComplete' && extensionHighlightStyle) {
          finalStyle = { backgroundColor: extensionHighlightStyle.backgroundColor, marginBottom: index < dates.length - 1 ? '8px' : '0' };
        } else {
          finalStyle = { marginBottom: index < dates.length - 1 ? '8px' : '0', ...(highlightStyle || {}), ...(extensionHighlightStyle || {}) };
        }
        return (
          <div key={date.field} style={finalStyle}>
            <div style={{ fontWeight: 600, color: '#495057', marginBottom: '2px', fontSize: '10px' }}>{date.label}:</div>
            <div style={{ paddingLeft: '4px' }}>{formatDateWithHistory(item.key, date.field, date.value, checkpointHistory)}</div>
          </div>
        );
      })}
    </div>
  );
}
