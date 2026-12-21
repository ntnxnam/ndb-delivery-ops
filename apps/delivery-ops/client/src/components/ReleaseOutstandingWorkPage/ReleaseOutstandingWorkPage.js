/**
 * Release Outstanding Work — deferral process (top) + outstanding buckets + report.
 * Deferral order: Dev Justification → Dev DRI Move → QA DRI Deferral Label →
 * Dev DRI / QA DRI / QA Must-fix (when mustfix label added).
 */
import React, { useEffect, useMemo, useState } from 'react';
import { PageLoading } from '../../shared/components/PageLoading';
import { useTeam } from '../../contexts/TeamContext';
import { useSelectedRelease } from '../../contexts/SelectedReleaseContext';
import { useJiraConfig } from '../../utils/jiraConfig';
import { useReleaseOutstandingWork } from '../../hooks/useReleaseOutstandingWork';
import OutstandingWorkSection from '../OutstandingWorkSection';
import { TABS } from './constants';
import { DeferralProcessStrip } from './DeferralProcessStrip';
import { CfdCfiBar } from './CfdCfiBar';
import { JustifyPanel } from './JustifyPanel';
import { MovePanel } from './MovePanel';
import { DeferPanel } from './DeferPanel';
import { MustFixPanel } from './MustFixPanel';
import '../ReleaseOutstandingWorkPage.css';

export default function ReleaseOutstandingWorkPage() {
  const { selectedTeamId } = useTeam();
  const { versions, selectedRelease, setSelectedRelease, loadingVersions } = useSelectedRelease();
  const { jiraBaseUrl: cfgBase } = useJiraConfig();
  const [orgFilter, setOrgFilter] = useState('All');
  const [tab, setTab] = useState(TABS.justify);
  const [comments, setComments] = useState({});

  const release = selectedRelease || '';
  const {
    data,
    outstanding,
    loading,
    outstandingLoading,
    error,
    outstandingError,
    actionKey,
    reportBusy,
    reload,
    move,
    defer,
    mustFix,
    postComment,
    chaseJustification,
    chaseStatusUpdate,
    previewOutstandingReport,
    sendOutstandingReport,
  } = useReleaseOutstandingWork({
    teamId: selectedTeamId,
    release,
  });

  useEffect(() => {
    setComments({});
  }, [release]);

  const setComment = (key, value) => {
    setComments((prev) => ({ ...prev, [key]: value }));
  };

  const runWithComment = async (key, action) => {
    const text = comments[key] || '';
    try {
      await action(text);
      setComments((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    } catch {
      // keep draft
    }
  };

  const jiraBase = data?.jiraBaseUrl || cfgBase || 'https://jira.nutanix.com';

  const versionNames = useMemo(
    () =>
      (versions || [])
        .map((v) => (typeof v === 'string' ? v : v?.name))
        .filter(Boolean),
    [versions]
  );

  const mustFixRows = useMemo(() => {
    const rows = data?.mustFix || [];
    if (orgFilter === 'All') return rows;
    return rows.filter((r) => r.mustFixOrg === orgFilter);
  }, [data, orgFilter]);

  const missingTargetCount = (data?.candidates || []).filter((c) => !c.targetExists).length;
  const needsJustification = data?.needsJustification || [];

  const stepCounts = useMemo(() => {
    if (!data) {
      return {
        [TABS.justify]: null,
        [TABS.move]: null,
        [TABS.defer]: null,
        [TABS.mustfix]: null,
      };
    }
    return {
      [TABS.justify]: needsJustification.length,
      [TABS.move]: data.candidates.length,
      [TABS.defer]: data.awaitingDeferral.length,
      [TABS.mustfix]: data.mustFix.length,
    };
  }, [data, needsJustification.length]);

  const stepWarn = {
    [TABS.justify]: needsJustification.length > 0,
    [TABS.move]: missingTargetCount > 0,
    [TABS.defer]: false,
    [TABS.mustfix]: false,
  };

  const stepExtra = {
    [TABS.move]:
      missingTargetCount > 0 ? `${missingTargetCount} missing target` : null,
    [TABS.defer]:
      data?.nonDriMoveCount > 0 ? `${data.nonDriMoveCount} non–Dev DRI` : null,
  };

  return (
    <div className="dwb">
      <div className="dwb__header">
        <div className="dwb__header-text">
          <h1 className="dwb__title">Release Outstanding Work</h1>
          <p className="dwb__advice">Typically used after Promotion Gate (PG).</p>
        </div>
        <div className="dwb__picker">
          <label htmlFor="dwb-release">Release</label>
          <select
            id="dwb-release"
            value={release}
            disabled={loadingVersions}
            onChange={(e) => setSelectedRelease(e.target.value)}
          >
            <option value="">Select release…</option>
            {versionNames.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          className="dwb__btn dwb__btn--ghost"
          onClick={reload}
          disabled={!release || loading || outstandingLoading}
        >
          Refresh
        </button>
      </div>

      <DeferralProcessStrip
        tab={tab}
        onTabChange={setTab}
        stepCounts={stepCounts}
        stepWarn={stepWarn}
        stepExtra={stepExtra}
        release={release}
        data={data}
        loading={loading}
      />

      <CfdCfiBar data={data} release={release} jiraBase={jiraBase} />

      {error ? (
        <div className="dwb__err" role="alert">
          {error}
        </div>
      ) : null}

      {!release ? (
        <p className="dwb__empty">Pick a release to load queues.</p>
      ) : loading && !data ? (
        <PageLoading message="Loading outstanding work…" />
      ) : data ? (
        <>
          {tab === TABS.justify ? (
            <JustifyPanel
              data={data}
              release={release}
              jiraBase={jiraBase}
              needsJustification={needsJustification}
              comments={comments}
              setComment={setComment}
              runWithComment={runWithComment}
              actionKey={actionKey}
              postComment={postComment}
              chaseJustification={chaseJustification}
            />
          ) : null}

          {tab === TABS.move ? (
            <MovePanel
              data={data}
              release={release}
              jiraBase={jiraBase}
              comments={comments}
              setComment={setComment}
              runWithComment={runWithComment}
              actionKey={actionKey}
              postComment={postComment}
              move={move}
              mustFix={mustFix}
            />
          ) : null}

          {tab === TABS.defer ? (
            <DeferPanel
              data={data}
              release={release}
              jiraBase={jiraBase}
              comments={comments}
              setComment={setComment}
              runWithComment={runWithComment}
              actionKey={actionKey}
              postComment={postComment}
              defer={defer}
            />
          ) : null}

          {tab === TABS.mustfix ? (
            <MustFixPanel
              data={data}
              release={release}
              jiraBase={jiraBase}
              mustFixRows={mustFixRows}
              orgFilter={orgFilter}
              setOrgFilter={setOrgFilter}
              comments={comments}
              setComment={setComment}
              runWithComment={runWithComment}
              actionKey={actionKey}
              postComment={postComment}
              chaseStatusUpdate={chaseStatusUpdate}
            />
          ) : null}
        </>
      ) : null}

      {release ? (
        <OutstandingWorkSection
          release={release}
          jiraBase={jiraBase}
          outstanding={outstanding}
          loading={outstandingLoading}
          error={outstandingError}
          reportBusy={reportBusy}
          onPreview={previewOutstandingReport}
          onSend={sendOutstandingReport}
        />
      ) : null}
    </div>
  );
}
