import React, { useEffect, useState } from 'react';
import { PageLoading } from '../../../shared/components/PageLoading';
import { useDependencyView } from '../../../hooks/useDependencyView';
import { useTeam } from '../../../contexts/TeamContext';
import { TeamRequiredGate } from '../../../layout/components/TeamRequiredGate';
import { TABS } from './constants';
import { useDerivedModel } from './useDerivedModel';
import {
  PageHeader,
  ReleaseFilter,
  TrainBanner,
  SnapshotMetrics,
  TabsBar,
  ScopeTabs,
} from './TopBar';
import { IWaitPanel, TheyWaitPanel } from './WaitPanels';
import {
  HygienePanel,
  EarlyCallsPanel,
  WishlistPanel,
  TrainAsksPanel,
  PartnershipPanel,
} from './OtherPanels';
import '../DependencyView.css';

export default function DependencyViewPage() {
  const { selectedTeamId, selectedTeam, hasTeamSelected } = useTeam();
  const [release, setRelease] = useState('');
  const [tab, setTab] = useState('i_wait');
  const [ewScope, setEwScope] = useState('outside');
  /** Partner component name; '' = all components (any project). */
  const [componentFilter, setComponentFilter] = useState('');

  const { data, loading, refreshing, error, refresh } = useDependencyView(
    selectedTeamId,
    release || undefined
  );

  useEffect(() => {
    setRelease('');
  }, [selectedTeamId]);

  useEffect(() => {
    if (!data) return;
    if (!release && data.release) setRelease(data.release);
  }, [data, release]);

  const model = useDerivedModel({
    selectedTeam,
    data,
    release,
    tab,
    ewScope,
    componentFilter,
    loading,
    refreshing,
  });

  const {
    releases,
    jiraBaseUrl,
    train,
    sections,
    selectedRelease,
    fetching,
    iWaitAll,
    theyWaitAll,
    iWait,
    theyWait,
    componentOptions,
    iWaitJql,
    iWaitJiraUrl,
    theyWaitJql,
    theyWaitJiraUrl,
    trainAsks,
    wishlist,
    projectIssues,
    chainExtras,
    wishlistUnlinked,
    earlyCalls,
    hygiene,
    companions,
    tabCounts,
    showIWait,
    showTheyWait,
    showHygiene,
    showTrain,
    showWishlist,
    showEarlyCalls,
    showPartnership,
    showEwScopes,
    ewScopesForTab,
    ewScopeCounts,
    homeProjects,
  } = model;

  // Drop stale component selection when EW scope / tab options change
  useEffect(() => {
    if (!componentFilter) return;
    if (!componentOptions.includes(componentFilter)) setComponentFilter('');
  }, [componentFilter, componentOptions]);

  const activeTabMeta = TABS.find((t) => t.id === tab) || TABS[0];
  const activeEwMeta =
    ewScopesForTab.find((s) => s.id === ewScope) || ewScopesForTab[0];

  // They wait has no Peer NDB subtab — always leave ndb_peer
  useEffect(() => {
    if (!showTheyWait) return;
    if (ewScope === 'ndb_peer' || !ewScopesForTab.some((s) => s.id === ewScope)) {
      setEwScope('outside');
    }
  }, [showTheyWait, ewScope, ewScopesForTab]);

  if (!hasTeamSelected) {
    return (
      <TeamRequiredGate
        title="Post EC dependency view"
        description="Select a team in the sidebar to load cross-team dependencies."
      />
    );
  }

  return (
    <div className="dv-page">
      <PageHeader selectedTeam={selectedTeam} data={data} />

      <ReleaseFilter
        releases={releases}
        selectedRelease={selectedRelease}
        setRelease={setRelease}
        fetching={fetching}
        refresh={refresh}
      />

      {error ? <div className="dv-error">{error}</div> : null}
      {fetching && data ? (
        <div className="dv-banner">Fetching {selectedRelease} — view updates when ready.</div>
      ) : null}
      {!homeProjects.length ? (
        <div className="dv-banner dv-banner--warning" role="note">
          Home projects not configured — set them in Admin
        </div>
      ) : null}

      <TrainBanner selectedRelease={selectedRelease} train={train} />

      <SnapshotMetrics
        sections={sections}
        iWaitAll={iWaitAll}
        theyWaitAll={theyWaitAll}
        wishlist={wishlist}
        trainAsks={trainAsks}
      />

      <TabsBar tab={tab} setTab={setTab} tabCounts={tabCounts} />
      <p className="dv-tab-hint">{activeTabMeta.hint}</p>

      <ScopeTabs
        showEwScopes={showEwScopes}
        ewScopesForTab={ewScopesForTab}
        ewScope={ewScope}
        setEwScope={setEwScope}
        ewScopeCounts={ewScopeCounts}
        activeEwMeta={activeEwMeta}
        componentOptions={componentOptions}
        componentFilter={componentFilter}
        setComponentFilter={setComponentFilter}
        showIWait={showIWait}
        showTheyWait={showTheyWait}
        tab={tab}
        setTab={setTab}
      />

      <IWaitPanel
        showIWait={showIWait}
        data={data}
        iWait={iWait}
        projectIssues={projectIssues}
        chainExtras={chainExtras}
        jiraBaseUrl={jiraBaseUrl}
        iWaitJiraUrl={iWaitJiraUrl}
        iWaitJql={iWaitJql}
        activeEwMeta={activeEwMeta}
        componentFilter={componentFilter}
      />

      <TheyWaitPanel
        showTheyWait={showTheyWait}
        data={data}
        iWaitAll={iWaitAll}
        theyWait={theyWait}
        projectIssues={projectIssues}
        chainExtras={chainExtras}
        jiraBaseUrl={jiraBaseUrl}
        theyWaitJiraUrl={theyWaitJiraUrl}
        theyWaitJql={theyWaitJql}
        activeEwMeta={activeEwMeta}
        componentFilter={componentFilter}
      />

      <HygienePanel showHygiene={showHygiene} hygiene={hygiene} data={data} fetching={fetching} />

      <EarlyCallsPanel
        showEarlyCalls={showEarlyCalls}
        data={data}
        earlyCalls={earlyCalls}
        jiraBaseUrl={jiraBaseUrl}
        selectedRelease={selectedRelease}
      />

      <WishlistPanel
        showWishlist={showWishlist}
        data={data}
        wishlist={wishlist}
        wishlistUnlinked={wishlistUnlinked}
        jiraBaseUrl={jiraBaseUrl}
        selectedRelease={selectedRelease}
        sections={sections}
      />

      <TrainAsksPanel
        showTrain={showTrain}
        data={data}
        trainAsks={trainAsks}
        jiraBaseUrl={jiraBaseUrl}
        train={train}
        sections={sections}
      />

      <PartnershipPanel
        showPartnership={showPartnership}
        data={data}
        companions={companions}
        jiraBaseUrl={jiraBaseUrl}
        selectedRelease={selectedRelease}
      />

      {!data && loading ? <PageLoading message="Loading dependencies…" /> : null}
    </div>
  );
}
