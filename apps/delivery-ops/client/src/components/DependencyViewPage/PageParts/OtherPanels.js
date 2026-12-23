import React from 'react';
import { PageLoading } from '../../../shared/components/PageLoading';
import EarlyCallBundle from '../EarlyCallBundle';
import TicketChip from '../../../shared/components/TicketChip.js';
import { Metric } from './helpers';
import { trainDisplayName } from './constants';

export function HygienePanel({ showHygiene, hygiene, data, fetching }) {
  if (!showHygiene) return null;
  return (
    <div
      role="tabpanel"
      id="dv-panel-hygiene"
      aria-labelledby="dv-tab-hygiene"
      className="dv-tab-panel"
    >
      {hygiene.length > 0 ? (
        <section className="dv-hygiene" aria-label="What to fix">
          <h2>What to fix (whose fault)</h2>
          <ul>
            {hygiene.map((h) => (
              <li key={h.id} className={`owner-${h.owner}`}>
                <strong>
                  {h.owner === 'ndb'
                    ? 'Our fault (NDB process)'
                    : 'Partner fault (ticket owner)'}
                </strong>
                {' — '}
                {h.jiraUrl ? (
                  <a
                    href={h.jiraUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={h.jql || ''}
                  >
                    {h.title}
                  </a>
                ) : (
                  <span>{h.title}</span>
                )}
                <span className="dv-meta"> ({h.count})</span>
                {h.detail ? <div className="dv-hygiene-detail">{h.detail}</div> : null}
                <div className="dv-hygiene-examples">
                  {(h.examples || []).map((ex) => (
                    <a key={ex.key} href={ex.href} target="_blank" rel="noopener noreferrer">
                      {ex.summary}
                      {ex.fixVersion ? (
                        <span className="dv-meta"> · {ex.fixVersion}</span>
                      ) : null}
                    </a>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : data && !fetching ? (
        <section className="dv-hygiene">
          <h2>What to fix</h2>
          <p className="dv-empty">Nothing to chase for the current filters.</p>
        </section>
      ) : (
        <PageLoading inline message="Loading hygiene…" />
      )}
    </div>
  );
}

export function EarlyCallsPanel({ showEarlyCalls, data, earlyCalls, jiraBaseUrl, selectedRelease }) {
  if (!showEarlyCalls || !data) return null;
  return (
    <div
      role="tabpanel"
      id="dv-panel-early_calls"
      aria-labelledby="dv-tab-early_calls"
      className="dv-tab-panel"
    >
      <section className="dv-section dv-early" aria-label="Early calls on upcoming trains">
        <h2>Early calls — upcoming trains</h2>
        <p className="dv-col-sub">
          Releases where CC / EC (and often fixVersion) are not in play yet. Each train shows{' '}
          <strong>our wishlist → waits on → partner asks</strong>. Missing Mode Dependency
          links are under “Missing arrows.”
        </p>
        {earlyCalls.length > 0 ? (
          earlyCalls.map((bundle) => (
            <EarlyCallBundle
              key={bundle.release}
              bundle={bundle}
              jiraBaseUrl={jiraBaseUrl}
              defaultOpen
            />
          ))
        ) : (
          <p className="dv-empty">
            No planned / later releases after {selectedRelease || 'this release'} in config.
          </p>
        )}
      </section>
    </div>
  );
}

export function WishlistPanel({ showWishlist, data, wishlist, wishlistUnlinked, jiraBaseUrl, selectedRelease, sections }) {
  if (!showWishlist || !data) return null;
  return (
    <div
      role="tabpanel"
      id="dv-panel-wishlist"
      aria-labelledby="dv-tab-wishlist"
      className="dv-tab-panel"
    >
      <section className="dv-section">
        <h2>Projects we wish into this NDB release</h2>
        <p className="dv-col-sub">
          Wishlist labels live on <strong>our</strong> NDB projects — “I wish this project lands
          in {selectedRelease || 'this release'}.”
        </p>
        <div className="dv-meta" style={{ marginBottom: '0.35rem' }}>
          <Metric
            section={{ ...sections.wishlist, count: wishlist.length }}
            label="Wishlist projects"
          />
          {' · '}
          <Metric
            section={{ ...sections.wishlistUnlinked, count: wishlistUnlinked.length }}
            label="Wishlist with no link yet"
          />
        </div>
        <div className="dv-col-body">
          {wishlist.length === 0 ? (
            <p className="dv-empty">No wishlist items.</p>
          ) : (
            wishlist.map((iss) => (
              <TicketChip
                key={iss.key}
                issue={iss}
                jiraBaseUrl={jiraBaseUrl}
                showAskFlags={false}
              />
            ))
          )}
        </div>
      </section>
    </div>
  );
}

export function TrainAsksPanel({ showTrain, data, trainAsks, jiraBaseUrl, train, sections }) {
  if (!showTrain || !data) return null;
  return (
    <div
      role="tabpanel"
      id="dv-panel-train_asks"
      aria-labelledby="dv-tab-train_asks"
      className="dv-tab-panel"
    >
      <section className="dv-section">
        <h2>
          Asks we labeled on partner tickets
          {trainDisplayName(train) ? ` — ${trainDisplayName(train)}` : ''}
        </h2>
        <p className="dv-col-sub">
          Labels sit on the <strong>partner’s</strong> ticket for this release’s train
          {train.askLabelHint ? (
            <>
              {' '}
              (<code className="dv-code">{train.askLabelHint}</code>)
            </>
          ) : null}
          — not the same as a wishlist on our NDB project.
        </p>
        <div className="dv-meta" style={{ marginBottom: '0.35rem' }}>
          <Metric
            section={{ ...sections.trainLabels, count: trainAsks.length }}
            label="Partner tickets with an ask label"
          />
        </div>
        <div className="dv-col-body">
          {trainAsks.length === 0 ? (
            <p className="dv-empty">No ask labels found on partner tickets for this train.</p>
          ) : (
            trainAsks.map((iss) => (
              <TicketChip
                key={iss.key}
                issue={iss}
                jiraBaseUrl={jiraBaseUrl}
                showAskFlags={false}
              />
            ))
          )}
        </div>
      </section>
    </div>
  );
}

export function PartnershipPanel({ showPartnership, data, companions, jiraBaseUrl, selectedRelease }) {
  if (!showPartnership || !data) return null;
  return (
    <div
      role="tabpanel"
      id="dv-panel-partnership"
      aria-labelledby="dv-tab-partnership"
      className="dv-tab-panel"
    >
      <section className="dv-section">
        <h2>Shared project delivery (Partnership)</h2>
        <p className="dv-col-sub">
          Multiple teams delivering as <strong>one project</strong> under a FEAT / Initiative →
          Epic hierarchy — not a blocks/blocked-by Dependency link. Roots come from{' '}
          <code className="dv-code">companionRoots</code> in dependency view config (real FEAT /
          Initiative keys only).
        </p>
        {!companions.length ? (
          <p className="dv-empty">
            No partnership roots configured for {selectedRelease || 'this release'}. Add real
            FEAT / Initiative keys to <code className="dv-code">companionRoots</code> when a
            shared-delivery project should appear here — do not use placeholder tickets.
          </p>
        ) : (
          companions.map((c) => (
            <details key={c.rootKey} open>
              <summary>
                {c.label || c.rootKey}{' '}
                <span className="dv-meta">
                  external work {c.external?.count ?? 0} · full hierarchy{' '}
                  {c.hierarchy?.count ?? 0}
                </span>
                {c.external?.jiraUrl ? (
                  <>
                    {' · '}
                    <a
                      href={c.external.jiraUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={c.external.jql || ''}
                    >
                      JIRA
                    </a>
                  </>
                ) : null}
              </summary>
              <div className="dv-col-body">
                {(c.external?.issues || []).slice(0, 20).map((iss) => (
                  <TicketChip
                    key={iss.key}
                    issue={iss}
                    jiraBaseUrl={jiraBaseUrl}
                    showAskFlags={false}
                  />
                ))}
              </div>
            </details>
          ))
        )}
      </section>
    </div>
  );
}
