import React from 'react';
import { getFieldValue } from '../../utils/jiraFields';
import { renderCollateralAnchor } from './fieldHelpers';

export function renderAllCollaterals(item) {
  const collaterals = [
    { label: 'Requirements', field: 'requirementsLink', value: getFieldValue(item, 'requirementsLink') },
    { label: 'Design Doc', field: 'designDocLink', value: getFieldValue(item, 'designDocLink') },
    { label: 'Test Plan', field: 'testPlanLink', value: getFieldValue(item, 'testPlanLink') },
    { label: 'CG checklist', field: 'cgChecklistLink', value: getFieldValue(item, 'cgChecklistLink') },
    { label: 'PG checklist', field: 'pgChecklistLink', value: getFieldValue(item, 'pgChecklistLink') },
  ];

  return (
    <div className="rv-collaterals">
      {collaterals.map((col) => (
        <div key={col.field} className="rv-stack-row">
          <div className="rv-stack-label">{col.label}:</div>
          <div className="rv-stack-value">{renderCollateralAnchor(col.value)}</div>
        </div>
      ))}
    </div>
  );
}
