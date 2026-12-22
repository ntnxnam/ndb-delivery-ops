import React, { useMemo } from 'react';
import { useTeam } from '../../contexts/TeamContext';
import { getColumnWidth, getColumnMinWidth } from '../../utils/releaseVersionUtils';
import TaskBreakdownCell from '../TaskBreakdownCell';
import ExecSummaryCell from '../ExecSummaryCell';
import { renderAllCollaterals } from './collaterals';
import { renderQualityCell } from './quality';
import { renderAllCheckpointDates } from './checkpointDates';
import { renderTeamContacts } from './teamContacts';
import { renderRiskDetailsCell, renderRiskIndicatorCell } from './riskCells';
import { renderStatusUpdateDateCell, renderStatusUpdateCell, renderExecutiveSummaryCell, renderExecutiveUpdateCell } from './executiveCells';
import { renderDefaultCell } from './defaultCells';
import '../ReleaseVersionTableCell.css';
import '../../styles/shared.css';

const ReleaseVersionTableCell = React.memo(function ReleaseVersionTableCell({
  item,
  columnKey,
  columnsConfig,
  selectedVersion,
  checkpointHistory,
  jiraBaseUrl,
  itemExecutiveSummary,
  ganttConfig = null,
  breakdownDataMap,
  loadingBreakdowns,
  releaseContext = null,
}) {
  const { selectedTeam } = useTeam();
  const breakdownData = useMemo(() => breakdownDataMap?.get(item.key) || null, [breakdownDataMap, item.key]);
  const isBreakdownLoading = useMemo(() => loadingBreakdowns && !breakdownData, [loadingBreakdowns, breakdownData]);
  const col = columnsConfig?.columns?.[columnKey];
  if (!col || col.includeInUI === false) return null;
  if (columnKey === 'riskDetails') return renderRiskDetailsCell(item, columnKey);
  if (columnKey === 'riskIndicator') return renderRiskIndicatorCell(item, columnKey);
  if (columnKey === 'statusUpdateDate') return renderStatusUpdateDateCell(item, columnKey);
  if (columnKey === 'statusUpdate') return renderStatusUpdateCell(item, columnKey);
  if (columnKey === 'executiveSummary') return renderExecutiveSummaryCell(item, columnKey, columnsConfig, itemExecutiveSummary);
  if (columnKey === 'customfield38460') return null;
  if (columnKey === 'executiveUpdate') return renderExecutiveUpdateCell(item, columnKey);
  if (columnKey === 'teamContacts') return (<td key={columnKey} style={{ padding: '6px', border: '1px solid #dee2e6', wordWrap: 'break-word', textAlign: 'left', verticalAlign: 'top' }}>{renderTeamContacts(item)}</td>);
  if (columnKey === 'taskBreakdown') return (<td key={columnKey} style={{ padding: '6px', border: '1px solid #dee2e6', wordWrap: 'break-word', textAlign: 'left', verticalAlign: 'top' }}><TaskBreakdownCell jiraKey={item.key} breakdownData={breakdownData} loading={isBreakdownLoading} compact={true} /></td>);
  if (columnKey === 'execSummary') return (<td key={columnKey} style={{ padding: '6px', border: '1px solid #dee2e6', wordWrap: 'break-word', textAlign: 'left', verticalAlign: 'top', minWidth: getColumnMinWidth(columnsConfig, columnKey) || '220px', width: getColumnWidth(columnsConfig, columnKey) || '22%' }}><ExecSummaryCell item={item} selectedVersion={selectedVersion} ganttConfig={ganttConfig} breakdownData={breakdownData} releaseContext={releaseContext} /></td>);
  if (columnKey === 'checkpointDates') return (<td key={columnKey} style={{ padding: '6px', border: '1px solid #dee2e6', wordWrap: 'break-word', textAlign: 'left', verticalAlign: 'top' }}>{renderAllCheckpointDates(item, selectedVersion, checkpointHistory)}</td>);
  if (columnKey === 'collaterals') return (<td key={columnKey} style={{ padding: '6px', border: '1px solid #dee2e6', wordWrap: 'break-word', textAlign: 'left', verticalAlign: 'top' }}>{renderAllCollaterals(item)}</td>);
  if (columnKey === 'quality') return (<td key={columnKey} style={{ padding: '6px', border: '1px solid #dee2e6', wordWrap: 'break-word', textAlign: 'left', verticalAlign: 'top' }}>{renderQualityCell(item, selectedVersion)}</td>);
  const { cellContent, cellStyle } = renderDefaultCell(item, columnKey, columnsConfig, selectedVersion, selectedTeam, jiraBaseUrl);
  return <td key={columnKey} style={cellStyle}>{cellContent}</td>;
});

export default ReleaseVersionTableCell;
