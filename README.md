# OneGovern

A front-end mock of **OneGovern**, FlexiMal’s Microsoft 365 and SharePoint governance console. It is a clickable React app with realistic data for two fictional tenants. There is no backend.

Harborline Partners is the working tenant (a law firm). Northwind Clinics is the second tenant, used by the switcher. Both are invented. Nothing here talks to Microsoft 365.

```bash
npm install
npm run dev
```

Open the URL Vite prints (http://127.0.0.1:5173). `npm run build` typechecks and produces a production bundle.

## How to look around

The header has the tenant switcher, global search (Ctrl K or ⌘K), alerts, light/dark theme, and a role preview. Preview as **Auditor** or **Site owner** to see destructive actions disable. Times are labelled UTC. The clock is frozen at 7 Dec 2026, 11:33 UTC, so the demo does not drift.

Cold files use one definition everywhere: no recorded access for 180 days, including files that were never accessed and are older than 180 days. On Harborline that is **110,530** files on Overview, Content, File intelligence and Inactivity. Inactive *people* use a separate threshold (Settings, default 90 days). Changing it updates Users, Outsider, Sweep, guest policy and the governance score. It does not change the cold-file number.

## Pages

| Route | What it shows |
| --- | --- |
| `/` | Overview: governance score, shared inventory, activity and a complete 31-day storage history |
| `/access` | Access risk summary from the last Outsider, Exposure and Sweep results |
| `/access/users`, `/access/users/:id` | Directory and person page. Header count is the filtered total, not the page size |
| `/access/groups`, `/access/groups/:id` | Group directory and membership. Security groups say “Not mail-enabled” |
| `/access/sites`, `/access/sites/:id` | Sites, including OneDrive named after the owner. List and detail share one last-modified time |
| `/access/mirror` | Copy access: configure, preview, apply, templates, tenant-wide run history |
| `/access/trail` | Permission timeline and object history. End date is 7 Dec 2026. One Apply control |
| `/access/lens` | A person’s effective crawl versus activity, with a default person already loaded |
| `/access/sweep` | Stale-access candidates, findings, automatic dry run, gated live removal |
| `/access/outsider` | Guest activity and inactive guests, by name and home email |
| `/access/exposure` | Broad sharing, loaded on open, with a confirmed remove action |
| `/data` | Content overview. Same file totals as Home |
| `/data/activity` | Activity explorer. Site filter is a typeahead. Events name the file and the site |
| `/data/files` | File intelligence. Index totals plus a review queue whose count matches the rows |
| `/data/inactivity` | Inactive and cold files. Index completed for every file |
| `/data/storage` | Storage by site, named rows, 31 of 31 daily buckets |
| `/data/policies` | Retention, sharing, lifecycle and ownership policies with live match counts |
| `/govern/reviews`, `/govern/reviews/:id` | Access review campaigns and decisions |
| `/govern/provisioning` | Workspace templates and the request queue |
| `/govern/lifecycle` | Ownerless sites and groups, and overdue workspace reviews |
| `/govern/alerts` | Alert rules and inbox, tied to Settings notifications |
| `/govern/roles` | Delegation matrix and assignments |
| `/reports` | Report catalog (including AccessCTRL), generator, history, retry and download |
| `/settings` | Theme, inactive-people threshold, notification channels |
| `/settings/tenants` | Both tenants, consent shown as granted, switch |
| `/settings/data-status` | Connector health. A failed connector has Retry |

Screenshots of the main screens are in `docs/screenshots/`.

## Review findings this design addresses

The source is the 7 Dec 2026 AccessCTRL UI review. Priorities below are that document’s.

### P0

| Finding | Where it is addressed |
| --- | --- |
| File intelligence timed out and filters were disabled | `/data/files` opens with index totals and working class and sharing filters. Data status says classification is prepared with the inventory |
| Data status never finished loading | `/settings/data-status` renders connector cards. Sensitivity labels is in error with Retry, which then reports healthy |
| Site dropdowns never loaded | Activity explorer and Reports use a typeahead over the sites already in memory |
| Trail showed 0 permission events, the end date was a day ahead, and Apply was duplicated | Trail lists the same permission events as Activity (including “Added to group” on 18 Nov). The default end date is 7 Dec 2026. There is one Apply control |
| Users header showed the page size (25) as the total | The table header is the filtered total (86 on All). The footer says “Showing 1–25 of 86” |
| Mock usage, test templates, test policies, and a tenants page that said “not available” | No mock-usage panel. Mirror templates and policies have real names. Tenants lists both tenants and can switch |
| Delete, block and other destructive actions sat with ordinary links | User, group and site pages put those actions in a danger zone. Each one asks you to type a confirmation |
| Live Sweep looked usable while the badge said it was unavailable, and the break-glass list was empty | The status says live removal is disabled and Execute is disabled. Enabling it requires a typed confirmation. Execute still needs a reason, a non-empty allowlist and selected candidates. Two break-glass accounts are already protected |

### P1

| Finding | Where it is addressed |
| --- | --- |
| Cold was “Unavailable” on Home and 0 on File intelligence. The inactivity index said completed after 19 of 226,906 files | One `fileBreakdown` helper. Harborline cold is 110,530 on every surface. The index line is 184,320 of 184,320 |
| Slow pages with open-ended spinners | Each view shows a short skeleton, then content. Failures use an error panel with Retry |
| Duplicate directory-sync groups, and site list dates that disagreed with the site page | Directory Sync Admins exists once. Last modified is one field |
| Site detail counters were 0 and permissions were empty while an admin was listed | Client Matter 4418 has people, links and a permissions table that includes the primary admin |
| Site detail’s right rail was clipped | Lifecycle, manage and danger zone sit in a grid that stacks. The page scrolls |
| Risk tools opened blank | Access risk summary, Lens, Sweep, Outsider and Exposure show the last cached result |
| Reports had no AccessCTRL reports and no history | The catalog includes user, group, permission and governance reports. History shows status, download and retry |
| Mirror history and Sweep status lived in the browser | Run history and the last Sweep run are presented as tenant records, visible after refresh in this session and labelled as such |

### P2

| Finding | Where it is addressed |
| --- | --- |
| Tool names were opaque, Mirror mentioned a Clone tab, Lens did not explain Sync or the crawler | Sidebar tooltips and page descriptions name the job. Mirror has no clone step. Lens explains activity versus effective (crawler), and what Sync does |
| `#EXT#` UPNs, raw tenant GUID, “Unknown file”, “Designer” content URLs, storage rows that were only the hostname | Guests show display name and home email. Outsider has no tenant id. A deleted file says the site is known. OneDrive rows are “OneDrive — {person}”. Service accounts are badged and can be hidden |
| Page headers and layouts differed | Pages share breadcrumb, eyebrow, title, description and KPI cards |
| UTC dates labelled as local, and technical pagination | Timestamps say UTC. Pagination says “Showing 1–25 of 86” |
| Settings mentioned notifications but only had appearance | Settings has email, Teams, digest, risk alerts and review reminders, and links to Alerts |

## Features buyers expect next to SysKit Point and AvePoint

- Executive governance score on Overview, with the drivers that move it
- Access review campaigns, including a scheduled campaign that is not a blank page
- Guest governance on Outsider, tied to reviews and the guest policy
- Provisioning templates and an approval queue
- Lifecycle and ownership, including assign-owner
- Alerts, with the channels configured in Settings
- Export of the directory and reports (CSV, Excel-compatible CSV, print-ready HTML)
- Role preview for governance admin, auditor and site owner, plus an assignment list that also includes helpdesk and access reviewer

## States

- **Loading.** Navigating shows a skeleton, then the data.
- **Empty.** A search that matches nothing, Lens with the person cleared, and Trail or Activity with a filter that matches nothing, each say what to do next.
- **Error.** Data status shows a connector that timed out and a Retry button. A failed report in History can be retried.

Destructive and live actions are not performed against Microsoft 365. Approving, removing a link, blocking sign-in and recording a Sweep run update the on-screen tenant only.
