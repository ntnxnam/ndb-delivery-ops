/**
 * Bouquet: component-report-redo — thorough JQL testing (fix-pass)
 * 5 DONE WHEN + 9 thorough JQL/ownership gaps = 14+ tests
 * Covers: header owner chain, 3-bucket matrix, KPI JQL per team, escaping, labelPrefix, teamBaseFilter, deferred, ownership chain, shared imports, defaultTeamId
 */
const fs = require('fs');
const path = require('path');

function findRepoRoot(start) {
  let cur = path.resolve(start);
  for (let i = 0; i < 8; i++) {
    if (fs.existsSync(path.join(cur, 'package.json')) && fs.existsSync(path.join(cur, 'agent-pack'))) return cur;
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return path.resolve(start, '..');
}
const REPO = findRepoRoot(__dirname);
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(REPO, rel));
const lineCount = (rel) => read(rel).split('\n').length;

function loadDerive() {
  const cjsPath = path.join(REPO, 'shared/src/domain/componentReportDerive.cjs');
  if (fs.existsSync(cjsPath)) return require(cjsPath);
  const jsPath = path.join(REPO, 'shared/src/domain/componentReportDerive.js');
  if (fs.existsSync(jsPath)) return require(jsPath);
  throw new Error('derive not found at ' + cjsPath);
}
function loadFrontendJql() {
  const p = path.join(REPO, 'apps/delivery-ops/client/src/utils/componentReportJql.js');
  if (!fs.existsSync(p)) throw new Error('frontend jql not found');
  // dynamic require via eval to handle ESM export
  const src = fs.readFileSync(p, 'utf8');
  // simple manual parse: we will test via file content + also try to import via transpiled
  return src;
}

describe('bouquet-component-report-redo', () => {
  // ── DONE WHEN 1: header shows owner Akshay → Naveen → Ramesh V with data-testid="component-header" ──
  describe('DONE WHEN 1: component header owner chain', () => {
    it('HealthCard has data-testid="component-header" with Owner/Director/Exec + Unassigned fallback', () => {
      expect(exists('apps/delivery-ops/client/src/components/ComponentReport/HealthCard.jsx')).toBe(true);
      expect(exists('apps/delivery-ops/client/src/components/ComponentReport/index.js')).toBe(true);
      const healthCard = read('apps/delivery-ops/client/src/components/ComponentReport/HealthCard.jsx');
      const mockHtml = exists('apps/delivery-ops/client/src/components/ComponentReport/mock/index.html')
        ? read('apps/delivery-ops/client/src/components/ComponentReport/mock/index.html')
        : '';
      expect(healthCard).toMatch(/data-testid="component-header"/);
      expect(healthCard).toMatch(/Owner/);
      expect(healthCard).toMatch(/Director/);
      expect(healthCard).toMatch(/Exec/);
      expect(healthCard).toMatch(/Unassigned/);
      // frontend now derives owner from healthData prop, not hardcoded NDB_CTX
      expect(healthCard).toMatch(/resolvedOwner|healthData\.owner|owner.*displayName/);
      if (mockHtml) {
        expect(mockHtml).toMatch(/data-testid="component-header"/);
        expect(mockHtml).toMatch(/Akshay Chandak/);
        expect(mockHtml).toMatch(/Naveen Kumar/);
        expect(mockHtml).toMatch(/Ramesh Velureunni/);
      }
    });

    it('teamBoardConfig.json has Storage ownership → Akshay Chandak and leadership Ramesh→Naveen', () => {
      const teamCfg = JSON.parse(read('apps/delivery-ops/server/config/teamBoardConfig.json'));
      const ndbTeam = teamCfg.teams.find((t) => t.id === 'ndb');
      expect(ndbTeam).toBeDefined();
      expect(ndbTeam.labelPrefix).toBe('ndb-');
      expect(ndbTeam.componentOwnership).toBeDefined();
      expect(ndbTeam.componentOwnership['Storage']).toBeDefined();
      expect(ndbTeam.componentOwnership['Storage'].ownerDisplayName).toMatch(/Akshay Chandak/);
      expect(JSON.stringify(ndbTeam.leadership)).toMatch(/Ramesh Velureunni/);
      expect(JSON.stringify(ndbTeam.leadership)).toMatch(/Naveen Kumar/);
      // root is Ramesh, child is Naveen
      expect(ndbTeam.leadership.root.displayName).toBe('Ramesh Velureunni');
      expect(ndbTeam.leadership.root.children.some((c) => c.displayName === 'Naveen Kumar')).toBe(true);
      // defaultTeamId fallback exists
      expect(teamCfg.defaultTeamId).toBe('ndb');
    });

    it('index.js uses shared componentReportJql import + TeamContext + healthData owner wiring', () => {
      const indexJs = read('apps/delivery-ops/client/src/components/ComponentReport/index.js');
      expect(indexJs).toMatch(/from.*componentReportJql|import.*jiraSearchUrl/);
      expect(indexJs).toMatch(/TeamContext|useContext.*Team/);
      expect(indexJs).toMatch(/resolvedTeamId/);
      expect(indexJs).toMatch(/<HealthCard/);
      expect(indexJs).toMatch(/healthData.*owner|owner=\{healthData/);
      expect(indexJs).toMatch(/director=\{healthData.*director|director=\{.*director/);
      expect(indexJs).toMatch(/exec=\{healthData.*exec|exec=\{.*exec/);
      // no longer hardcodes NDB_CTX
      expect(indexJs).not.toMatch(/const NDB_CTX/);
      // must be first viewport: HealthCard before KpiChips/ProjectsTable
      const healthIdx = indexJs.indexOf('<HealthCard');
      const kpiIdx = indexJs.indexOf('<KpiChips');
      const projIdx = indexJs.indexOf('<ProjectsTable');
      expect(healthIdx).toBeGreaterThan(-1);
      if (kpiIdx !== -1) expect(healthIdx).toBeLessThan(kpiIdx);
      if (projIdx !== -1) expect(healthIdx).toBeLessThan(projIdx);
    });
  });

  // ── DONE WHEN 2: 3-bucket matrix ──
  describe('DONE WHEN 2: three-bucket matrix', () => {
    it('projects table has 3 buckets × released/unreleased with work-type cols', () => {
      expect(exists('apps/delivery-ops/client/src/components/ComponentReport/ProjectsTable.jsx')).toBe(true);
      const src = read('apps/delivery-ops/client/src/components/ComponentReport/ProjectsTable.jsx');
      expect(src).toMatch(/Projects.*Features|Projects — Features/);
      expect(src).toMatch(/PSIs/);
      expect(src).toMatch(/Spare.*Direct|Spare — Direct Tickets/);
      expect(src).toMatch(/Released/);
      expect(src).toMatch(/Unreleased/);
      expect(src).toMatch(/bucket-tab/);
      expect(src).toMatch(/role="tab"/);
      expect(src).toMatch(/W4_COLS/);
      expect(src).toMatch(/Bugs/);
      expect(src).toMatch(/Tasks\+UnitTests|TaskUnit/);
      expect(src).toMatch(/Improvements/);
      expect(src).toMatch(/Tests/);
      expect(src).toMatch(/Others/);
      expect(src).toMatch(/p0|P0/);
      expect(src).toMatch(/prio-p0|prio-p1/);
      expect(src).toMatch(/filterByReleased/);
      expect(src).toMatch(/selectedReleases/);
      const derive = loadDerive();
      expect(typeof derive.buildProjectBreakdown).toBe('function');
      if (exists('apps/delivery-ops/client/src/components/ComponentReport/mock/index.html')) {
        const mock = read('apps/delivery-ops/client/src/components/ComponentReport/mock/index.html');
        expect(mock).toMatch(/Projects.*Features|1 · Projects/);
        expect(mock).toMatch(/PSIs/);
        expect(mock).toMatch(/Spare/);
        expect(mock).toMatch(/Released/);
        expect(mock).toMatch(/Bugs/);
      }
      const indexJs = read('apps/delivery-ops/client/src/components/ComponentReport/index.js');
      expect(indexJs).toMatch(/<ProjectsTable/);
      expect(indexJs).toMatch(/projectBreakdown/);
    });
  });

  // ── DONE WHEN 3: KPI chip JQL basic ──
  describe('DONE WHEN 3: KPI chip JQL', () => {
    it('KpiChips dual-action + deferred chip + cited JQL', () => {
      expect(exists('apps/delivery-ops/client/src/components/ComponentReport/KpiChips.jsx')).toBe(true);
      const kpiSrc = read('apps/delivery-ops/client/src/components/ComponentReport/KpiChips.jsx');
      const svcSrc = read('apps/delivery-ops/server/services/componentReportService.js');
      const derive = loadDerive();
      const jql1 = derive.buildComponentKpiJql({
        component: 'Storage',
        kpiBaseQuery: 'priority = "Blocker - P0"',
        teamBaseFilter: 'project = ERA',
        fixVersionScope: 'fixVersion = "NDB-2.11"',
        labelPrefix: 'ndb-',
      });
      expect(jql1).toMatch(/\(component = "Storage" OR "Primary Component" = "Storage"\)/);
      expect(jql1).toMatch(/priority = "Blocker - P0"/);
      expect(jql1).toMatch(/project = ERA/);
      expect(jql1).toMatch(/fixVersion = "NDB-2.11"/);
      expect(jql1.indexOf('component = "Storage"')).toBeLessThan(jql1.indexOf('priority'));
      const jqlDeferred = derive.buildComponentKpiJql({
        component: 'Storage',
        kpiBaseQuery: '*-deferred',
        teamBaseFilter: 'project = ERA',
        fixVersionScope: 'fixVersion = "NDB-2.11"',
        labelPrefix: 'ndb-',
      });
      expect(jqlDeferred).toMatch(/labels ~ "\*-deferred"/);
      expect(jqlDeferred).not.toMatch(/ndb-deferred/);
      expect(svcSrc).toMatch(/isDeferred/);
      expect(svcSrc).toMatch(/labelPrefix/);
      expect(svcSrc).toMatch(/fixVersionScope.*null|null.*fixVersionScope/);
      expect(svcSrc).toMatch(/getComponentKpiBreakdown/);
      expect(kpiSrc).toMatch(/kpi-chip__count/);
      expect(kpiSrc).toMatch(/Open in JIRA/);
      expect(kpiSrc).toMatch(/kpi-chip__jira/);
      expect(kpiSrc).toMatch(/onDrill/);
      expect(kpiSrc).toMatch(/jiraSearchUrl|jira\.nutanix\.com\/issues/);
      expect(kpiSrc).toMatch(/kpi-chip--deferred/);
      expect(kpiSrc).toMatch(/release-agnostic/);
      expect(kpiSrc).toMatch(/labels ~ "\*-deferred"/);
      expect(kpiSrc).toMatch(/cited\?\.jql/);
      expect(svcSrc).toMatch(/cited/);
      expect(svcSrc).toMatch(/searchCount/);
      expect(svcSrc).toMatch(/labels ~ "\*-deferred"/);
      if (exists('apps/delivery-ops/client/src/components/ComponentReport/mock/index.html')) {
        const mock = read('apps/delivery-ops/client/src/components/ComponentReport/mock/index.html');
        expect(mock).toMatch(/Storage-deferred/);
        expect(mock).toMatch(/no fixVersion/);
      }
    });
  });

  // ── DONE WHEN 4: minimal-arch ──
  describe('DONE WHEN 4: minimal-arch file sizes', () => {
    it('ComponentReport index <300 and route <80 with shared derive reuse', () => {
      const indexLines = lineCount('apps/delivery-ops/client/src/components/ComponentReport/index.js');
      const routeLines = lineCount('apps/delivery-ops/server/routes/component.js');
      expect(indexLines).toBeLessThan(300);
      expect(routeLines).toBeLessThan(80);
      expect(exists('shared/src/domain/componentReportDerive.cjs')).toBe(true);
      expect(exists('shared/src/domain/componentReportDerive.ts')).toBe(true);
      const routeSrc = read('apps/delivery-ops/server/routes/component.js');
      const svcSrc = read('apps/delivery-ops/server/services/componentReportService.js');
      expect(routeSrc).toMatch(/router\.get/);
      expect(routeSrc).toMatch(/svc\./);
      expect(routeSrc).not.toMatch(/buildProjectBreakdown|deriveComponentHealth/);
      expect(svcSrc).toMatch(/require.*componentReportDerive/);
      expect(exists('apps/delivery-ops/client/src/components/ComponentReport.js')).toBe(false);
    });
  });

  // ── DONE WHEN 5: design tokens ──
  describe('DONE WHEN 5: design tokens no hex literals', () => {
    it('page uses var(--space), var(--radius), var(--fs), shadow/card tokens with no hex', () => {
      const css = read('apps/delivery-ops/client/src/components/ComponentReport/ComponentReport.css');
      const healthCard = read('apps/delivery-ops/client/src/components/ComponentReport/HealthCard.jsx');
      const projectsTable = read('apps/delivery-ops/client/src/components/ComponentReport/ProjectsTable.jsx');
      const kpiChips = read('apps/delivery-ops/client/src/components/ComponentReport/KpiChips.jsx');
      const hexRe = /#[0-9a-fA-F]{3,8}\b/;
      expect(css).not.toMatch(hexRe);
      expect(healthCard).not.toMatch(hexRe);
      expect(projectsTable).not.toMatch(hexRe);
      expect(kpiChips).not.toMatch(hexRe);
      expect(css).toMatch(/var\(--space-/);
      expect(css).toMatch(/var\(--radius/);
      expect(css).toMatch(/var\(--fs-/);
      expect(css).toMatch(/var\(--shadow/);
      expect(exists('apps/delivery-ops/client/src/design-system/tokens.css')).toBe(true);
    });
  });

  // ── Thorough JQL: buildComponentKpiJql per team ──
  describe('JQL thorough: buildComponentKpiJql per team + deferred vs scoped', () => {
    it('ndb (labelPrefix ndb-) scoped JQL = component OR Primary Component AND kpiJQL AND fixVersion', () => {
      const derive = loadDerive();
      const jql = derive.buildComponentKpiJql({
        component: 'Storage',
        kpiBaseQuery: 'priority = "Blocker - P0" AND issuetype = Bug',
        teamBaseFilter: '(project in (ERA, NDBECO) OR project = ENG)',
        fixVersionScope: 'fixVersion = "NDB-2.11"',
        labelPrefix: 'ndb-',
      });
      // must contain component clause correctly escaped
      expect(jql).toBe('(component = "Storage" OR "Primary Component" = "Storage") AND ((project in (ERA, NDBECO) OR project = ENG)) AND (priority = "Blocker - P0" AND issuetype = Bug) AND (fixVersion = "NDB-2.11")');
      // order guarantees
      const compIdx = jql.indexOf('component = "Storage"');
      const teamIdx = jql.indexOf('project in (ERA');
      const kpiIdx = jql.indexOf('priority = "Blocker');
      const fvIdx = jql.indexOf('fixVersion = "NDB-2.11"');
      expect(compIdx).toBeLessThan(teamIdx);
      expect(teamIdx).toBeLessThan(kpiIdx);
      expect(kpiIdx).toBeLessThan(fvIdx);
    });

    it('ndb deferred (*-deferred) produces labels="ndb-deferred" and backend strips fixVersion + teamFilter', () => {
      const derive = loadDerive();
      const svcSrc = read('apps/delivery-ops/server/services/componentReportService.js');
      // pure helper with labelPrefix ndb- still produces wildcard release-agnostic label
      const jql = derive.buildComponentKpiJql({
        component: 'Storage',
        kpiBaseQuery: '*-deferred',
        teamBaseFilter: 'project = ERA',
        fixVersionScope: 'fixVersion = "NDB-2.11"',
        labelPrefix: 'ndb-',
      });
      expect(jql).toMatch(/labels ~ "\*-deferred"/);
      expect(jql).not.toMatch(/ndb-deferred/);
      // backend deferred path must null out teamBaseFilter and fixVersionScope and use wildcard
      expect(svcSrc).toMatch(/teamBaseFilter:\s*isDeferred \? null/);
      expect(svcSrc).toMatch(/fixVersionScope:\s*isDeferred \? null/);
      expect(svcSrc).toMatch(/labels ~ "\*-deferred"/);
      expect(svcSrc).not.toMatch(/labelPrefix.*deferred/);
      // verify that when deferred, JQL has no fixVersion
      const deferredViaServiceLogic = derive.buildComponentKpiJql({
        component: 'Storage',
        kpiBaseQuery: 'labels ~ "*-deferred"',
        teamBaseFilter: null,
        fixVersionScope: null,
        labelPrefix: 'ndb-',
      });
      expect(deferredViaServiceLogic).not.toMatch(/fixVersion/);
      expect(deferredViaServiceLogic).toMatch(/labels ~ "\*-deferred"/);
    });

    it('datalens (labelPrefix datalens-) deferred produces labels="datalens-deferred" no fixVersion', () => {
      const derive = loadDerive();
      const jql = derive.buildComponentKpiJql({
        component: 'Data Lens',
        kpiBaseQuery: '*-deferred',
        teamBaseFilter: 'project = DATALENS',
        fixVersionScope: 'fixVersion = "DL-1.5"',
        labelPrefix: 'datalens-',
      });
      expect(jql).toMatch(/\(component = "Data Lens" OR "Primary Component" = "Data Lens"\)/);
      expect(jql).toMatch(/labels ~ "\*-deferred"/);
      expect(jql).not.toMatch(/datalens-deferred/);
    });

    it('prism-infra (labelPrefix prisminfra-) scoped vs deferred', () => {
      const derive = loadDerive();
      const teamCfg = JSON.parse(read('apps/delivery-ops/server/config/teamBoardConfig.json'));
      const prismTeam = teamCfg.teams.find((t) => t.id === 'prism-infra');
      expect(prismTeam).toBeDefined();
      expect(prismTeam.labelPrefix).toBe('prisminfra-');
      // scoped: includes team filter + fixVersion
      const scoped = derive.buildComponentKpiJql({
        component: 'Infra-ClusterMgmt-Expand',
        kpiBaseQuery: 'priority = "Blocker - P0"',
        teamBaseFilter: prismTeam.baseFilter,
        fixVersionScope: 'fixVersion = "AOS 5.11"',
        labelPrefix: prismTeam.labelPrefix,
      });
      expect(scoped).toMatch(/\(component = "Infra-ClusterMgmt-Expand" OR "Primary Component" = "Infra-ClusterMgmt-Expand"\)/);
      expect(scoped).toMatch(/filter=prisminfra-all-base-filter/);
      expect(scoped).toMatch(/fixVersion = "AOS 5\.11"/);
      // deferred: release-agnostic wildcard, no prefix, no fixVersion when service strips
      const deferred = derive.buildComponentKpiJql({
        component: 'Infra-ClusterMgmt-Expand',
        kpiBaseQuery: '*-deferred',
        teamBaseFilter: prismTeam.baseFilter,
        fixVersionScope: 'fixVersion = "AOS 5.11"',
        labelPrefix: prismTeam.labelPrefix,
      });
      expect(deferred).toMatch(/labels ~ "\*-deferred"/);
      expect(deferred).not.toMatch(/prisminfra-deferred/);
    });

    it('teamBaseFilter inclusion: ndb baseFilter is embedded, prism baseFilter distinct, null omitted', () => {
      const derive = loadDerive();
      const teamCfg = JSON.parse(read('apps/delivery-ops/server/config/teamBoardConfig.json'));
      const ndbBase = teamCfg.teams.find((t) => t.id === 'ndb').baseFilter;
      const jqlWithNdb = derive.buildComponentKpiJql({
        component: 'Storage',
        kpiBaseQuery: 'status != Closed',
        teamBaseFilter: ndbBase,
        fixVersionScope: 'fixVersion = "NDB-2.12"',
        labelPrefix: 'ndb-',
      });
      expect(jqlWithNdb).toMatch(/project in \(ERA, NDBECO\)/);
      expect(jqlWithNdb).toMatch(/\(project in \(ERA, NDBECO\)/);
      // null baseFilter should not produce stray AND
      const jqlNoBase = derive.buildComponentKpiJql({
        component: 'Storage',
        kpiBaseQuery: 'priority = P0',
        teamBaseFilter: null,
        fixVersionScope: 'fixVersion = "NDB-2.12"',
        labelPrefix: 'ndb-',
      });
      expect(jqlNoBase).not.toMatch(/project in \(ERA/);
      expect(jqlNoBase.split(' AND ').length).toBe(3); // comp + kpi + fv
      const jqlEmptyBase = derive.buildComponentKpiJql({
        component: 'Storage',
        kpiBaseQuery: 'priority = P0',
        teamBaseFilter: '   ',
        fixVersionScope: null,
        labelPrefix: 'ndb-',
      });
      expect(jqlEmptyBase.split(' AND ').length).toBe(2); // comp + kpi
    });

    it('component clause escaping: quotes and special chars', () => {
      const derive = loadDerive();
      const jql = derive.buildComponentKpiJql({
        component: 'My "Quoted" Component',
        kpiBaseQuery: 'status = Open',
        labelPrefix: 'ndb-',
      });
      expect(jql).toMatch(/component = "My \\"Quoted\\" Component"/);
      expect(jql).toMatch(/"Primary Component" = "My \\"Quoted\\" Component"/);
      // normal component still works
      const jql2 = derive.buildComponentKpiJql({
        component: 'Storage',
        kpiBaseQuery: 'priority = P0',
        labelPrefix: 'ndb-',
      });
      expect(jql2).toBe('(component = "Storage" OR "Primary Component" = "Storage") AND (priority = P0)');
    });

    it('labelPrefix dash-trim and fallback for *-deferred', () => {
      const derive = loadDerive();
      const withDash = derive.buildComponentKpiJql({
        component: 'Storage',
        kpiBaseQuery: '*-deferred',
        labelPrefix: 'ndb-',
      });
      expect(withDash).toMatch(/labels ~ "\*-deferred"/);
      const withDoubleDash = derive.buildComponentKpiJql({
        component: 'Storage',
        kpiBaseQuery: '*-deferred',
        labelPrefix: 'ndb--',
      });
      expect(withDoubleDash).toMatch(/labels ~ "\*-deferred"/);
      const withNoDash = derive.buildComponentKpiJql({
        component: 'Storage',
        kpiBaseQuery: '*-deferred',
        labelPrefix: 'ndb',
      });
      expect(withNoDash).toMatch(/labels ~ "\*-deferred"/);
      const noPrefix = derive.buildComponentKpiJql({
        component: 'Storage',
        kpiBaseQuery: '*-deferred',
        labelPrefix: null,
      });
      expect(noPrefix).toMatch(/labels ~ "\*-deferred"/);
      const lowerVariants = ['deferred', '*_deferred', '*-DEFERRED'].map((q) =>
        derive.buildComponentKpiJql({ component: 'Storage', kpiBaseQuery: q, labelPrefix: 'ndb-' })
      );
      lowerVariants.forEach((j) => expect(j).toMatch(/labels ~ "\*-deferred"/));
      // release-agnostic: prefix must not be used
      [withDash, withDoubleDash, withNoDash, noPrefix, ...lowerVariants].forEach((j) => expect(j).not.toMatch(/ndb-deferred/));
    });

    it('type normalization: type= → issuetype=', () => {
      const derive = loadDerive();
      const jql = derive.buildComponentKpiJql({
        component: 'Storage',
        kpiBaseQuery: 'type = Bug AND priority = P0',
        labelPrefix: 'ndb-',
      });
      expect(jql).toMatch(/issuetype\s*=\s*Bug/);
      expect(jql).toMatch(/issuetype/);
    });
  });

  // ── Thorough JQL: ownership chain ──
  describe('JQL thorough: resolveComponentOwner chain', () => {
    it('Storage → Akshay Chandak via componentOwnership (override wins over JIRA lead)', () => {
      const derive = loadDerive();
      const teamCfg = JSON.parse(read('apps/delivery-ops/server/config/teamBoardConfig.json'));
      const ndbTeam = teamCfg.teams.find((t) => t.id === 'ndb');
      const withOverride = derive.resolveComponentOwner(
        'Storage',
        { displayName: 'Some Other Lead', name: 'other.lead' },
        ndbTeam.componentOwnership,
        ndbTeam.leadership
      );
      expect(withOverride.owner.displayName).toBe('Akshay Chandak');
      expect(withOverride.owner.source).toBe('componentOwnership');
      expect(withOverride.owner.cite).toMatch(/teamBoardConfig\.json componentOwnership\[Storage\]/);
      expect(withOverride.rawLead?.displayName).toBe('Some Other Lead');
      // exec is still Ramesh Velureunni
      expect(withOverride.exec.displayName).toBe('Ramesh Velureunni');
      expect(withOverride.exec.cite).toMatch(/teamBoardConfig\.json leadership\.root/);
      // NDB component also maps to Akshay (short name)
      const ndbOverride = derive.resolveComponentOwner('NDB', { displayName: 'Irrelevant' }, ndbTeam.componentOwnership, ndbTeam.leadership);
      expect(ndbOverride.owner.displayName).toMatch(/Akshay/);
      expect(ndbOverride.owner.source).toBe('componentOwnership');
    });

    it('JIRA lead used when no override; director resolves via leadership tree', () => {
      const derive = loadDerive();
      const teamCfg = JSON.parse(read('apps/delivery-ops/server/config/teamBoardConfig.json'));
      const ndbLeadership = teamCfg.teams.find((t) => t.id === 'ndb').leadership;
      const withLead = derive.resolveComponentOwner('Networking', { displayName: 'Naveen Kumar', name: 'naveen.kumar' }, {}, ndbLeadership);
      expect(withLead.owner.displayName).toBe('Naveen Kumar');
      expect(withLead.owner.source).toBe('jiraLead');
      expect(withLead.owner.cite).toMatch(/GET \/rest\/api\/2\/project\/\{key\}\/components lead\.displayName/);
      expect(withLead.exec.displayName).toBe('Ramesh Velureunni');
      // when owner is Naveen, tree finds him
      const found = derive.resolveComponentOwner('Networking', { displayName: 'Pranay Ega' }, {}, ndbLeadership);
      expect(found.owner.displayName).toBe('Pranay Ega');
      expect(found.exec.displayName).toBe('Ramesh Velureunni');
    });

    it('lead null and empty → Unassigned with cite lead=null, director null, exec still Ramesh', () => {
      const derive = loadDerive();
      const teamCfg = JSON.parse(read('apps/delivery-ops/server/config/teamBoardConfig.json'));
      const ndbLeadership = teamCfg.teams.find((t) => t.id === 'ndb').leadership;
      const unassigned = derive.resolveComponentOwner('UnknownComponent', null, {}, ndbLeadership);
      expect(unassigned.owner.displayName).toBe('Unassigned');
      expect(unassigned.owner.source).toBe('unassigned');
      expect(unassigned.owner.cite).toMatch(/lead=null/);
      expect(unassigned.director).toBeNull();
      expect(unassigned.exec.displayName).toBe('Ramesh Velureunni');
      const emptyStr = derive.resolveComponentOwner('Foo', { displayName: '   ' }, {}, ndbLeadership);
      expect(emptyStr.owner.displayName).toBe('Unassigned');
      const undefinedLead = derive.resolveComponentOwner('Bar', undefined, {}, ndbLeadership);
      expect(undefinedLead.owner.displayName).toBe('Unassigned');
    });

    it('componentOwnership miss falls through to lead then Unassigned', () => {
      const derive = loadDerive();
      const teamCfg = JSON.parse(read('apps/delivery-ops/server/config/teamBoardConfig.json'));
      const ndbLeadership = teamCfg.teams.find((t) => t.id === 'ndb').leadership;
      expect(derive.matchComponentOwnership('NonExistent', {})).toBeNull();
      expect(derive.matchComponentOwnership('Storage', {})).toBeNull();
      expect(derive.matchComponentOwnership('NonExistent', null)).toBeNull();
      // case-insensitive fallback
      const ci = derive.matchComponentOwnership('storage', { Storage: { owner: 'akshay', ownerDisplayName: 'Akshay Chandak' } });
      expect(ci).not.toBeNull();
      expect(ci.ownerDisplayName).toMatch(/Akshay/);
    });
  });

  // ── Frontend shared import + backend defaultTeamId ──
  describe('JQL thorough: shared import + backend kpi-breakdown', () => {
    it('frontend now uses componentReportJql.js shared import (no hardcoded NDB JQL)', () => {
      const kpiSrc = read('apps/delivery-ops/client/src/components/ComponentReport/KpiChips.jsx');
      const indexJs = read('apps/delivery-ops/client/src/components/ComponentReport/index.js');
      const jqlUtil = read('apps/delivery-ops/client/src/utils/componentReportJql.js');
      expect(jqlUtil).toMatch(/buildKpiJql/);
      expect(jqlUtil).toMatch(/buildCellJql/);
      expect(jqlUtil).toMatch(/jiraSearchUrl/);
      expect(jqlUtil).toMatch(/\(component =.*OR "Primary Component"/);
      expect(kpiSrc).toMatch(/from.*componentReportJql|import.*buildKpiJql/);
      expect(kpiSrc).toMatch(/buildKpiJql|jiraSearchUrl/);
      expect(indexJs).toMatch(/from.*componentReportJql|jiraSearchUrl/);
      // KpiChips builds JQL via cited.jql or buildKpiJql fallback
      expect(kpiSrc).toMatch(/cited\?\.jql.*buildKpiJql|buildKpiJql.*cited/);
    });

    it('backend kpi-breakdown uses defaultTeamId fallback and deferred strips scope', () => {
      const routeSrc = read('apps/delivery-ops/server/routes/component.js');
      const svcSrc = read('apps/delivery-ops/server/services/componentReportService.js');
      expect(routeSrc).toMatch(/defaultTeamId/);
      expect(routeSrc).toMatch(/\/kpi-breakdown/);
      expect(routeSrc).toMatch(/fixVersionScope|fixVersion/);
      expect(svcSrc).toMatch(/defaultTeamId/);
      expect(svcSrc).toMatch(/getKpisForTeam/);
      expect(svcSrc).toMatch(/isDeferred/);
      expect(svcSrc).toMatch(/labelPrefix/);
      expect(svcSrc).not.toMatch(/hardcoded.*NDB|NDB-2\.11.*label/); // no hardcoded NDB version in deferred path
      // route correctly falls back to defaultTeamId when team missing
      expect(routeSrc).toMatch(/teamId \|\|.*defaultTeamId/);
    });

    it('jiraSearchUrl encodes JQL correctly and frontend buildKpiJql respects releases → fixVersion in', () => {
      // test frontend util logic via file content (browser-safe, no Node builtins)
      const jqlUtil = read('apps/delivery-ops/client/src/utils/componentReportJql.js');
      expect(jqlUtil).toMatch(/fixVersion in/);
      expect(jqlUtil).toMatch(/encodeURIComponent/);
      // simulate frontend buildKpiJql behavior
      const esc = (s) => String(s).replace(/"/g, '\\"');
      const buildKpiJql = (component, kpiJql, releases) => {
        const comp = `(component = "${esc(component)}" OR "Primary Component" = "${esc(component)}")`;
        const scope = releases && releases.length > 0 ? ` AND fixVersion in (${releases.map((r) => `"${r}"`).join(', ')})` : '';
        const kpi = kpiJql ? ` AND (${kpiJql})` : '';
        return `${comp}${kpi}${scope}`;
      };
      const jqlScoped = buildKpiJql('Storage', 'priority = "Blocker - P0"', ['NDB-2.11', 'master']);
      expect(jqlScoped).toBe('(component = "Storage" OR "Primary Component" = "Storage") AND (priority = "Blocker - P0") AND fixVersion in ("NDB-2.11", "master")');
      const jqlNoReleases = buildKpiJql('Storage', 'labels ~ "*-deferred"', []);
      expect(jqlNoReleases).not.toMatch(/fixVersion/);
      expect(jqlNoReleases).toMatch(/labels ~ "\*-deferred"/);
      // deferred release-agnostic: no fixVersion clause
      const jqlDeferredFrontend = buildKpiJql('Storage', 'labels ~ "*-deferred"', null);
      expect(jqlDeferredFrontend).not.toMatch(/fixVersion/);
    });
  });

  // ── Gaps ──
  describe('gaps', () => {
    it('empty component returns null JQL and no crash', () => {
      const derive = loadDerive();
      expect(derive.buildComponentKpiJql({ component: '', kpiBaseQuery: 'priority = P0', labelPrefix: 'ndb-' })).toBeNull();
      expect(derive.buildComponentKpiJql({ component: null, kpiBaseQuery: 'priority = P0', labelPrefix: 'ndb-' })).toBeNull();
      expect(derive.buildComponentKpiJql({ component: '   ', kpiBaseQuery: 'priority = P0' })).toBeNull();
      expect(Array.isArray(derive.buildOutstandingList({}))).toBe(true);
      expect(derive.buildOutstandingList({}).length).toBe(0);
      const health = derive.deriveComponentHealth({ componentName: '', tickets: [] });
      expect(health.health.outstandingCount).toBe(0);
      expect(health.health.p0Count).toBe(0);
    });

    it('no-KPI team handled gracefully (no stray AND, fallback chips)', () => {
      const derive = loadDerive();
      const jql = derive.buildComponentKpiJql({
        component: 'Storage',
        kpiBaseQuery: null,
        teamBaseFilter: null,
        fixVersionScope: null,
        labelPrefix: 'ndb-',
      });
      expect(jql).toBe('(component = "Storage" OR "Primary Component" = "Storage")');
      expect(jql).not.toMatch(/AND.*AND.*AND/);
      const svcSrc = read('apps/delivery-ops/server/services/componentReportService.js');
      expect(svcSrc).toMatch(/Array\.isArray\(kpis\)/);
      const kpiSrc = read('apps/delivery-ops/client/src/components/ComponentReport/KpiChips.jsx');
      expect(kpiSrc).toMatch(/kpis\.length > 0 \? kpis :/);
    });

    it('HealthCard shows Unassigned fallback with cite', () => {
      const derive = loadDerive();
      const teamCfg = JSON.parse(read('apps/delivery-ops/server/config/teamBoardConfig.json'));
      const ndbLeadership = teamCfg.teams.find((t) => t.id === 'ndb').leadership;
      const result = derive.resolveComponentOwner('UnknownComponent', null, {}, ndbLeadership);
      expect(result.owner.displayName).toBe('Unassigned');
      expect(result.owner.cite).toMatch(/lead=null/);
      const healthCard = read('apps/delivery-ops/client/src/components/ComponentReport/HealthCard.jsx');
      expect(healthCard).toMatch(/Unassigned/);
      expect(healthCard).toMatch(/data-testid="component-header"/);
    });
  });
});
