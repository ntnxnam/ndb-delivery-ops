import React from 'react';
import { PROCESS_STEPS } from './constants';

export function DeferralProcessStrip({ tab, onTabChange, stepCounts, stepWarn, stepExtra, release, data, loading }) {
  return (
    <section className="dwb__section" aria-label="Deferral process">
      <h2 className="dwb__section-title">Deferral process</h2>
      <div className="dwb__steps" role="tablist" aria-label="Deferral queues">
        {PROCESS_STEPS.map((s, i) => {
          const count = stepCounts[s.id];
          const active = tab === s.id;
          const warn = Boolean(stepWarn[s.id]);
          const hint = s.hint.replace('{release}', release || 'release');
          const disabled = !data;
          return (
            <React.Fragment key={s.id}>
              {s.branch ? <div className="dwb__steps-rule" aria-hidden="true" /> : null}
              {i > 0 && !s.branch ? (
                <span className="dwb__steps-arrow" aria-hidden="true">
                  →
                </span>
              ) : null}
              <button
                type="button"
                role="tab"
                aria-selected={active}
                disabled={disabled}
                className={`dwb__step${active ? ' dwb__step--active' : ''}${
                  warn ? ' dwb__step--warn' : ''
                }${s.branch ? ' dwb__step--branch' : ''}`}
                onClick={() => onTabChange(s.id)}
              >
                <span className="dwb__step-role">{s.role}</span>
                <span className="dwb__step-title">
                  <span className="dwb__step-num">{s.step}</span> {s.title}
                </span>
                <span className="dwb__step-count">
                  {count == null ? (loading ? '…' : '—') : count}
                  {stepExtra[s.id] ? (
                    <span className="dwb__muted"> · {stepExtra[s.id]}</span>
                  ) : null}
                </span>
                <span className="dwb__step-hint">{hint}</span>
              </button>
            </React.Fragment>
          );
        })}
      </div>
    </section>
  );
}
