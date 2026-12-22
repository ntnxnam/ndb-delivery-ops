export const EW_LANES = [
  { id: 'global_ew', title: 'Global EW', hint: 'global-ew', tone: 'global' },
  { id: 'nutanix_ew', title: 'Nutanix EW', hint: 'nutanix-ew · ENG/NCN/…', tone: 'nutanix' },
  { id: 'ndb_ew', title: 'Peer NDB', hint: 'ndb-ew · still NDB', tone: 'ndb' },
  { id: 'team_internal', title: 'Unparked / FYI', hint: 'no EW park', tone: 'fyi' },
];

export const MAX_DEPTH = 5;

export const EW_RANK = { global_ew: 3, nutanix_ew: 2, ndb_ew: 1, team_internal: 0 };
