# Quality Loop Journal — JQL Clubbing Weave (ephemeral)

## FY27-Q2 FY27 investigation
- Old JQL: 4-way OR with dates inside each branch → JIRA AND>OR precedence drops tickets (215 vs 386)
- Clubbed: `(SF>=1 AND issuetype in (Bug, Improvement)) AND created >= "2026-11-01" AND <= "2027-01-31"` → correct
- TopUnion similarly: add `AND (TopCriteria)` once, not per-issuetype

## CY 2026 pagination
- safeSumField with maxIssues 5000 truncated large year to 500; paginated GET /search fixes to 200

## Invariants
- Never invent baseQuery; derive from kpiConfig
- wrapBase always outer parens before AND dates
- Club where A OR NOT A
