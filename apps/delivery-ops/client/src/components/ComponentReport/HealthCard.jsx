import React from 'react';
import { Card, Pill } from '../../design-system';
import { useJiraConfig } from '../../utils/jiraConfig';
import { jiraBrowseUrl } from '../../utils/componentReportJql';

function JiraLink({ jiraKey, jiraBaseUrl }) {
  return <a href={jiraBrowseUrl(jiraBaseUrl, jiraKey)} target="_blank" rel="noopener noreferrer" className="cr-jira-link">{jiraKey}</a>;
}

export function HealthCard({ healthData, componentName, actions = [], owner, director, exec, jiraBaseUrl: jiraBaseUrlProp }) {
  const { jiraBaseUrl: jiraBaseUrlFromHook } = useJiraConfig();
  const jiraBaseUrl = jiraBaseUrlProp || jiraBaseUrlFromHook;
  if (!healthData) return null;
  const resolvedOwner = owner || healthData.owner || null;
  const resolvedDirector = director || healthData.director || null;
  const resolvedExec = exec || healthData.exec || null;
  const name = healthData.componentName || componentName || '—';
  const status = healthData.status || 'green';
  const verdictMap = { red: 'RED — At risk', yellow: 'AMBER — At risk', green: 'GREEN — On track' };
  const verdictText = healthData.verdict || verdictMap[status] || healthData.verdict;
  const ragCls = status === 'red' ? 'comp-rag--red' : status === 'yellow' ? 'comp-rag--amber' : 'comp-rag--green';
  const verdictCls = status === 'red' ? 'comp-verdict--red' : status === 'yellow' ? 'comp-verdict--amber' : 'comp-verdict--green';

  return (
    <Card className="comp-header" data-testid="component-header">
      <div className="comp-header__left">
        <div className="comp-header__kicker">
          <span>Component</span>
          <span className="ds-badge ds-badge--info">ERA project</span>
          <span className="cite">source: JIRA lead → Team Management override</span>
        </div>
        <div className="comp-header__title">
          <span className={`comp-rag ${ragCls}`} aria-hidden="true" />
          <h2 className="comp-header__name">{name}</h2>
          <span className={`comp-verdict ${verdictCls}`}>{verdictText}</span>
        </div>
        <p className="cr-health-story">
          Health is <strong>{status.toUpperCase()}</strong> — {healthData.p0Count} P0s · {healthData.p1Count} P1s · {healthData.outstandingCount} outstanding. Every count cites JQL below.
        </p>
        <dl className="comp-owner-grid">
          <dt>Owner</dt>
          <dd>
            <span className="cr-owner-name"><strong>{resolvedOwner?.displayName || resolvedOwner?.name || 'Unassigned'}</strong> {resolvedOwner?.title || resolvedOwner?.role ? `— ${resolvedOwner.title || resolvedOwner.role}` : ''}</span>
            <span className="ds-badge ds-badge--neutral">JIRA lead → override</span>
          </dd>
          <dt>Director</dt>
          <dd><span><strong>{resolvedDirector?.displayName || resolvedDirector?.name || '—'}</strong> {resolvedDirector?.title || resolvedDirector?.role ? `— ${resolvedDirector.title || resolvedDirector.role}` : ''}</span></dd>
          <dt>Exec</dt>
          <dd><span><strong>{resolvedExec?.displayName || resolvedExec?.name || '—'}</strong> {resolvedExec?.title ? `— ${resolvedExec.title}` : ''}</span></dd>
          <dt>Health</dt>
          <dd>
            <Pill tone={healthData.p0Count > 0 ? 'danger' : 'muted'}>{healthData.p0Count} P0s</Pill>
            <Pill tone={healthData.p1Count > 0 ? 'warning' : 'muted'}>{healthData.p1Count} P1s</Pill>
            <Pill tone="muted">{healthData.outstandingCount} outstanding</Pill>
          </dd>
        </dl>
        {actions.length > 0 && (
          <div className="cr-actions">
            {actions.slice(0, 3).map((item, idx) => (
              <div key={idx} className={`cr-action-item cr-action-${item.severity}`}>
                <span className="cr-action-num">{idx + 1}.</span>
                <JiraLink jiraKey={item.key} jiraBaseUrl={jiraBaseUrl} />
                <span className="cr-action-summary">{item.summary}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="comp-header__right">
        <div className="comp-metrics">
          <div className={`comp-metric ${healthData.p0Count > 0 ? 'comp-metric--alert' : ''}`}>
            <div className="comp-metric__label">P0</div>
            <div className="comp-metric__value">{healthData.p0Count}</div>
          </div>
          <div className="comp-metric">
            <div className="comp-metric__label">P1</div>
            <div className="comp-metric__value">{healthData.p1Count}</div>
          </div>
          <div className="comp-metric">
            <div className="comp-metric__label">Outstanding</div>
            <div className="comp-metric__value">{healthData.outstandingCount}</div>
          </div>
          <div className="comp-metric">
            <div className="comp-metric__label">Avg Age</div>
            <div className="comp-metric__value">{healthData.avgAge || '—'}d</div>
          </div>
        </div>
      </div>
    </Card>
  );
}
