/** Sub-tabs — one slice at a time (no stacked “everything”). */
export const TABS = [
  {
    id: 'i_wait',
    label: 'We wait on them',
    hint: 'Our projects blocked by partners (is blocked by)',
  },
  {
    id: 'they_wait',
    label: 'They wait on us',
    hint: 'Outside-NDB partners blocked by us — Peer NDB pairs are under We wait',
  },
  {
    id: 'hygiene',
    label: 'What to fix',
    hint: 'Missing labels / links / commit hygiene',
  },
  {
    id: 'wishlist',
    label: 'Wishlist',
    hint: 'Projects we wish into this NDB release',
  },
  {
    id: 'train_asks',
    label: 'Train asks',
    hint: 'Ask labels on partner tickets',
  },
  {
    id: 'early_calls',
    label: 'Early calls',
    hint: 'Upcoming planned trains before CC/EC (label-based asks + wishlist)',
  },
  {
    id: 'partnership',
    label: 'Partnership',
    hint: 'Shared FEAT → Epic delivery roots (configured in companionRoots)',
  },
];

export function trainDisplayName(train) {
  if (!train) return null;
  return train.displayName || train.train || null;
}

export function trainStatusLabel(train) {
  if (!train) return null;
  return train.statusLabel || train.status || null;
}

/**
 * EW scope under wait tabs.
 * They wait: Outside NDB + FYI only — Peer NDB↔Peer NDB lives under We wait.
 */
export const EW_SCOPES_WE = [
  {
    id: 'outside',
    label: 'Outside NDB',
    hint: 'global-ew + nutanix-ew (partners outside NDB)',
    spans: ['global_ew', 'nutanix_ew'],
  },
  {
    id: 'ndb_peer',
    label: 'Peer NDB',
    hint: 'ndb-ew — peer NDB teams (still NDB). Shown only under We wait on them.',
    spans: ['ndb_ew'],
  },
  {
    id: 'fyi',
    label: 'FYI / unparked',
    hint: 'No EW label — awareness only, not matrix Dependency',
    spans: ['team_internal'],
  },
];

export const EW_SCOPES_THEY = [
  {
    id: 'outside',
    label: 'Outside NDB',
    hint: 'Partners outside NDB waiting on our tickets (global-ew + nutanix-ew)',
    spans: ['global_ew', 'nutanix_ew'],
  },
  {
    id: 'fyi',
    label: 'FYI / unparked',
    hint: 'Unlabeled partner tickets waiting on us',
    spans: ['team_internal'],
  },
];
