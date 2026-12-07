# Technical Design Document

## 1. System Architecture

### 1.1 High-Level Architecture

The application follows a client-server architecture with clear separation between frontend and backend.

```mermaid
graph TB
    subgraph Client["Client (React.js)"]
        Browser[Browser]
        ReactApp[React Application]
        Components[Components]
    end
    
    subgraph Server["Server (Node.js/Express)"]
        ExpressServer[Express Server]
        Routes[Route Handlers]
        Services[Business Logic Services]
        Utils[Utility Functions]
    end
    
    subgraph External["External Services"]
        JIRA[JIRA API]
        Confluence[Confluence API]
        SMTP[SMTP Server]
    end
    
    subgraph Storage["Storage"]
        LocalStorage[Browser LocalStorage]
        ConfigFiles[JSON Config Files]
    end
    
    Browser --> ReactApp
    ReactApp --> Components
    Components --> ExpressServer
    ExpressServer --> Routes
    Routes --> Services
    Services --> Utils
    Services --> JIRA
    Services --> Confluence
    Services --> SMTP
    ReactApp --> LocalStorage
    Services --> ConfigFiles
```

### 1.2 Technology Stack

#### Frontend
- **Framework**: React.js 18+
- **Routing**: React Router v6
- **HTTP Client**: Axios
- **Rich Text Editor**: ReactQuill
- **Styling**: CSS Modules + Inline Styles
- **Build Tool**: Create React App

#### Backend
- **Runtime**: Node.js 14+
- **Framework**: Express.js
- **HTTP Client**: Axios
- **Email**: Nodemailer
- **PDF Generation**: Puppeteer (optional)
- **Security**: express-rate-limit, helmet

#### External APIs
- **JIRA API**: REST API v2
- **Confluence API**: REST API
- **SMTP**: Gmail/Corporate SMTP

### 1.2 Deployment Architecture

```mermaid
graph LR
    subgraph Production["Production Environment"]
        LoadBalancer[Load Balancer]
        Server1[Server Instance 1]
        Server2[Server Instance 2]
    end
    
    subgraph Development["Development Environment"]
        DevServer[Development Server]
    end
    
    subgraph Config["Configuration"]
        EnvVars[Environment Variables]
        FeatureFlags[Feature Flags]
    end
    
    LoadBalancer --> Server1
    LoadBalancer --> Server2
    DevServer --> Config
    Server1 --> Config
    Server2 --> Config
```

## 2. Component Architecture

### 2.1 Frontend Component Hierarchy

```mermaid
graph TD
    App[App.js]
    App --> AuthForm[AuthForm]
    App --> Layout[Layout]
    Layout --> EmailSender[EmailSender]
    Layout --> ReleaseVersionTab[ReleaseVersionTab]
    
    EmailSender --> ConfluenceExtractor[ConfluenceExtractor]
    EmailSender --> RichTextEditor[ReactQuill]
    
    ReleaseVersionTab --> VersionSelector[Version Selector]
    ReleaseVersionTab --> ItemTable[Item Table]
    ReleaseVersionTab --> GanttChart[Gantt Chart]
    ReleaseVersionTab --> EmailForm[Email Form]
    ReleaseVersionTab --> NotesEditor[Notes Editor]
    
    ItemTable --> TableRow[Table Row]
    GanttChart --> TimelineBar[Timeline Bar]
    GanttChart --> CodeCompleteBar[Code Complete Bar]
    GanttChart --> HistoricalMarkers[Historical Markers]
```

### 2.2 Backend Module Structure (CFD/CFI V2: `cfdcfiDashboardV2` + `cfdcfiConfigResolve` + `cfdcfiStacksService` serve `/cfdcfi` V2 with pills → heroes/health/breakdowns/boomerang/pulse; see [CFD/CFI feature](../pages/cfdcfi/feature.md) + [API](../api/cfdcfi.md))

### 2.2 Backend Module Structure

```mermaid
graph TD
    Server[index.js - Main Server]
    Server --> Routes[Routes]
    Server --> Middleware[Middleware]
    Server --> Services[Services]
    Server --> Utils[Utils]
    Server --> Config[Config Files]
    
    Routes --> JiraRoutes[JIRA Routes]
    Routes --> EmailRoutes[Email Routes]
    Routes --> ConfigRoutes[Config Routes]
    
    Middleware --> Auth[Authentication]
    Middleware --> Security[Security]
    Middleware --> Validation[Validation]
    
    Services --> JiraService[JIRA Service]
    Services --> EmailService[Email Service]
    Services --> UserService[User Service]
    
    Utils --> DateFormatter[Date Formatter]
    Utils --> EmailFormatter[Email Formatter]
    Utils --> Logger[Logger]
    Utils --> ErrorHandler[Error Handler]
```

## 3. Data Flow

### 3.1 Authentication Flow

```mermaid
sequenceDiagram
    participant User
    participant Frontend
    participant Backend
    participant JIRA
    
    User->>Frontend: Enter credentials
    Frontend->>Backend: POST /api/auth/validate-token
    Backend->>JIRA: GET /rest/api/2/myself
    JIRA-->>Backend: User info
    Backend-->>Frontend: Validation result
    Frontend->>Frontend: Store in localStorage
    Frontend-->>User: Redirect to main app
```

### 3.2 Email Sender Flow

```mermaid
sequenceDiagram
    participant User
    participant Frontend
    participant Backend
    participant Confluence
    participant JIRA
    participant SMTP
    
    User->>Frontend: Enter Confluence URL
    Frontend->>Backend: POST /api/confluence/extract
    Backend->>Confluence: GET page content
    Confluence-->>Backend: Page content
    Backend-->>Frontend: Extracted content
    
    User->>Frontend: Enter JIRA key (optional)
    Frontend->>Backend: POST /api/jira/fetch
    Backend->>JIRA: GET issue
    JIRA-->>Backend: Issue data
    Backend-->>Frontend: Issue data
    
    User->>Frontend: Compose email & send
    Frontend->>Backend: POST /api/email/send
    Backend->>Backend: Format email content
    Backend->>SMTP: Send email
    SMTP-->>Backend: Success
    Backend-->>Frontend: Success message
```

### 3.3 Release Versions Flow

```mermaid
sequenceDiagram
    participant User
    participant Frontend
    participant Backend
    participant JIRA
    participant SMTP
    
    User->>Frontend: Select version
    Frontend->>Backend: POST /api/jira/release-versions
    Backend->>JIRA: GET project versions
    JIRA-->>Backend: Versions list
    Backend-->>Frontend: Versions list
    
    User->>Frontend: Select version & click "Fetch Items"
    Frontend->>Backend: POST /api/jira/release-items-commit
    Frontend->>Backend: POST /api/jira/release-items-long-term
    Frontend->>Backend: POST /api/jira/release-items-history
    Backend->>JIRA: Multiple API calls (any JIRA project)
    JIRA-->>Backend: Items & history
    Backend-->>Frontend: Items & history
    Frontend->>Frontend: Render table & Gantt
    
    User->>Frontend: Compose email & send
    Frontend->>Frontend: Generate table HTML
    Frontend->>Backend: POST /api/email/send-release-versions
    Backend->>Backend: Wrap HTML with notes & legend
    Backend->>SMTP: Send email
    SMTP-->>Backend: Success
    Backend-->>Frontend: Success message
```

## 4. API Specifications

### 4.1 Authentication Endpoints

#### POST `/api/auth/validate-token`
**Purpose**: Validate JIRA token and extract username

**Request Body**:
```json
{
  "jiraToken": "string"
}
```

**Response**:
```json
{
  "success": true,
  "username": "namratha.singh",
  "email": "namratha.singh@nutanix.com"
}
```

### 4.2 JIRA Endpoints

#### POST `/api/jira/release-versions`
**Purpose**: Fetch all open/unreleased versions from ERA project (versions are project-level, not issue-level)

**Request Body**:
```json
{}
```

**Response**:
```json
{
  "success": true,
  "versions": [
    {
      "id": "12345",
      "name": "NDB-2.11",
      "released": false,
      "archived": false
    }
  ]
}
```

**Note**: Versions are project-level entities from the ERA project.

#### POST `/api/jira/release-items-commit`
**Purpose**: Fetch items with matching fixVersion from ANY JIRA project
- Not restricted to FEAT or ERA projects
- Common sources:
  - FEAT: IssueType in (Feature, X-FEAT) - can be parents to any JIRA project ticket
  - ERA: IssueType in (Initiative, Epic, Capability, etc.) - any issue type except Feature

**Request Body**:
```json
{
  "fixVersion": "NDB-2.11"
}
```

**Response**:
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "key": "FEAT-16821",
        "summary": "Feature summary",
        "status": "In Progress",
        "assignee": "user.name",
        "customfield_11067": "2026-01-30",
        ...
      }
    ]
  }
}
```

**Note**: Items can come from ANY JIRA project (not restricted to FEAT or ERA):
- Common sources: FEAT (Feature, X-FEAT), ERA (Initiative, Epic, Capability, etc. - but NOT Feature)

#### POST `/api/jira/release-items-long-term`
**Purpose**: Fetch items with long-term-funded label from ANY JIRA project
- Not restricted to FEAT or ERA projects
- Common sources:
  - FEAT: IssueType in (Feature, X-FEAT) - can be parents to any JIRA project ticket
  - ERA: IssueType in (Initiative, Epic, Capability, etc.) - any issue type except Feature

**Request Body**:
```json
{
  "fixVersion": "NDB-2.11"
}
```

**Response**: Same format as `/api/jira/release-items-commit`

**Note**: Items can come from ANY JIRA project (not restricted to FEAT or ERA):
- Common sources: FEAT (Feature, X-FEAT), ERA (Initiative, Epic, Capability, etc. - but NOT Feature)

#### POST `/api/jira/release-items-history` — includes riskIndicator trail
**Purpose**: Fetch checkpoint history (+ `riskIndicator: [{ value, changedAt }]`) for all items from ANY JIRA project (no project filter restrictions). `riskHistoryDisplay.js` (SoT `RAG_COLORS`) renders `Current ← Prior` trail in Project Status / SoS / email; single-value → no trail. Server passes `includeRiskIndicator: true`.

#### Legacy header (kept for search)
**Purpose legacy**: Fetch checkpoint history for all items from ANY JIRA project (no project filter restrictions)

**Request Body**:
```json
{
  "fixVersion": "NDB-2.11"
}
```

**Response**:
```json
{
  "success": true,
  "data": {
    "history": {
      "FEAT-16821": {
        "codeComplete": ["2026-01-15", "2026-01-20", "2026-01-30"],
        "commitGate": ["2026-02-01"],
        ...
      }
    }
  }
}
```

**Note**: History endpoint includes items from ANY JIRA project (no project filter restrictions).

#### POST `/api/jira/fetch`
**Purpose**: Fetch JIRA ticket data

**Request Body**:
```json
{
  "jiraKey": "FEAT-16821"
}
```

**Response**:
```json
{
  "success": true,
  "data": {
    "key": "FEAT-16821",
    "summary": "Feature summary",
    "status": "In Progress",
    "description": "JIRA wiki markup...",
    ...
  }
}
```

#### POST `/api/jira/fetch-all-jira-tickets`
**Purpose**: Fetch hierarchical structure of Features/Initiatives and their linked Epics for Feature/Initiative/X-FEAT/Capability tickets

**Note**: Endpoint renamed from `/api/jira/fetch-epics` to better reflect its functionality of fetching all related JIRA tickets.

**Request Body**:
```json
{
  "jiraKey": "FEAT-16821"
}
```

**Response**:
```json
{
  "success": true,
  "epics": [
    {
      "key": "FEAT-16821",
      "summary": "Feature summary",
      "status": "In Progress",
      "issueType": "Feature",
      "childEpics": [
        {
          "key": "ERA-12345",
          "summary": "Epic summary",
          "status": "Done",
          "issueType": "Epic"
        }
      ]
    }
  ],
  "count": 1,
  "issueBreakdown": {
    "total": 50,
    "breakdown": [
      {
        "type": "Task",
        "total": 30,
        "statusCategories": {
          "Done": {"Done": 20},
          "In Progress": {"In Progress": 8},
          "To Do": {"To Do": 2}
        }
      }
    ],
    "overallStats": {
      "done": 20,
      "inProgress": 8,
      "toDo": 2,
      "blocked": 0,
      "other": 0,
      "completionRate": "66.7"
    }
  }
}
```

**Logic**:
1. Fetches main ticket to determine issue type (Feature/Initiative/X-FEAT/Capability)
2. Uses different JQL queries based on issue type:
   - **X-FEAT/Capability**: Uses `portfolioChildrenOf`, `linkedIssuesOf`, `issuesInEpics`
   - **Feature/Initiative**: Uses `portfolioChildrenOf`, `issuesInEpics`, `subtasksOf`
3. Filters results:
   - **Features/Initiatives**: Based on Parent Link (customfield_20363) relationships
   - **Epics**: Issues with IssueType = Epic, matched to Features/Initiatives via Parent Link
   - **Other Issues**: For breakdown statistics (excludes Feature/Epic/Initiative/X-FEAT/Capability)
4. Returns hierarchical structure with Features/Initiatives containing their child Epics, plus breakdown statistics

### 4.3 Email Endpoints

#### POST `/api/email/send`
**Purpose**: Send email with Confluence/JIRA content

**Request Body**:
```json
{
  "executiveSummary": "Summary text",
  "additionalDetails": "HTML content",
  "emailRecipients": "user1@nutanix.com; user2@nutanix.com",
  "emailSubject": "Optional subject",
  "jiraKey": "FEAT-16821",
  "jiraData": {...},
  "epics": [...],
  "issueBreakdown": {...},
  "attachPdf": false
}
```

**Response**:
```json
{
  "success": true,
  "message": "Email sent successfully",
  "recipients": ["user1@nutanix.com", "user2@nutanix.com"]
}
```

#### POST `/api/email/send-release-versions`
**Purpose**: Send email with release version table

**Request Body**:
```json
{
  "tableHTML": "<table>...</table>",
  "selectedVersion": "NDB-2.11",
  "highlights": "HTML content",
  "lowlights": "HTML content",
  "callToAction": "HTML content",
  "emailRecipients": "user1@nutanix.com; user2@nutanix.com"
}
```

**Response**:
```json
{
  "success": true,
  "message": "Email sent successfully"
}
```

### 4.4 Config Endpoints

#### GET `/api/config/release-versions-columns`
**Purpose**: Get column configuration

**Response**:
```json
{
  "columns": {
    "key": {
      "label": "Key",
      "includeInUI": true,
      "includeInEmail": true,
      "order": 1,
      "width": "5%"
    },
    ...
  },
  "columnOrder": ["key", "summary", ...],
  "defaultReleaseVersion": "NDB-2.11"
}
```

#### GET `/api/config/release-versions`
**Purpose**: Get Gantt chart configuration

**Response**:
```json
{
  "ecDate": "2026-01-07",
  "lastGADate": "2026-06-30",
  "sprintDates": ["2026-01-07", "2026-01-28", ...]
}
```

## 5. State Management

### 5.1 Frontend State Architecture

```mermaid
graph TD
    AppState[App State]
    AppState --> AuthState[Authentication State]
    AppState --> EmailSenderState[Email Sender State]
    AppState --> ReleaseVersionState[Release Version State]
    
    AuthState --> Username[username]
    AuthState --> JiraToken[jiraToken]
    
    EmailSenderState --> ExecutiveSummary[executiveSummary]
    EmailSenderState --> AdditionalDetails[additionalDetails]
    EmailSenderState --> EmailRecipients[emailRecipients]
    EmailSenderState --> JiraData[jiraData]
    
    ReleaseVersionState --> SelectedVersion[selectedVersion]
    ReleaseVersionState --> Items[items]
    ReleaseVersionState --> CheckpointHistory[checkpointHistory]
    ReleaseVersionState --> GanttConfig[ganttConfig]
    ReleaseVersionState --> ColumnsConfig[columnsConfig]
    ReleaseVersionState --> Notes[notes: highlights, lowlights, callToAction]
```

### 5.2 State Storage

- **Authentication**: Stored in `localStorage` (username, jiraToken)
- **Component State**: Managed via React `useState` hooks
- **No Global State Management**: No Redux/Context API (currently)

## 6. Email Generation Pipeline

### 6.1 Email Sender Email Generation

```mermaid
graph LR
    UserInput[User Input]
    UserInput --> ExecutiveSummary[Executive Summary]
    UserInput --> AdditionalDetails[Additional Details]
    UserInput --> JiraData[JIRA Data]
    
    ExecutiveSummary --> FormatContent[Format Content]
    AdditionalDetails --> FormatContent
    JiraData --> FormatContent
    
    FormatContent --> ConvertMarkup[Convert JIRA Wiki Markup]
    ConvertMarkup --> BuildHTML[Build HTML Email]
    BuildHTML --> SendEmail[Send via SMTP]
```

### 6.2 Release Versions Email Generation (Hybrid Approach)

**Current Implementation**: Frontend generates table HTML, backend wraps it with header, notes, and legend.

**Note**: From an architectural perspective, a middleware approach would be ideal for standardizing HTML generation. The current hybrid approach is acceptable as long as it's standardized.

```mermaid
graph LR
    UserInput[User Input]
    UserInput --> TableData[Table Data]
    UserInput --> Notes[Notes: Highlights, Lowlights, CTA]
    
    TableData --> FrontendGen[Frontend: Generate Table HTML]
    FrontendGen --> TableHTML[Table HTML]
    
    Notes --> FormatNotes[Format Notes HTML]
    FormatNotes --> NotesHTML[Notes HTML]
    
    TableHTML --> BackendWrap[Backend: Wrap with Header, Notes, Legend]
    NotesHTML --> BackendWrap
    BackendWrap --> EmailHTML[Complete Email HTML]
    EmailHTML --> SendEmail[Send via SMTP]
```

## 7. JIRA Integration Architecture

### 7.1 API Communication

```mermaid
graph TD
    Backend[Backend Server]
    Backend --> Auth[Bearer Token Auth]
    Auth --> JIRAClient[JIRA API Client]
    
    JIRAClient --> SearchAPI[Search API]
    JIRAClient --> IssueAPI[Issue API]
    JIRAClient --> ProjectAPI[Project API]
    
    SearchAPI --> JQL[JQL Queries]
    IssueAPI --> IssueData[Issue Data]
    ProjectAPI --> VersionData[Version Data]
    
    JIRAClient --> RateLimit[Rate Limit Handler]
    RateLimit --> RetryLogic[Retry with Exponential Backoff]
```

### 7.2 Data Transformation

```mermaid
graph LR
    JIRAResponse[JIRA API Response]
    JIRAResponse --> ExtractFields[Extract Fields]
    ExtractFields --> TransformDates[Transform Dates]
    TransformDates --> ExtractUsers[Extract User Fields]
    ExtractUsers --> FormatContent[Format Content]
    FormatContent --> FrontendData[Frontend-Ready Data]
```

## 8. Security Architecture

### 8.1 Authentication Flow

```mermaid
sequenceDiagram
    participant Client
    participant Server
    participant JIRA
    
    Client->>Server: POST /api/auth/validate-token
    Note over Client,Server: Token in request body
    Server->>JIRA: GET /rest/api/2/myself
    Note over Server,JIRA: Bearer token authentication
    JIRA-->>Server: User info
    Server-->>Client: Validation result
    Note over Client: Store token in localStorage
```

### 8.2 Authorization Flow

```mermaid
graph TD
    Request[Incoming Request]
    Request --> CheckAuth{Authenticated?}
    CheckAuth -->|No| Redirect[Redirect to Login]
    CheckAuth -->|Yes| CheckAuthz{Authorized?}
    CheckAuthz -->|No| RedirectHome[Redirect to Home]
    CheckAuthz -->|Yes| Allow[Allow Access]
```

### 8.3 Security Measures

- **Rate Limiting**: Applied to all API endpoints
- **Input Sanitization**: All user inputs sanitized
- **XSS Prevention**: HTML content escaped/validated
- **CORS**: Configured for specific origins
- **Security Headers**: Helmet.js middleware
- **Token Validation**: JIRA token validated on each request

## 9. Error Handling

### 9.1 Error Flow

```mermaid
graph TD
    Error[Error Occurs]
    Error --> ErrorType{Error Type?}
    ErrorType -->|API Error| ExtractError[Extract API Error]
    ErrorType -->|Network Error| NetworkError[Network Error Handler]
    ErrorType -->|Validation Error| ValidationError[Validation Error Handler]
    
    ExtractError --> FormatError[Format Error Response]
    NetworkError --> FormatError
    ValidationError --> FormatError
    
    FormatError --> UserMessage[User-Friendly Message]
    UserMessage --> Frontend[Display to User]
```

### 9.2 Error Response Format

```json
{
  "success": false,
  "error": "Error message",
  "message": "Detailed error message"
}
```

## 10. Configuration Management

### 10.1 Configuration Files

```
server/config/
├── emailConfig.json          # Default email lists
├── confluenceConfig.json     # Confluence base URL
├── allowedUsers.json         # Authorized users + adminUsers (RBAC, ADMIN_PANEL_ACCESS)
├── teamBoardConfig.json      # Multi-team registry (D43) — `is_shared_project` + `custom_project_key` (ERA,NDBECO private) + `components` + `leader_outlook_dls[3]` PM/Dev/QA + `contacts` 8 rows → `base_jql` via teamBaseJqlService shared 10 (ENG,FEAT,ONCALL,TH,SDL,TECHPUBS,SR,LEG,ACP,LBDR) + `sprintCalendar:{s1StartIso,sprintDays:21}` recent-10 median
├── kpiConfig.json            # Per-team KPI lists (created with team)
├── jiraFieldsConfig.json     # 8-category fields + labels taxonomy SoT (client+server)
├── releaseVersionsColumnsConfig.json  # Column configuration
└── releaseVersionsEmailConfig.json    # Gantt chart & email config
```

> **Teams Config SoT:** `shared/src/services/teamBaseJqlService.ts` (`SHARED_PROJECTS_ALL`=10, `buildInnerOr` → `component OR "primary component" OR assignee in (membersOf(PM/Dev/QA+DLs)+handles) OR issuetype`) + `server/services/teamAdminService.js:buildBaseJqlFromTeam` server parity + `server/utils/sprintCalendar.js: inferSprintCalendarFromSprints` (recent 10 median → `snapSprintDays` 7/14/21, fallback 21d, max 4 pages) + `apps/delivery-ops/client/src/components/AdminPanel/TeamForm.js: buildPreview/formatJql`. See `docs/pages/Admin-*` + `docs/api/admin.md`.

### 10.2 Environment Variables

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@nutanix.com
SMTP_PASS=your-app-password
PORT=8001
NODE_ENV=production|development
REACT_APP_ENABLE_RELEASE_VERSIONS=true|false
```

## 11. Performance Considerations

### 11.1 Frontend Optimization

- **Code Splitting**: Lazy loading for large components
- **Memoization**: React.memo, useMemo, useCallback
- **Virtual Scrolling**: For large tables (future enhancement)
- **Debouncing**: For search/filter inputs

### 11.2 Backend Optimization

- **Connection Pooling**: HTTPS agent with keepAlive
- **Caching**: Config files cached in memory
- **Compression**: Gzip compression for responses
- **Rate Limiting**: Prevents API abuse
- **Retry Logic**: Exponential backoff for JIRA API

## 12. Testing Strategy

### 12.1 Unit Testing

- **Frontend**: React Testing Library for components
- **Backend**: Jest for utility functions and services
- **Coverage Target**: 80% code coverage

### 12.2 Integration Testing

- **API Endpoints**: Supertest for Express routes
- **JIRA Integration**: Mock JIRA API responses
- **Email Service**: Mock SMTP server

### 12.3 E2E Testing

- **User Workflows**: Cypress/Playwright
- **Critical Paths**:
  - Authentication flow
  - Email composition and sending
  - Release version data fetching
  - Email generation and sending

## 13. Changelog Pagination Architecture

### 13.1 Problem Statement

The JIRA API returns changelog data in paginated format when using `expand=changelog`. When `changelog.total > changelog.histories.length`, the system must fetch additional pages to retrieve all historical date changes. The previous implementation only logged a warning and didn't fetch additional pages, resulting in missing historical data.

### 13.2 Solution Architecture

The solution implements a multi-strategy pagination utility (`server/utils/changelogPagination.js`) that attempts multiple approaches to fetch all changelog histories:

**Strategy 1: maxResults=total**
- Attempts to fetch all results in a single call by setting `maxResults` equal to `changelog.total`
- Most efficient if JIRA API supports it
- Used as the first attempt

**Strategy 2: Issue ID Endpoint**
- Uses the issue ID (not key) with `/rest/api/2/issue/{issueId}/changelog` endpoint
- Supports pagination with `startAt` and `maxResults` parameters
- Falls back to this if Strategy 1 doesn't retrieve all results
- Requires issue ID to be available from the initial fetch

**Strategy 3: Multiple Expand Calls**
- Makes multiple calls with `expand=changelog` and increasing `maxResults` values
- Least efficient but provides a fallback option
- Used only if Strategies 1 and 2 fail

### 13.3 Integration Points

- **`/api/jira/release-items-history`**: Uses pagination utility to fetch all changelog histories for batch processing
- **`/api/jira/checkpoint-history`**: Uses pagination utility for single issue checkpoint history
- Both endpoints pass `issue.id` when available to enable Strategy 2

### 13.4 Error Handling

- Graceful degradation: If pagination fails, the system returns partial data with warnings
- All pagination attempts are logged for debugging
- Warnings are included in the response for monitoring

### 13.5 Performance Considerations

- Rate limiting: 500ms delay between pagination requests
- Timeout: 30 seconds per API call
- Batch processing: Pagination happens per-issue within existing batch processing
- Logging: Comprehensive logging for troubleshooting pagination issues

### 13.6 Utility Function

**`fetchAllChangelogHistories(baseUrl, jiraKey, issueId, token, httpsAgent, retryJiraCall, logger)`**

Returns:
- `histories`: Array of all changelog history entries
- `paginationInfo`: Object with total, fetched, strategies used
- `warnings`: Array of warning messages

## 14. OnCalls V2 Architecture (VP-first, 2 lenses)

### 14.1 Route & Component

- `apps/delivery-ops/client/src/App.js`: `path="/oncalls"` → `OncallsV2Page` (canonical V2), `path="/oncalls-legacy"` → redirect to `/oncalls` (V1 removed 2026-11-24)
- `apps/delivery-ops/client/src/components/OncallsV2/OncallsV2Page.js` + `OncallsV2.css` — sticky `PillBar(8)`, `ExplainHero` with dual-click, health row, age table, `KpiPulseBand`, taxonomy + NDB sub-drill double-click, `PathDrill` with inherited timeframe + AI slice
- `apps/delivery-ops/client/src/hooks/useOncallsV2.js` + `useOncallSlice.js` — `timeframe` state, `authenticatedGet/Post` to `/api/jira/oncalls` with `v2`, auto `POST /api/ai/oncall-concern`, drill-triggered `POST /api/ai/oncall-slice`

### 14.2 Server Orchestrator

- `server/services/oncallDashboardV2.js`: `TIMEFRAMES`, `timeframeToDays`, `timeframeClause('resolved', tf)`, `buildTimeframeHeroQueries`, `fetchClosedStacks(tf)`, `computePulseWindow(tf)`, `getDashboard({token,teamId,timeframe})` — 5-way parallel (`runCounts` + open + closed + linkedOut + pulse)
- `server/services/oncallGapService.js`: `classifyGapBuckets` (duds `DUD_RESOLUTIONS` or no linked fix → ndbGaps/otherTeam), `classifyNdbSubGaps` (TH/Bugs/Improvements/Other), `buildGapCells/buildNdbSubCells` (`key in (…)` JQL)
- `server/config/oncallConfig.json`: `agedOpenDays`/`needInfoDays`/`waitingForCustomerDays`, `gapProjectPrefixes` tenant override, `onCallProject`/`techHelpProjects`
- `server/routes/jira/oncalls.js`: `GET /oncalls?timeframe=&v2=` + `GET /oncalls/v2` + `POST /oncalls/refresh` (force) → `oncallDashboardV2.getDashboard`; legacy path preserved
- `server/routes/ai.js`: `POST /oncall-concern` (concernInput → `naiService.generateOncallConcern`) + `POST /oncall-slice` (`generateOncallSlice`) — Loom builds prompt, Lighthouse calls NAI
- `server/services/naiService.js`: `ONCALL_CONCERN` + `ONCALL_SLICE` prompts, `generateOncallConcern/generateOncallSlice`

### 14.3 JQL & Data Flow

```
timeframe pill (7d|15d|1M|1Q|2Q|1Y|18M|Overall)
  → timeframeClause('resolved', tf) = "resolved >= -Nd" or null (Overall → no clause)
  → hero closedInWindow = seed AND statusCategory=Done AND clause? (or no clause)
  → needInfoOpen = statusCategory!=Done AND status="Need Info"
  → waitingCustomerOpen = statusCategory!=Done AND status="Waiting for Customer"
  → openAged = open seeds where ageDays >= agedOpenDays
  → gap taxonomy via closedStacks classification (duds/ndbGaps/otherTeam → ndbSub)
  → health { mttrMedian/p90 from pulse.mttr, throughput=resolvedWindow, agedShare }
  → pulse windowOverride = computePulseWindow(tf) (Overall → default 2Q)
  → componentMix topN for hotspot → AI concern
```

All hero/taxonomy cells expose `cell(count, jql)` for dual-click.

### 14.4 Report architecture (OnCalls Download + Email — reuses Outstanding pattern)

- `server/services/oncallReportService.js`: `buildOncallReportHtml({ teamId, timeframe, dashboard, aiConcern })` → standalone HTML email (heroes/health/taxonomy + ticket tables with JQL proof links) + `previewOrSendOncallReport({ token, teamId, timeframe, to, previewOnly, dashboard, aiConcern })` → validates `timeframe` against `TIMEFRAMES` (case-insensitive, defaults `7d`), re-fetches via `oncallDashboardV2.getDashboard` when `!dash||!dash.hero` (dashboard passthrough), builds subject `[OnCalls tf] tid — N open, N aged — YYYY-MM-DD` (`tid` sanitized `[\r\n]→space`, `aiConcern` sliced `0..5000`), resolves `defaultRecipients()` from `releaseVersionsCCConfig.json` (`to` override, `cc` server-owned via `leadershipCc()` — `mustFixLeadershipCC` or fallback `ndb-tech-leads@`/`ndb-managers@`, client `cc` ignored), then `previewOnly:true` → `{subject,to,cc,html,story}` without SMTP / `previewOnly:false` → `sendEmailDirect({to,cc,subject,html})` → `{messageId}`. Payload guard in `server/routes/jira/oncalls.js` `POST /api/jira/oncalls/report`: `dashboard` JSON >200 KB or `aiConcern` >5 000 chars → `413`; auth `validateJiraTokenMiddleware` + `checkKpiViewAuthorization` (`kpi_view`) + `apiLimiter`.
- `apps/delivery-ops/client/src/hooks/useOncallReport.js` + `apps/delivery-ops/client/src/components/OncallsV2/OncallReportSection.js`: `useOncallReport({ teamId, timeframe, dashboard, aiConcern })` exposes `preview`/`send` (`authenticatedPost` to `POST /api/jira/oncalls/report` with `previewOnly` toggle) + editable `To` input → `Preview` (renders drawer HTML) / `Send Email` (server-owned CC) / `Download Report` (client `Blob` → `OnCalls-{team}-{timeframe}-{date}.html`, e.g. `OnCalls-ndb-7d-2026-11-24.html`, `URL.createObjectURL` append + `setTimeout(revoke)` Firefox-safe). Wired into `OncallsV2Page` below taxonomy.

## 15. Quality Loop Hardcore Fix (2026-12-05)

### 15.1 Shipped SoT + QI reuse

- `server/services/qualityLoopService.js:loadReleasesFromJira(teamId, jira)` — `GET /rest/api/2/project/{projectKey}/versions` via `jiraConnector`; `getReleasePrefix(teamId)` = `qualityLoopConfig.products[teamId].releasePrefix` fallback `NDB-`; filters `v.name.startsWith(prefix)` + `releaseDate`; fallback `loadReleasesSync(teamId)` reads `releaseVersionsEmailConfig.json:releaseGateDates`.
- `sharedQiByRelease = {}` + `teamTcmsCfg = getTeamById(teamId)?.tcms || cfg.tcms` — `tcmsService.fetchReleaseQI(release, teamTcmsCfg)` called once per GA in `toFetch` (`sharedQiByRelease[r.release]===undefined`), shared across shipped stage `stages[0].breakdown.releases[].qi`, `releases[]` cards, `scorecard last_release_qi`.
- Future cap: `gaDate <= today` on `gaInWindow` + `toMonthList(from, min(win.end,todayMonth))` + `todayCapBurn` on burndown; `gaMarkers` only shipped.

### 15.2 Team scoping + cache + SvpPulse

- `getTeamScopedKpiBase(teamId,kpiName)` — `kpi.lifecyclePhase===postrelease` → `(${base})` only (global SF-case); otherwise `(${teamFilter}) AND (${base})`; `withTeamFilter(jql, teamId)` belt-and-braces on `jqlFixShipped`/`jqlOutstanding`.
- `QUALITY_LOOP_AUDIT_LOG=1` gates `[qualityLoop:oncall_th audit]` log on `open===0 && created===0`.
- `qualityLoopCache` TTL `300s` (was 60s) survives FY year 33s cold fetch; `cfgCache` mtime-cached.
- `/release-quality` moved outside `ReleaseDataProvider` (perf); `useQualityLoop` 300ms debounce + idempotent submit; `getPeriodPills()` + `pickerType/pickerValue` + `handlePill/handlePickerGo`; CY `Jan-Dec` + FY `Aug-Jul` via `formatYearRange/formatQuarterRange`.
- `SvpPulseSection` — 5 cards `deriveSvpCards(stages)` pure projection, no new JQL, one `SvpExpandPanel` + Esc, `ServiceabilityImage` paste `/assets/serviceability-ndb.png` 852K with fallback `salesforce.dashboardUrl`; `TODO(#post-approval)` delete old view.

See `docs/pages/QualityLoop-data-layer.md#hardcore-fix-2026-12-05` + `docs/api/quality-loop.md`.

## 16. Deployment Architecture

### 16.1 Development Environment

- **Frontend**: React development server (port 8899)
- **Backend**: Node.js server (port 8001)
- **Hot Reload**: Enabled for both frontend and backend

### 16.2 Production Environment

- **Frontend**: Static build served via Nginx/Apache
- **Backend**: Node.js process managed by PM2
- **Load Balancing**: Multiple backend instances
- **SSL/TLS**: HTTPS enabled
- **Monitoring**: Log aggregation and error tracking

## 17. Future Architecture Improvements

### 17.1 Planned Refactoring

1. **Backend Modularization**:
   - Extract routes to separate modules
   - Extract services to separate modules
   - Consolidate utility functions

2. **Frontend Component Splitting**:
   - Split large components into smaller ones
   - Extract custom hooks
   - Consolidate utility functions

3. **State Management**:
   - Consider Context API for shared state
   - Consider Redux for complex state (if needed)

4. **Testing Infrastructure**:
   - Set up Jest for unit tests
   - Set up React Testing Library
   - Set up E2E testing framework

### 17.2 Scalability Considerations

- **Database**: Consider adding database for persistent storage
- **Caching**: Redis for API response caching
- **Queue System**: Bull/Agenda for background jobs
- **Microservices**: Split into separate services if needed

