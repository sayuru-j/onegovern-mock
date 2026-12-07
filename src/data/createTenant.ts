import { fileBreakdown } from "./metrics";
import type {
  AlertItem,
  AlertRule,
  AuditEvent,
  Campaign,
  Connector,
  ExposureItem,
  FileSummary,
  GovernedFile,
  Group,
  GroupType,
  GuestEvent,
  LensGrant,
  MirrorRun,
  MirrorTemplate,
  Policy,
  ProvRequest,
  ProvTemplate,
  ReportDefinition,
  ReportRun,
  RoleAssignment,
  Sensitivity,
  ShareState,
  SharingMode,
  Site,
  SiteKind,
  Tenant,
  User,
} from "./types";

interface PersonSeed {
  first: string;
  last: string;
  dept: string;
  title: string;
  admin?: boolean;
  licensed?: boolean;
  blocked?: boolean;
  bucket?: number;
  key?: string;
  created?: string;
}

interface SiteSeed {
  id: string;
  name: string;
  path: string;
  kind: SiteKind;
  weight: number;
  inactive: number;
  sharing: SharingMode;
  owner: string | null;
  template: string;
  created: string;
  lastModified: string;
  policy: string | null;
  review: string;
  reviewDue: string | null;
  keptUntil: string | null;
  reach: number;
  anon: number;
  everyone: number;
  company: number;
  externalShares: number;
  externalUsers: number;
  unique: string[];
  activity: { views: number; edits: number; shares: number };
}

interface FileSeed {
  name: string;
  site: string;
  owner: string;
  sensitivity: Sensitivity;
  sizeMb: number;
  lastAccess: string | null;
  created: string;
  shared: ShareState;
  duplicateOf?: string;
  note?: string;
}

export interface TenantConfig {
  id: string;
  name: string;
  short: string;
  domain: string;
  sharePointHost: string;
  region: string;
  profile: "firm" | "clinic";
  rng: number;
  summary: FileSummary;
  previousScore: number;
  people: PersonSeed[];
  memberTarget: number;
  unlicensedMemberTarget: number;
  depts: string[];
  guests: { first: string; last: string; domain: string; bucket: number }[];
  services: { slug: string; title: string; bucket: number; created: string; key?: string }[];
  deleted: { first: string; last: string; dept: string }[];
  groupTargets: Record<GroupType, number>;
  onedrive: number;
  ownerlessGroups: number;
  labelConnectorError: boolean;
  failedReport: boolean;
}

const BUCKETS = [
  "2026-04-12T15:04:00Z",
  "2026-08-20T15:04:00Z",
  "2026-10-01T15:04:00Z",
  "2026-10-20T15:04:00Z",
  "2026-12-05T18:12:00Z",
];

const FIRST = "Asha,Bram,Cora,Derek,Edie,Felix,Greta,Hasan,Ines,Jae,Kara,Lars,Mira,Nils,Olive,Pia,Rafi,Sable,Tess,Ulric,Veda,Wes,Ximena,Yann,Zola,Anya,Boris,Celia,Dax,Esme,Fran,Gio,Hettie,Isa,Juno,Kit,Luca,Noor,Orla,Pavel,Remy,Sima,Tariq,Una,Vince,Wynn,Yves,Zia,Abel,Bette".split(",");
const LAST = "Adler,Bose,Cho,Dunn,Ellis,Frost,Goyal,Hart,Ibrahim,Jones,Khan,Lopez,Meyer,Nash,Owens,Park,Quill,Reed,Shah,Tate,Ueda,Walsh,Xu,Young,Zimmerman,Abbott,Brennan,Costa,Doyle,Endo,Falk,Grant,Holt,Ivers,Jung,Kerr,Lane,Moss,Ng,Perez".split(",");

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`OneGovern data: ${message}`);
}

function slug(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mail(name: string, domain: string) {
  return `${slug(name)}@${domain}`;
}

function jitter(iso: string, salt: string) {
  const date = new Date(iso);
  let n = 0;
  for (let i = 0; i < salt.length; i++) n = (n + salt.charCodeAt(i) * (i + 3)) % 997;
  date.setUTCHours(7 + (n % 11));
  date.setUTCMinutes(n % 60);
  return date.toISOString();
}

function buildSeries(totalGb: number, seed: number) {
  const rand = mulberry32(seed);
  const start = totalGb * 0.92;
  const points = [];
  for (let i = 0; i < 31; i++) {
    const d = new Date(Date.UTC(2026, 10, 7 + i));
    const dow = d.getUTCDay();
    const weekend = dow === 0 || dow === 6 ? 0.28 : 1;
    const spike = i === 6 || i === 12 ? 3.4 : 1;
    const accesses = Math.round((36 + rand() * 70) * weekend * spike * (seed / 4));
    const storage = i === 30 ? totalGb : start + ((totalGb - start) * i) / 30;
    points.push({
      date: d.toISOString().slice(0, 10),
      accesses,
      modifications: Math.round(accesses * 0.22),
      downloads: Math.round(accesses * 0.14),
      storageGb: Math.round(storage * 100) / 100,
    });
  }
  points[30].storageGb = Math.round(totalGb * 100) / 100;
  return points;
}

function normalize(values: number[], totalGb: number) {
  const totalCents = Math.round(totalGb * 100);
  const raw = values.reduce((sum, value) => sum + value, 0);
  const cents = values.map((value) => Math.floor((value / raw) * totalCents));
  let used = cents.reduce((sum, value) => sum + value, 0);
  let index = 0;
  while (used < totalCents) {
    cents[index % cents.length] += 1;
    used += 1;
    index += 1;
  }
  return cents.map((value) => value / 100);
}

function rolesFor(seed: PersonSeed) {
  if (!seed.admin) return [];
  if (seed.key === "governance") return ["Global Administrator"];
  if (seed.key === "breakglass") return ["Privileged Role Administrator"];
  if (seed.key === "it") return ["SharePoint Administrator"];
  if (seed.key === "people") return ["User Administrator"];
  if (seed.key === "partner") return ["Compliance Administrator"];
  return ["Exchange Administrator"];
}

const REPORTS: ReportDefinition[] = [
  { id: "user-activity", name: "User activity", area: "AccessCTRL", description: "Views, edits and shares for one person over a date range.", needs: ["user", "range"] },
  { id: "group-membership", name: "Group membership", area: "AccessCTRL", description: "Members, owners and guests of a group.", needs: ["range"] },
  { id: "nested-groups", name: "Nested groups", area: "AccessCTRL", description: "Groups that contain other groups.", needs: [] },
  { id: "group-owners", name: "Group owners", area: "AccessCTRL", description: "Who owns each group, including groups with nobody.", needs: [] },
  { id: "guest-members", name: "Guest members", area: "AccessCTRL", description: "Guest accounts and the groups that still include them.", needs: ["range"] },
  { id: "permissions-matrix", name: "Permissions matrix", area: "AccessCTRL", description: "Direct and group access on one site.", needs: ["site"] },
  { id: "external-content", name: "Externally shared content", area: "AccessCTRL", description: "Files shared with guests, everyone, or an anonymous link.", needs: ["site", "range"] },
  { id: "permission-changes", name: "Permission changes", area: "AccessCTRL", description: "The same permission events Trail shows, for a date range.", needs: ["range"] },
  { id: "sharepoint-groups", name: "SharePoint groups", area: "AccessCTRL", description: "Site owners, members and visitors.", needs: ["site"] },
  { id: "storage-metrics", name: "Site storage metrics", area: "Data Sentinel", description: "Storage, file counts and inactive share by site.", needs: ["site"] },
  { id: "file-activity", name: "File and page activity", area: "Data Sentinel", description: "Activity Explorer events for a site and date range.", needs: ["site", "range"] },
  { id: "review-status", name: "Access review status", area: "Governance", description: "Campaign progress and decisions still open.", needs: ["range"] },
  { id: "stale-access", name: "Stale access", area: "Governance", description: "Sweep candidates: blocked, deleted, unresolved and inactive.", needs: [] },
  { id: "guest-risk", name: "Guest risk", area: "Governance", description: "External activity and guests past the inactive threshold.", needs: ["range"] },
];

function firmSites(): SiteSeed[] {
  const kept = "2033-12-07T00:00:00Z";
  return [
    site("s-matter", "Client Matter 4418", "/sites/matter-4418", "m365", 6.8, 3.2, "new-guests", "counsel", "Team site", "2024-02-11T09:00:00Z", "2026-12-07T09:41:00Z", "Client files retained 7 years", "Reviewed 2 Sep 2026", "2027-01-15T00:00:00Z", kept, 18, 1, 2, 0, 5, 3, ["Contracts/Redlines", "Closing binder"], { views: 640, edits: 88, shares: 14 }),
    site("s-legal", "Legal workspace", "/sites/legal", "team", 3.4, 1.4, "existing-guests", "counsel", "Team site", "2023-06-01T09:00:00Z", "2026-12-06T16:05:00Z", "Client files retained 7 years", "Reviewed 2 Sep 2026", "2027-01-15T00:00:00Z", kept, 24, 0, 1, 0, 2, 2, ["Advice folder"], { views: 410, edits: 52, shares: 4 }),
    site("s-finance", "Finance close", "/sites/finance", "m365", 2.2, 0.8, "org", "finance", "Team site", "2023-04-04T09:00:00Z", "2026-12-05T11:16:00Z", "Finance records retained 7 years", "Reviewed 1 Oct 2026", "2027-04-01T00:00:00Z", "2033-04-01T00:00:00Z", 11, 0, 1, 0, 0, 0, ["Rate exceptions"], { views: 220, edits: 40, shares: 2 }),
    site("s-partners", "Partners", "/sites/partners", "m365", 1.4, 0.4, "org", "partner", "Team site", "2022-11-01T09:00:00Z", "2026-12-04T08:12:00Z", null, "Reviewed 12 Aug 2026", "2027-02-12T00:00:00Z", null, 8, 0, 0, 1, 0, 0, [], { views: 96, edits: 11, shares: 0 }),
    site("s-people", "People team", "/sites/people", "team", 0.9, 0.3, "org", "people", "Team site", "2023-01-20T09:00:00Z", "2026-12-03T13:40:00Z", "HR records retained 6 years", "Reviewed 20 Jul 2026", "2027-01-20T00:00:00Z", "2032-07-20T00:00:00Z", 9, 0, 1, 0, 0, 0, [], { views: 140, edits: 22, shares: 1 }),
    site("s-brand", "Brand studio", "/sites/brand", "team", 1.1, 0.5, "existing-guests", "brand", "Team site", "2024-05-02T09:00:00Z", "2026-11-28T10:00:00Z", null, "Review overdue", "2026-11-01T00:00:00Z", null, 14, 0, 2, 1, 1, 1, ["Brand guidelines.pptx"], { views: 300, edits: 18, shares: 9 }),
    site("s-records", "Records vault", "/sites/records", "m365", 1.6, 1.1, "org", "records", "Team site", "2023-08-08T09:00:00Z", "2026-12-02T09:18:00Z", "Client files retained 7 years", "Reviewed 9 Sep 2026", "2027-03-09T00:00:00Z", kept, 6, 0, 0, 0, 0, 0, [], { views: 70, edits: 4, shares: 0 }),
    site("s-it", "IT operations", "/sites/it-operations", "team", 0.6, 0.2, "org", "it", "Team site", "2023-03-03T09:00:00Z", "2026-12-06T07:55:00Z", null, "Reviewed 1 Nov 2026", "2027-05-01T00:00:00Z", null, 7, 0, 0, 0, 0, 0, [], { views: 88, edits: 9, shares: 0 }),
    site("s-clients", "Client intake", "/sites/client-intake", "team", 0.8, 0.3, "new-guests", "partner", "Team site", "2024-09-12T09:00:00Z", "2026-12-01T15:22:00Z", "Client files retained 7 years", "Reviewed 14 Oct 2026", "2027-01-14T00:00:00Z", kept, 16, 1, 1, 0, 3, 2, ["Intake forms"], { views: 260, edits: 33, shares: 8 }),
    site("s-board", "Board portal", "/sites/board", "team", 0.7, 0.2, "org", "partner", "Communication site", "2022-05-05T09:00:00Z", "2026-12-01T10:02:00Z", "Board papers retained 10 years", "Reviewed 3 Jun 2026", "2026-12-20T00:00:00Z", "2036-06-03T00:00:00Z", 6, 0, 0, 0, 0, 0, [], { views: 54, edits: 6, shares: 0 }),
    site("s-archive", "Compliance archive", "/sites/compliance-archive", "sharepoint", 1.3, 1.2, "org", null, "Communication site", "2021-10-10T09:00:00Z", "2025-08-06T14:10:00Z", "Client files retained 7 years", "No owner, review overdue", "2026-10-01T00:00:00Z", kept, 4, 0, 0, 0, 0, 0, [], { views: 12, edits: 0, shares: 0 }),
    site("s-apps", "App catalog", "/sites/app-catalog", "sharepoint", 0.2, 0.05, "org", "it", "App catalog", "2023-02-02T09:00:00Z", "2026-09-18T11:00:00Z", null, "System site, owned by IT", "2027-09-18T00:00:00Z", null, 3, 0, 0, 0, 0, 0, [], { views: 8, edits: 1, shares: 0 }),
    site("s-policies", "Policies library", "/sites/policies", "sharepoint", 0.4, 0.15, "org", "governance", "Communication site", "2022-08-18T09:00:00Z", "2026-11-11T09:00:00Z", null, "Reviewed 11 Nov 2026", "2027-11-11T00:00:00Z", null, 40, 0, 0, 1, 0, 0, [], { views: 190, edits: 6, shares: 0 }),
    site("s-knowledge", "Knowledge base", "/sites/knowledge", "sharepoint", 0.5, 0.2, "org", "counsel", "Communication site", "2024-01-09T09:00:00Z", "2026-12-05T08:40:00Z", null, "Reviewed 5 Dec 2026", "2027-06-05T00:00:00Z", null, 32, 0, 0, 0, 0, 0, [], { views: 510, edits: 20, shares: 0 }),
    site("s-vendors", "Vendor contracts", "/sites/vendor-contracts", "sharepoint", 0.9, 0.6, "existing-guests", null, "Team site", "2023-07-07T09:00:00Z", "2026-10-14T12:00:00Z", "Contracts retained 7 years", "No owner", "2026-09-01T00:00:00Z", "2032-07-07T00:00:00Z", 9, 1, 0, 0, 2, 2, ["Vendor MSA.pdf"], { views: 44, edits: 3, shares: 2 }),
    site("s-alumni", "Alumni portal", "/sites/alumni", "sharepoint", 0.3, 0.2, "anyone", null, "Communication site", "2020-04-04T09:00:00Z", "2025-11-02T09:00:00Z", null, "No owner, sharing is anyone", "2026-08-01T00:00:00Z", null, 20, 2, 1, 1, 4, 0, [], { views: 30, edits: 0, shares: 6 }),
    site("s-forms", "Form templates", "/sites/form-templates", "sharepoint", 0.15, 0.08, "org", null, "Communication site", "2024-04-04T09:00:00Z", "2026-06-12T09:00:00Z", null, "No owner", "2026-11-15T00:00:00Z", null, 5, 0, 0, 0, 0, 0, [], { views: 18, edits: 2, shares: 0 }),
    site("s-litigation", "Litigation hold 19", "/sites/litigation-19", "m365", 1.8, 0.7, "existing-guests", "counsel", "Team site", "2025-03-19T09:00:00Z", "2026-12-06T18:01:00Z", "Hold — do not delete", "Reviewed 19 Mar 2026", "2027-03-19T00:00:00Z", null, 7, 0, 0, 0, 1, 1, ["Pleadings"], { views: 150, edits: 28, shares: 1 }),
    site("s-employment", "Employment matters", "/sites/employment", "m365", 0.7, 0.3, "org", "people", "Team site", "2024-08-01T09:00:00Z", "2026-11-30T14:14:00Z", "HR records retained 6 years", "Reviewed 1 Aug 2026", "2027-02-01T00:00:00Z", "2032-08-01T00:00:00Z", 5, 0, 0, 0, 0, 0, [], { views: 60, edits: 7, shares: 0 }),
    site("s-realestate", "Real estate deals", "/sites/real-estate", "m365", 1.2, 0.5, "new-guests", "partner", "Team site", "2025-01-15T09:00:00Z", "2026-12-04T17:45:00Z", "Client files retained 7 years", "Reviewed 15 Jun 2026", "2026-12-15T00:00:00Z", kept, 10, 0, 1, 0, 2, 2, ["Title pack"], { views: 130, edits: 16, shares: 3 }),
    site("s-tax", "Tax controversy", "/sites/tax", "m365", 0.8, 0.35, "org", "finance", "Team site", "2024-11-11T09:00:00Z", "2026-12-02T12:12:00Z", "Finance records retained 7 years", "Reviewed 11 Nov 2026", "2027-05-11T00:00:00Z", "2033-11-11T00:00:00Z", 6, 0, 0, 0, 0, 0, [], { views: 48, edits: 5, shares: 0 }),
    site("s-probono", "Pro bono clinic", "/sites/pro-bono", "m365", 0.45, 0.2, "existing-guests", "counsel", "Team site", "2025-06-06T09:00:00Z", "2026-11-22T09:30:00Z", null, "Reviewed 6 Jun 2026", "2026-12-18T00:00:00Z", null, 12, 0, 0, 0, 1, 1, [], { views: 77, edits: 8, shares: 2 }),
  ];
}

function clinicSites(): SiteSeed[] {
  return [
    site("s-policies", "Clinical policies", "/sites/clinical-policies", "sharepoint", 0.7, 0.2, "org", "governance", "Communication site", "2023-02-02T09:00:00Z", "2026-12-06T10:00:00Z", "Policy library retained 6 years", "Reviewed 6 Nov 2026", "2027-05-06T00:00:00Z", "2032-11-06T00:00:00Z", 40, 0, 0, 1, 0, 0, [], { views: 300, edits: 12, shares: 0 }),
    site("s-education", "Patient education templates", "/sites/education", "team", 0.4, 0.15, "org", "counsel", "Team site", "2024-01-08T09:00:00Z", "2026-12-04T09:12:00Z", null, "Reviewed 8 Aug 2026", "2027-02-08T00:00:00Z", null, 18, 0, 1, 0, 0, 0, [], { views: 140, edits: 9, shares: 1 }),
    site("s-finance", "Finance close", "/sites/finance", "m365", 0.5, 0.2, "org", "finance", "Team site", "2023-05-05T09:00:00Z", "2026-12-05T15:00:00Z", "Finance records retained 7 years", "Reviewed 5 Oct 2026", "2027-04-05T00:00:00Z", "2033-05-05T00:00:00Z", 8, 0, 0, 0, 0, 0, ["Rate exceptions"], { views: 90, edits: 14, shares: 0 }),
    site("s-people", "People hub", "/sites/people", "team", 0.3, 0.1, "org", "people", "Team site", "2023-09-09T09:00:00Z", "2026-12-03T11:11:00Z", "HR records retained 6 years", "Reviewed 9 Sep 2026", "2027-03-09T00:00:00Z", "2032-09-09T00:00:00Z", 10, 0, 0, 0, 0, 0, [], { views: 70, edits: 6, shares: 0 }),
    site("s-quality", "Quality and compliance", "/sites/quality", "team", 0.35, 0.12, "org", "counsel", "Team site", "2024-04-04T09:00:00Z", "2026-12-06T08:20:00Z", "Compliance records retained 7 years", "Reviewed 4 Nov 2026", "2027-05-04T00:00:00Z", "2033-11-04T00:00:00Z", 12, 0, 0, 0, 0, 0, ["Privacy assessment.docx"], { views: 110, edits: 15, shares: 0 }),
    site("s-facilities", "Facilities", "/sites/facilities", "sharepoint", 0.25, 0.18, "existing-guests", null, "Team site", "2022-02-02T09:00:00Z", "2026-09-01T09:00:00Z", null, "No owner, review overdue", "2026-10-15T00:00:00Z", null, 6, 1, 0, 0, 1, 1, [], { views: 22, edits: 1, shares: 1 }),
    site("s-board", "Board portal", "/sites/board", "sharepoint", 0.2, 0.05, "org", "partner", "Communication site", "2022-06-06T09:00:00Z", "2026-12-01T10:00:00Z", "Board papers retained 10 years", "Reviewed 6 Jun 2026", "2027-01-06T00:00:00Z", "2036-06-06T00:00:00Z", 5, 0, 0, 0, 0, 0, [], { views: 40, edits: 3, shares: 0 }),
    site("s-vendors", "Vendor contracts", "/sites/vendors", "m365", 0.45, 0.2, "existing-guests", "finance", "Team site", "2024-07-07T09:00:00Z", "2026-11-29T13:13:00Z", "Contracts retained 7 years", "Reviewed 7 Jul 2026", "2027-01-07T00:00:00Z", "2033-07-07T00:00:00Z", 7, 0, 0, 0, 1, 1, ["Vendor MSA.pdf"], { views: 36, edits: 4, shares: 1 }),
    site("s-nursing", "Nursing leadership", "/sites/nursing", "team", 0.28, 0.08, "org", "partner", "Team site", "2025-02-02T09:00:00Z", "2026-12-06T19:04:00Z", null, "Reviewed 2 Aug 2026", "2027-02-02T00:00:00Z", null, 15, 0, 0, 0, 0, 0, [], { views: 160, edits: 11, shares: 0 }),
  ];
}

function site(
  id: string,
  name: string,
  path: string,
  kind: SiteKind,
  weight: number,
  inactive: number,
  sharing: SharingMode,
  owner: string | null,
  template: string,
  created: string,
  lastModified: string,
  policy: string | null,
  review: string,
  reviewDue: string | null,
  keptUntil: string | null,
  reach: number,
  anon: number,
  everyone: number,
  company: number,
  externalShares: number,
  externalUsers: number,
  unique: string[],
  activity: { views: number; edits: number; shares: number },
): SiteSeed {
  return { id, name, path, kind, weight, inactive, sharing, owner, template, created, lastModified, policy, review, reviewDue, keptUntil, reach, anon, everyone, company, externalShares, externalUsers, unique, activity };
}

function firmFiles(): FileSeed[] {
  return [
    file("Engagement terms — Matter 4418.docx", "s-matter", "counsel", "Confidential", 2.4, "2026-12-04T15:10:00Z", "2026-10-02T00:00:00Z", "External"),
    file("Closing checklist.xlsx", "s-matter", "counsel", "Confidential", 0.8, "2026-12-06T09:00:00Z", "2026-09-01T00:00:00Z", "Everyone"),
    file("Anonymous share draft.docx", "s-matter", "partner", "Highly confidential", 1.1, "2026-11-28T12:00:00Z", "2026-11-01T00:00:00Z", "Anonymous link"),
    file("Q3 board pack.pdf", "s-board", "partner", "Highly confidential", 8.4, "2026-12-01T10:00:00Z", "2026-09-15T00:00:00Z", "Internal"),
    file("Brand guidelines.pptx", "s-brand", "brand", "General", 24, "2026-10-20T10:00:00Z", "2025-04-01T00:00:00Z", "Everyone except external users"),
    file("Brand guidelines copy.pptx", "s-brand", "brand", "General", 24, "2026-10-18T10:00:00Z", "2025-05-01T00:00:00Z", "Internal", "Brand guidelines.pptx"),
    file("Client strategy memo.docx", "s-legal", "counsel", "Confidential", 0.4, "2026-03-02T10:00:00Z", "2025-01-10T00:00:00Z", "Internal"),
    file("Scanned deed 2014.pdf", "s-archive", "records", "Confidential", 18, null, "2024-02-01T00:00:00Z", "Internal"),
    file("Matter export.zip", "s-matter", "counsel", "Highly confidential", 1400, "2026-08-01T10:00:00Z", "2026-07-01T00:00:00Z", "External"),
    file("Policy exception.xlsx", "s-finance", "finance", "Confidential", 0.3, "2026-11-12T10:00:00Z", "2026-06-01T00:00:00Z", "Everyone"),
    file("Pro bono intake.pdf", "s-probono", "counsel", "General", 0.6, "2026-10-15T10:00:00Z", "2026-08-01T00:00:00Z", "External"),
    file("Vendor MSA.pdf", "s-vendors", "finance", "Confidential", 1.2, null, "2025-11-01T00:00:00Z", "Anonymous link"),
    file("Conflicts article.md", "s-knowledge", "counsel", "General", 0.1, "2026-12-05T08:00:00Z", "2026-01-01T00:00:00Z", "Internal"),
    file("Employment advice.docx", "s-employment", "people", "Confidential", 0.5, "2026-05-01T10:00:00Z", "2025-12-01T00:00:00Z", "Internal"),
    file("All-staff handbook.pdf", "s-people", "people", "General", 3.2, "2026-11-02T10:00:00Z", "2025-09-01T00:00:00Z", "Everyone except external users"),
    file("Holiday party photo.jpg", "s-brand", "brand", "Public", 4.4, "2026-12-02T18:00:00Z", "2026-12-02T18:00:00Z", "Everyone"),
    file("Intake form.pdf", "s-clients", "partner", "Confidential", 0.4, "2026-12-01T12:00:00Z", "2026-11-11T00:00:00Z", "Anonymous link"),
    file("Rate card.xlsx", "s-finance", "finance", "Confidential", 0.2, "2026-10-28T10:00:00Z", "2026-04-04T00:00:00Z", "Everyone"),
    file("Public brochure.pdf", "s-brand", "brand", "Public", 6, "2026-11-22T10:00:00Z", "2025-08-08T00:00:00Z", "Everyone"),
    file("Guest drop folder note.docx", "s-matter", "counsel", "Confidential", 0.2, "2026-11-30T10:00:00Z", "2026-11-20T00:00:00Z", "Anonymous link"),
  ];
}

function clinicFiles(): FileSeed[] {
  return [
    file("Clinic policy manual.docx", "s-policies", "governance", "General", 1.4, "2026-12-06T10:00:00Z", "2025-01-01T00:00:00Z", "Internal"),
    file("Board pack.pdf", "s-board", "partner", "Highly confidential", 4.2, "2026-12-01T10:00:00Z", "2026-09-01T00:00:00Z", "Internal"),
    file("Vendor MSA.pdf", "s-vendors", "finance", "Confidential", 0.9, "2026-11-20T10:00:00Z", "2025-05-05T00:00:00Z", "External"),
    file("Privacy assessment.docx", "s-quality", "counsel", "Confidential", 0.6, "2026-12-05T08:00:00Z", "2026-06-06T00:00:00Z", "Internal"),
    file("Staff roster.xlsx", "s-people", "people", "Confidential", 0.4, "2026-12-03T11:00:00Z", "2026-01-01T00:00:00Z", "Internal"),
    file("Facilities lease.pdf", "s-facilities", "finance", "Confidential", 2.2, null, "2023-04-04T00:00:00Z", "Internal"),
    file("Education template.pptx", "s-education", "counsel", "General", 8, "2026-12-04T09:00:00Z", "2025-08-01T00:00:00Z", "Everyone"),
    file("Visitor wifi poster.pdf", "s-facilities", "finance", "Public", 0.8, "2026-11-18T10:00:00Z", "2026-01-01T00:00:00Z", "Anonymous link"),
    file("Supply index.csv", "s-finance", "finance", "General", 12, "2026-02-02T10:00:00Z", "2024-02-02T00:00:00Z", "Internal"),
    file("Nursing roster notes.docx", "s-nursing", "partner", "Confidential", 0.3, "2026-12-06T19:00:00Z", "2026-08-01T00:00:00Z", "Internal"),
  ];
}

function file(
  name: string,
  site: string,
  owner: string,
  sensitivity: Sensitivity,
  sizeMb: number,
  lastAccess: string | null,
  created: string,
  shared: ShareState,
  duplicateOf?: string,
  note?: string,
): FileSeed {
  return { name, site, owner, sensitivity, sizeMb, lastAccess, created, shared, duplicateOf, note };
}

export function createTenant(cfg: TenantConfig): Tenant {
  const rand = mulberry32(cfg.rng);
  const usedNames = new Set<string>();
  const users: User[] = [];

  const pushUser = (user: User) => {
    assert(!users.some((row) => row.email === user.email || row.id === user.id), `duplicate user ${user.email}`);
    users.push(user);
    usedNames.add(user.displayName);
  };

  const makeMember = (seed: PersonSeed, bucket: number, created: string, licensed: boolean): User => {
    const displayName = `${seed.first} ${seed.last}`;
    const email = `${seed.first}.${seed.last}@${cfg.domain}`.toLowerCase();
    return {
      id: `u-${slug(displayName)}`,
      displayName,
      email,
      department: seed.dept,
      title: seed.title,
      kind: "member",
      licensed,
      license: licensed ? (seed.admin ? "Microsoft 365 E5" : "Microsoft 365 E3") : "Unlicensed",
      signIn: seed.blocked ? "blocked" : "allowed",
      lastSignIn: BUCKETS[bucket] ? jitter(BUCKETS[bucket], displayName) : null,
      created,
      managerId: null,
      entraRoles: rolesFor(seed),
      admin: Boolean(seed.admin),
      deleted: false,
      key: seed.key,
      analytics: {
        viewed: seed.blocked ? 0 : Math.round(rand() * 48),
        created: seed.blocked ? 0 : Math.round(rand() * 8),
        edited: seed.blocked ? 0 : Math.round(rand() * 16),
        shared: seed.blocked ? 0 : Math.round(rand() * 4),
      },
      onedriveGb: licensed ? Math.round((0.2 + rand() * 2.4) * 10) / 10 : null,
      groupIds: [],
      lens: [],
    };
  };

  let unlicensed = cfg.people.filter((person) => person.licensed === false).length;
  cfg.people.forEach((person, index) => {
    usedNames.add(`${person.first} ${person.last}`);
    const bucket = person.bucket ?? (index % 5 === 0 ? 4 : 4);
    const recent = person.created ?? (bucket === 4 && (person.first === "Noah" || person.first === "Blake" || person.first === "Nina") ? "2026-11-18T09:00:00Z" : "2024-03-12T09:00:00Z");
    pushUser(makeMember(person, person.bucket ?? 4, recent, person.licensed !== false));
  });

  let filler = 0;
  while (users.filter((user) => user.kind === "member" && !user.deleted).length < cfg.memberTarget) {
    const first = FIRST[filler % FIRST.length];
    const last = LAST[Math.floor(filler / FIRST.length) % LAST.length];
    filler += 1;
    const displayName = `${first} ${last}`;
    if (usedNames.has(displayName)) continue;
    const bucket = filler % 9 === 0 ? 0 : filler % 5 === 0 ? 1 : filler % 4 === 0 ? 2 : filler % 3 === 0 ? 3 : 4;
    const makeUnlicensed = unlicensed < cfg.unlicensedMemberTarget;
    if (makeUnlicensed) unlicensed += 1;
    const created = bucket === 4 && filler % 7 === 1 ? "2026-11-20T09:00:00Z" : "2024-06-15T09:00:00Z";
    pushUser(
      makeMember(
        { first, last, dept: cfg.depts[filler % cfg.depts.length], title: ["Specialist", "Coordinator", "Advisor", "Analyst", "Associate"][filler % 5], licensed: !makeUnlicensed },
        bucket,
        created,
        !makeUnlicensed,
      ),
    );
    if (filler > 5000) throw new Error("OneGovern data: ran out of names");
  }

  for (const guest of cfg.guests) {
    const displayName = `${guest.first} ${guest.last}`;
    pushUser({
      id: `u-${slug(displayName)}-guest`,
      displayName,
      email: `${guest.first}.${guest.last}@${guest.domain}`.toLowerCase(),
      department: "External",
      title: "Guest",
      kind: "guest",
      licensed: false,
      license: "Unlicensed",
      signIn: "allowed",
      lastSignIn: jitter(BUCKETS[guest.bucket], displayName),
      created: "2025-05-05T09:00:00Z",
      managerId: null,
      entraRoles: [],
      admin: false,
      deleted: false,
      analytics: { viewed: guest.bucket >= 3 ? 6 + Math.round(rand() * 10) : 1, created: 0, edited: guest.bucket >= 3 ? 2 : 0, shared: 0 },
      onedriveGb: null,
      groupIds: [],
      lens: [],
    });
  }

  for (const service of cfg.services) {
    pushUser({
      id: `u-${service.slug}`,
      displayName: service.title,
      email: `${service.slug}@${cfg.domain}`,
      department: "IT Systems",
      title: "Service account",
      kind: "service",
      licensed: false,
      license: "Unlicensed",
      signIn: "allowed",
      lastSignIn: jitter(BUCKETS[service.bucket], service.slug),
      created: service.created,
      managerId: null,
      entraRoles: [],
      admin: false,
      deleted: false,
      key: service.key,
      analytics: { viewed: 0, created: 0, edited: 0, shared: 0 },
      onedriveGb: null,
      groupIds: [],
      lens: [],
    });
  }

  for (const gone of cfg.deleted) {
    const displayName = `${gone.first} ${gone.last}`;
    pushUser({
      id: `u-deleted-${slug(displayName)}`,
      displayName,
      email: `${gone.first}.${gone.last}@${cfg.domain}`.toLowerCase(),
      department: gone.dept,
      title: "Former employee",
      kind: "member",
      licensed: false,
      license: "Unlicensed",
      signIn: "blocked",
      lastSignIn: jitter(BUCKETS[0], displayName),
      created: "2022-06-01T09:00:00Z",
      managerId: null,
      entraRoles: [],
      admin: false,
      deleted: true,
      analytics: { viewed: 0, created: 0, edited: 0, shared: 0 },
      onedriveGb: null,
      groupIds: [],
      lens: [],
    });
  }

  const byKey = new Map<string, User>();
  for (const user of users) if (user.key) byKey.set(user.key, user);
  const need = ["governance", "counsel", "partner", "finance", "people", "it", "breakglass", "recovery"];
  for (const key of need) assert(byKey.get(key), `${cfg.id} missing ${key}`);
  const counsel = byKey.get("counsel")!;
  const partner = byKey.get("partner")!;
  const governance = byKey.get("governance")!;
  const breakglass = byKey.get("breakglass")!;
  const recovery = byKey.get("recovery")!;

  for (const user of users) {
    if (user.admin || user.deleted) user.managerId = null;
    else if (user.kind === "guest") user.managerId = counsel.id;
    else if (user.kind === "service") user.managerId = breakglass.id;
    else user.managerId = partner.id;
  }

  const members = users.filter((user) => user.kind === "member" && !user.deleted);
  const guests = users.filter((user) => user.kind === "guest");
  const groups: Group[] = [];

  const addGroup = (group: Omit<Group, "memberIds" | "ownerIds" | "nestedGroupIds"> & { memberIds?: string[]; ownerIds?: string[]; nestedGroupIds?: string[] }) => {
    assert(!groups.some((row) => row.name === group.name), `duplicate group ${group.name}`);
    const memberIds = [...(group.memberIds ?? [])];
    const ownerIds = [...(group.ownerIds ?? [])];
    for (const ownerId of ownerIds) if (!memberIds.includes(ownerId)) memberIds.push(ownerId);
    const row: Group = {
      ...group,
      memberIds,
      ownerIds,
      nestedGroupIds: group.nestedGroupIds ?? [],
      email: group.type === "security" ? null : group.email,
    };
    groups.push(row);
    for (const memberId of memberIds) users.find((user) => user.id === memberId)?.groupIds.push(row.id);
  };

  const pick = (spec: { all?: boolean; dept?: string; admins?: boolean; keys?: string[]; guestCount?: number; count?: number }) => {
    const ids = new Set<string>();
    if (spec.all) members.forEach((user) => ids.add(user.id));
    if (spec.dept) members.filter((user) => user.department === spec.dept).forEach((user) => ids.add(user.id));
    if (spec.admins) members.filter((user) => user.admin).forEach((user) => ids.add(user.id));
    spec.keys?.forEach((key) => {
      const user = byKey.get(key);
      if (user) ids.add(user.id);
    });
    guests.slice(0, spec.guestCount ?? 0).forEach((user) => ids.add(user.id));
    members.slice(0, spec.count ?? 0).forEach((user) => ids.add(user.id));
    return [...ids];
  };

  const baseGroups = cfg.profile === "firm"
    ? [
        g("All Company", "m365", { all: true }, ["governance", "partner", "breakglass"], true, "Public", "General"),
        g("Partners", "m365", { keys: ["partner", "governance", "finance"] }, ["partner"], true, "Private", "Confidential"),
        g("Legal Practice", "m365", { dept: "Legal", guestCount: 2 }, ["counsel"], true, "Private", "Confidential"),
        g("Finance Close", "m365", { dept: "Finance" }, ["finance"], true, "Private", "Confidential"),
        g("Client Matter 4418", "m365", { keys: ["counsel", "partner"], guestCount: 1 }, ["counsel"], true, "Private", "Highly confidential"),
        g("People Team", "m365", { dept: "People" }, ["people"], true, "Private", "Confidential"),
        g("Brand Studio", "m365", { dept: "Marketing" }, ["brand"], true, "Private", "General"),
        g("Records Vault", "m365", { dept: "Records" }, ["records"], true, "Private", "Confidential"),
        g("Governance Reviewers", "security", { admins: true }, ["governance"], false, "Private", "Confidential"),
        g("Finance Controllers", "security", { dept: "Finance" }, ["finance"], false, "Private", "Confidential"),
        g("External Counsel", "security", { keys: ["counsel"], guestCount: 4 }, ["counsel"], false, "Private", "Confidential"),
        g("Directory Sync Admins", "security", { keys: ["breakglass", "it"] }, ["it"], false, "Private", "General"),
        g("Records Managers", "security", { dept: "Records" }, ["records"], false, "Private", "Confidential"),
        g("SharePoint Admins", "security", { keys: ["it", "breakglass"] }, ["it"], false, "Private", "General"),
        g("Guest Sponsors", "security", { keys: ["counsel", "people"] }, ["people"], false, "Private", "General"),
        g("All Staff Notices", "distribution", { all: true }, ["governance"], false, "Public", "General"),
        g("Billing Alerts", "distribution", { dept: "Finance" }, ["finance"], false, "Private", "General"),
        g("Compliance Mail", "mail-security", { admins: true }, ["governance"], false, "Private", "Confidential"),
        g("Security Alerts", "mail-security", { keys: ["it", "breakglass"] }, ["it"], false, "Private", "General"),
      ]
    : [
        g("All Staff", "m365", { all: true }, ["governance", "partner"], true, "Public", "General"),
        g("Clinicians", "m365", { dept: "Clinical" }, ["partner"], true, "Private", "Confidential"),
        g("Quality Circle", "m365", { dept: "Compliance", deptFallback: "Quality", guestCount: 1 }, ["counsel"], true, "Private", "Confidential"),
        g("Finance Close", "m365", { dept: "Finance" }, ["finance"], true, "Private", "Confidential"),
        g("People Team", "m365", { dept: "People" }, ["people"], true, "Private", "General"),
        g("Nursing Leadership", "m365", { keys: ["partner", "people"] }, ["partner"], true, "Private", "Confidential"),
        g("Governance Reviewers", "security", { admins: true }, ["governance"], false, "Private", "Confidential"),
        g("Finance Controllers", "security", { dept: "Finance" }, ["finance"], false, "Private", "Confidential"),
        g("Directory Sync Admins", "security", { keys: ["breakglass", "it"] }, ["it"], false, "Private", "General"),
        g("Guest Sponsors", "security", { keys: ["counsel", "people"], guestCount: 2 }, ["counsel"], false, "Private", "General"),
        g("All Staff Notices", "distribution", { all: true }, ["governance"], false, "Public", "General"),
        g("Compliance Mail", "mail-security", { admins: true }, ["governance"], false, "Private", "Confidential"),
      ];

  function g(
    name: string,
    type: GroupType,
    spec: { all?: boolean; dept?: string; deptFallback?: string; admins?: boolean; keys?: string[]; guestCount?: number },
    ownerKeys: string[],
    team: boolean,
    visibility: "Private" | "Public",
    sensitivity: string,
  ) {
    const dept = spec.dept && members.some((user) => user.department === spec.dept) ? spec.dept : spec.deptFallback;
    return {
      name,
      type,
      spec: { ...spec, dept },
      ownerKeys,
      team: type === "m365" ? team : false,
      visibility,
      sensitivity,
    };
  }

  for (const seed of baseGroups) {
    const ownerIds = seed.ownerKeys.map((key) => byKey.get(key)?.id).filter((id): id is string => Boolean(id));
    addGroup({
      id: `g-${slug(seed.name)}`,
      name: seed.name,
      email: mail(seed.name, cfg.domain),
      type: seed.type,
      visibility: seed.visibility,
      created: "2024-04-16T10:00:00Z",
      description: `${seed.name} for ${cfg.name}.`,
      team: seed.team,
      sensitivity: seed.sensitivity,
      memberIds: pick(seed.spec),
      ownerIds,
    });
  }

  const legal = groups.find((group) => group.name === "Legal Practice" || group.name === "Quality Circle");
  const allCompany = groups.find((group) => group.name === "All Company" || group.name === "All Staff");
  if (legal && allCompany) allCompany.nestedGroupIds = [legal.id];

  let ownerlessLeft = cfg.ownerlessGroups;
  const pad = (type: GroupType, label: (index: number) => string) => {
    let index = 1;
    while (groups.filter((group) => group.type === type).length < cfg.groupTargets[type]) {
      const name = label(index);
      index += 1;
      const owners = type === "security" && ownerlessLeft > 0 ? [] : [governance.id];
      if (owners.length === 0) ownerlessLeft -= 1;
      const sample = members.slice(index, index + 4).map((user) => user.id);
      addGroup({
        id: `g-${slug(name)}`,
        name,
        email: mail(name, cfg.domain),
        type,
        visibility: "Private",
        created: new Date(Date.UTC(2023 + (index % 3), index % 12, 6 + (index % 18), 10)).toISOString(),
        description: `${name} for ${cfg.name}.`,
        team: type === "m365",
        sensitivity: "General",
        memberIds: sample.length ? sample : [governance.id],
        ownerIds: owners,
      });
      if (index > 80) break;
    }
  };
  pad("security", (index) => (cfg.profile === "firm" ? `Matter readers ${index}` : `Unit readers ${index}`));
  pad("m365", (index) => (cfg.profile === "firm" ? `Project workspace ${index}` : `Department team ${index}`));
  pad("distribution", (index) => `Notices ${index}`);
  pad("mail-security", (index) => `Security mail ${index}`);

  const sites: Site[] = [];
  const seeds = cfg.profile === "firm" ? firmSites() : clinicSites();
  const activeGuest = guests.find((user) => user.lastSignIn && user.lastSignIn > "2026-11-01") ?? guests[0];

  for (const seed of seeds) {
    const owner = seed.owner ? byKey.get(seed.owner) : undefined;
    if (seed.owner) assert(owner, `missing owner ${seed.owner} for ${seed.name}`);
    const permissions = [];
    if (owner) {
      permissions.push({ id: `${seed.id}-admin`, name: owner.displayName, principalType: "User" as const, role: "Full control", via: "Primary admin" });
    } else {
      permissions.push({ id: `${seed.id}-members`, name: "Site members", principalType: "SharePoint group" as const, role: "Edit", via: "Site members group" });
    }
    permissions.push({ id: `${seed.id}-all`, name: allCompany?.name ?? "All Staff", principalType: "Group" as const, role: "Read", via: "Microsoft 365 group" });
    if (seed.externalUsers > 0 && activeGuest) {
      permissions.push({ id: `${seed.id}-guest`, name: activeGuest.displayName, principalType: "User" as const, role: "Edit", via: "Direct guest" });
    }
    for (const objectName of seed.unique) {
      permissions.push({ id: `${seed.id}-${slug(objectName)}`, name: counsel.displayName, principalType: "User" as const, role: "Edit", via: `Unique permission on ${objectName}` });
    }
    sites.push({
      id: seed.id,
      name: seed.name,
      path: seed.path,
      kind: seed.kind,
      template: seed.template,
      primaryAdminId: owner?.id ?? null,
      lastModified: seed.lastModified,
      created: seed.created,
      storageGb: seed.weight,
      inactiveGb: seed.inactive,
      sharing: seed.sharing,
      lifecycle: {
        ownerId: owner?.id ?? null,
        policy: seed.policy,
        reviewDue: seed.reviewDue,
        keptUntil: seed.keptUntil,
        workspaceReview: seed.review,
      },
      permissions,
      activity30d: seed.activity,
      counts: {
        users: seed.reach,
        anonymousLinks: seed.anon,
        externalUsers: seed.externalUsers,
        uniquePermissions: seed.unique.length,
        companyLinks: seed.company,
        everyoneShares: seed.everyone,
        externalShares: seed.externalShares,
      },
    });
  }

  members.filter((user) => user.licensed).slice(0, cfg.onedrive).forEach((user) => {
    sites.push({
      id: `od-${user.id}`,
      name: `OneDrive — ${user.displayName}`,
      path: `/personal/${user.email.replace(/[@.]/g, "_")}`,
      kind: "onedrive",
      template: "OneDrive",
      primaryAdminId: user.id,
      lastModified: user.lastSignIn ?? user.created,
      created: user.created,
      storageGb: 0.35,
      inactiveGb: 0.08,
      sharing: "org",
      lifecycle: { ownerId: user.id, policy: null, reviewDue: null, keptUntil: null, workspaceReview: "Personal storage is not part of workspace review." },
      permissions: [{ id: `od-perm-${user.id}`, name: user.displayName, principalType: "User", role: "Owner", via: "Personal storage" }],
      activity30d: { views: 12, edits: 3, shares: 0 },
      counts: { users: 1, anonymousLinks: 0, externalUsers: 0, uniquePermissions: 0, companyLinks: 0, everyoneShares: 0, externalShares: 0 },
    });
  });

  const storage = normalize(sites.map((row) => row.storageGb), cfg.summary.totalStorageGb);
  const inactive = normalize(sites.map((row) => row.inactiveGb), cfg.summary.inactiveStorageGb);
  sites.forEach((row, index) => {
    row.storageGb = storage[index];
    row.inactiveGb = inactive[index];
  });

  const grant = (row: Site, role: string, via: string, used: boolean, unique: LensGrant["unique"] = []): LensGrant => ({
    siteId: row.id,
    siteName: row.name,
    role,
    via,
    used,
    lastUsed: used ? "2026-12-04T15:02:00Z" : null,
    unique,
  });

  const matter = sites.find((row) => row.id === "s-matter") ?? sites[0];
  const legalSite = sites.find((row) => row.id === "s-legal" || row.id === "s-quality") ?? sites[1];
  const financeSite = sites.find((row) => row.id === "s-finance") ?? sites[2];
  counsel.lens = [
    grant(matter, "Edit", cfg.profile === "firm" ? "Client Matter 4418 group" : "Quality Circle", true, [{ object: "Contracts/Redlines", permission: "Edit" }]),
    grant(legalSite, "Full control", "Primary admin", true),
    grant(financeSite, "Read", "Direct — not used in this period", false, [{ object: "Board pack.pdf", permission: "Read" }]),
  ];
  users.forEach((user, index) => {
    if (user.id === counsel.id || user.deleted || user.kind === "service") return;
    const first = sites[index % sites.length];
    const second = sites[(index + 4) % sites.length];
    user.lens = [grant(first, user.admin ? "Full control" : "Edit", "Group membership", true)];
    if (user.kind === "member") user.lens.push(grant(second, "Read", "Group membership", index % 2 === 0));
  });

  const files: GovernedFile[] = (cfg.profile === "firm" ? firmFiles() : clinicFiles()).map((seed, index) => {
    const home = sites.find((row) => row.id === seed.site);
    const owner = byKey.get(seed.owner) ?? counsel;
    assert(home, `file site ${seed.site}`);
    return {
      id: `file-${index + 1}`,
      name: seed.name,
      siteId: home.id,
      siteName: home.name,
      sensitivity: seed.sensitivity,
      sizeMb: seed.sizeMb,
      lastAccess: seed.lastAccess,
      created: seed.created,
      shared: seed.shared,
      ownerId: owner.id,
      ownerName: owner.displayName,
      duplicateOf: seed.duplicateOf ?? null,
      note: seed.note ?? (seed.duplicateOf ? `Same bytes as ${seed.duplicateOf}.` : null),
    };
  });

  const exposure: ExposureItem[] = files
    .filter((row) => row.shared === "Everyone" || row.shared === "Everyone except external users" || row.shared === "Anonymous link")
    .map((row) => ({
      id: `exp-${row.id}`,
      fileId: row.id,
      name: row.name,
      siteId: row.siteId,
      siteName: row.siteName,
      scope: row.shared as ExposureItem["scope"],
      sharedBy: row.ownerName,
      sharedAt: row.lastAccess ?? row.created,
      owner: row.ownerName,
    }));

  const groupName = groups.find((group) => group.name === "Legal Practice" || group.name === "Quality Circle")?.name ?? groups[0].name;
  const externalFile = files.find((row) => row.shared === "External") ?? files[0];
  const everyoneFile = files.find((row) => row.shared === "Everyone") ?? files[0];
  const removedAnon = files.find((row) => row.shared === "Internal" && row.name.includes("board")) ?? files[0];
  const blocked = users.find((user) => user.signIn === "blocked" && !user.deleted);
  const activeGuestUser = guests[0];

  const events: AuditEvent[] = [
    ev("e1", "2026-11-18T14:22:00Z", "Added to group", "permission", governance, groupName, null, "Microsoft Entra ID", null, `${members[8]?.displayName ?? "A colleague"} was added to ${groupName}.`),
    ev("e2", "2026-11-18T16:05:00Z", "Sharing link updated", "permission", counsel, externalFile.name, externalFile.siteId, externalFile.siteName, null, "The link now allows existing guests to edit."),
    ev("e3", "2026-11-18T16:40:00Z", "Anonymous link removed", "permission", breakglass, removedAnon.name, removedAnon.siteId, removedAnon.siteName, null, "The anonymous link was removed. The file stays internal."),
    ev("e4", "2026-11-22T09:10:00Z", "Sharing invitation sent", "permission", partner, activeGuestUser.displayName, matter.id, matter.name, null, `${activeGuestUser.displayName} (${activeGuestUser.email}) was invited to ${matter.name}.`),
    ev("e5", "2026-11-25T11:02:00Z", "Permission removed", "permission", governance, blocked ? blocked.displayName : "Former account", financeSite.id, financeSite.name, null, "Direct access was removed. Group access is reviewed in Sweep."),
    ev("e6", "2026-12-01T08:44:00Z", "Unique permission added", "permission", counsel, "Contracts/Redlines", matter.id, matter.name, null, "Inheritance was broken on this folder."),
    ev("e7", "2026-12-03T15:18:00Z", "Company link created", "permission", partner, everyoneFile.name, everyoneFile.siteId, everyoneFile.siteName, null, "A link for everyone in the organization was created."),
    ev("e8", "2026-12-06T02:20:00Z", "Sweep dry run recorded", "permission", null, "Stale access", null, "OneGovern", null, "The weekly dry run found candidates and changed nothing."),
    ev("e9", "2026-12-05T13:12:00Z", "File edited", "activity", counsel, externalFile.name, externalFile.siteId, externalFile.siteName, null, "Edited in Word for the web."),
    ev("e10", "2026-12-06T09:40:00Z", "File accessed", "activity", activeGuestUser, externalFile.name, externalFile.siteId, externalFile.siteName, null, "Opened by a guest."),
    ev("e11", "2026-12-02T11:05:00Z", "File downloaded", "activity", partner, removedAnon.name, removedAnon.siteId, removedAnon.siteName, null, "Downloaded a copy."),
    ev("e12", "2026-11-13T10:16:00Z", "File previewed", "activity", governance, files[1].name, files[1].siteId, files[1].siteName, null, "Previewed in SharePoint."),
    ev("e13", "2026-11-19T18:02:00Z", "File deleted", "activity", counsel, "Superseded closing binder", matter.id, matter.name, "The file was deleted before a longer name was stored. The site is known.", "Deleted from the matter library."),
    ev("e14", "2026-12-04T16:48:00Z", "Folder modified", "activity", financeSite.primaryAdminId ? byKey.get("finance")! : governance, "Close workbook", financeSite.id, financeSite.name, null, "A folder in the library was renamed."),
    ev("e15", "2026-11-11T08:30:00Z", "Sharing set", "activity", counsel, everyoneFile.name, everyoneFile.siteId, everyoneFile.siteName, null, "Sharing changed. The current scope is on the Exposure page."),
  ];

  function ev(
    id: string,
    at: string,
    operation: string,
    category: "permission" | "activity",
    actor: User | null,
    objectName: string,
    siteId: string | null,
    siteName: string,
    objectNote: string | null,
    detail: string,
  ): AuditEvent {
    return { id, at, operation, category, actorId: actor?.id ?? null, actorName: actor?.displayName ?? "OneGovern sweep", objectName, objectNote, siteId, siteName, detail };
  }

  const guestActivity: GuestEvent[] = [];
  guests.forEach((guest, index) => {
    const recent = Boolean(guest.lastSignIn && guest.lastSignIn >= "2026-11-07");
    const target = files[index % files.length];
    guestActivity.push({
      id: `ga-${guest.id}-1`,
      userId: guest.id,
      guest: guest.displayName,
      email: guest.email,
      action: recent ? "Edited" : "Viewed",
      file: target.name,
      siteName: target.siteName,
      at: recent ? "2026-12-03T16:24:00Z" : "2026-08-18T11:05:00Z",
    });
    if (recent) {
      guestActivity.push({
        id: `ga-${guest.id}-2`,
        userId: guest.id,
        guest: guest.displayName,
        email: guest.email,
        action: "Downloaded",
        file: externalFile.name,
        siteName: externalFile.siteName,
        at: "2026-12-01T09:14:00Z",
      });
    }
  });

  const policies: Policy[] = [
    pol("retention", cfg.profile === "firm" ? "Client files retained 7 years" : "Clinical records retained 6 years", "Retention", "enforce", true, cfg.profile === "firm" ? 62400 : 4200, cfg.profile === "firm" ? 8.1 : 0.8, "files in scope", null, "Keeps client or clinical files for the retention period, then asks an owner to archive or delete."),
    pol("anyone", "Block anyone links on finance", "Sharing", "enforce", true, 0, null, "current violations", null, "Stops new anyone-links on finance sites. Existing links are listed on Exposure."),
    pol("broad", "Broad sharing review", "Sharing", "enforce", true, null, null, "items", "exposure", "Matches files shared with everyone or by an anonymous link."),
    pol("cold", "Archive cold files after 180 days", "Lifecycle", "preview", true, null, null, "files", "cold", "Preview only. Uses the same cold definition as Overview and Inactivity."),
    pol("owner", "Owner required on team sites", "Ownership", "enforce", true, null, null, "sites", "ownerless", "A team or group site without an owner fails this policy."),
    pol("guests", "Guest access review every 90 days", "Guests", "enforce", true, null, null, "guests", "inactive-guests", "Uses the inactive-people threshold from Settings. It does not change the cold-file definition."),
    pol("labels", "Sensitivity label on client documents", "Sensitivity", "preview", true, cfg.profile === "firm" ? 1204 : 86, null, "unlabeled files", null, "Preview of files in client libraries that have no label."),
    pol("large", "Large file watch, over 1 GB", "Lifecycle", "preview", false, cfg.profile === "firm" ? 3 : 1, null, "files", null, "Disabled. Turn it on to flag very large files."),
  ];

  function pol(
    id: string,
    name: string,
    category: Policy["category"],
    mode: Policy["mode"],
    enabled: boolean,
    matchFiles: number | null,
    matchGb: number | null,
    matchLabel: string,
    derived: Policy["derived"],
    description: string,
  ): Policy {
    return { id, name, description, enabled, mode, category, matchFiles, matchGb, matchLabel, lastPreview: "2026-12-07T06:40:00Z", derived };
  }

  const campaigns: Campaign[] = [];
  const reviewer = counsel.displayName;
  campaigns.push({
    id: "camp-guests",
    name: cfg.profile === "firm" ? "Q4 guest access" : "Q4 vendor guest access",
    status: "in-progress",
    due: "2026-12-18T17:00:00Z",
    owner: governance.displayName,
    scope: "Every guest account",
    cadence: "Every 90 days",
    items: guests.map((guest, index) => ({
      id: `gi-${guest.id}`,
      subject: `${guest.displayName} · ${guest.email}`,
      type: "Guest",
      risk: guest.lastSignIn && guest.lastSignIn < "2026-09-01" ? "High" : "Medium",
      reviewer,
      decision: index < 3 ? "pending" : index % 2 === 0 ? "approve" : "revoke",
      note: index < 3 ? "Waiting on the reviewer." : "Decided in this campaign.",
    })),
  });
  campaigns.push({
    id: "camp-unique",
    name: "Unique permissions on finance",
    status: "in-progress",
    due: "2026-12-12T17:00:00Z",
    owner: byKey.get("finance")!.displayName,
    scope: financeSite.name,
    cadence: "Once",
    items: [
      { id: "uq-1", subject: "Board pack.pdf · Read · direct", type: "Unique permission", risk: "Medium", reviewer: byKey.get("finance")!.displayName, decision: "pending", note: "Granted directly, with no recent activity." },
      { id: "uq-2", subject: "Rate exceptions · Edit · broken inheritance", type: "Unique permission", risk: "High", reviewer: byKey.get("finance")!.displayName, decision: "pending", note: "Inheritance is broken." },
      { id: "uq-3", subject: "Close folder · Edit · group", type: "Group access", risk: "Low", reviewer: byKey.get("finance")!.displayName, decision: "approve", note: "Still required for the close." },
    ],
  });
  const ownerlessSites = sites.filter((row) => row.kind !== "onedrive" && !row.lifecycle.ownerId);
  campaigns.push({
    id: "camp-owners",
    name: "Ownerless sites",
    status: "scheduled",
    due: "2027-01-09T17:00:00Z",
    owner: governance.displayName,
    scope: "Sites with no owner",
    cadence: "Monthly",
    items: ownerlessSites.map((row) => ({
      id: `os-${row.id}`,
      subject: row.name,
      type: "Site",
      risk: "High" as const,
      reviewer: governance.displayName,
      decision: "pending" as const,
      note: "Campaign has not started.",
    })),
  });
  campaigns.push({
    id: "camp-done",
    name: "September partner sites",
    status: "completed",
    due: "2026-09-30T17:00:00Z",
    owner: partner.displayName,
    scope: "Partner workspaces",
    cadence: "Quarterly",
    items: [
      { id: "done-1", subject: sites[3]?.name ?? "Board portal", type: "Site", risk: "Low", reviewer: partner.displayName, decision: "approve", note: "Owner confirmed." },
      { id: "done-2", subject: "Old project visitors", type: "Group", risk: "Medium", reviewer: partner.displayName, decision: "revoke", note: "Access removed after the review." },
    ],
  });

  const templates: ProvTemplate[] = cfg.profile === "firm"
    ? [
        tpl("tpl-matter", "Client matter workspace", "A private team site, a Microsoft 365 group, a 7-year retention label and guest access off until counsel asks.", ["Team site", "Microsoft 365 group", "Retention label", "Owners required"], "Counsel, then governance admin", "Confidential", 36),
        tpl("tpl-dept", "Department team", "An internal team for a department, with two owners and no guest sharing.", ["Team site", "Two owners", "Org-only sharing"], "Department lead", "General", 14),
        tpl("tpl-project", "Project with guests", "A project site that can invite existing guests after approval.", ["Team site", "Existing guests", "90-day guest review"], "Governance admin", "Confidential", 9),
      ]
    : [
        tpl("tpl-matter", "Department workspace", "An internal team with two owners and org-only sharing.", ["Team site", "Two owners", "Org-only sharing"], "Department lead", "General", 11),
        tpl("tpl-dept", "Quality workspace", "A compliance site with a required owner and a sensitivity label.", ["Team site", "Sensitivity label", "Owner required"], "Privacy officer", "Confidential", 4),
        tpl("tpl-project", "Vendor project", "A project that can include existing guests after approval.", ["Team site", "Existing guests", "90-day guest review"], "Governance admin", "Confidential", 3),
      ];

  function tpl(id: string, name: string, description: string, includes: string[], approval: string, sensitivity: string, used: number): ProvTemplate {
    return { id, name, description, includes, approval, sensitivity, used };
  }

  const requests: ProvRequest[] = [
    req("req-1", cfg.profile === "firm" ? "Matter 4490 — Hale" : "Imaging admin refresh", "tpl-matter", members[6]?.displayName ?? governance.displayName, "pending", "2026-12-06T09:12:00Z", "Needed for a new engagement. No guests on day one.", counsel.displayName),
    req("req-2", cfg.profile === "firm" ? "Summer associate team" : "Nursing education team", "tpl-dept", byKey.get("people")!.displayName, "approved", "2026-12-04T11:00:00Z", "Internal only.", byKey.get("people")!.displayName),
    req("req-3", "Vendor room", "tpl-project", partner.displayName, "provisioned", "2026-11-20T08:30:00Z", "Existing guests from the vendor only.", partner.displayName),
    req("req-4", "Public brochure site", "tpl-project", members[4]?.displayName ?? partner.displayName, "rejected", "2026-11-28T14:40:00Z", "Asked for anyone-link sharing.", governance.displayName),
  ];

  function req(id: string, name: string, templateId: string, requester: string, status: ProvRequest["status"], submitted: string, justification: string, owner: string): ProvRequest {
    const templateName = templates.find((row) => row.id === templateId)?.name ?? templateId;
    return { id, name, templateId, templateName, requester, status, submitted, justification, owner };
  }

  const alertRules: AlertRule[] = [
    rule("ar-anyone", "Anyone link created", "A new anyone-link or anonymous link appears.", true, "Critical", "Email and Teams"),
    rule("ar-guest", "Guest inactive", "A guest passes the inactive threshold and still has access.", true, "High", "Email digest"),
    rule("ar-owner", "Site has no owner", "A team or group site loses its last owner.", true, "High", "Email and Teams"),
    rule("ar-sweep", "Blocked account still has access", "Sweep finds a blocked or deleted account with grants.", true, "High", "Email"),
    rule("ar-download", "Large anonymous download", "An anonymous link is used to download more than 100 files.", false, "Critical", "Email and Teams"),
    rule("ar-preview", "Policy preview drift", "A preview policy match count moves more than 10% in a week.", true, "Medium", "Weekly digest"),
  ];

  function rule(id: string, name: string, description: string, enabled: boolean, severity: AlertRule["severity"], channel: string): AlertRule {
    return { id, name, description, enabled, severity, channel };
  }

  const alerts: AlertItem[] = [
    alert("al-1", "ar-anyone", "Anonymous link on " + (files.find((row) => row.shared === "Anonymous link")?.name ?? "a file"), "Created in the last week. Exposure lists the current link.", "2026-12-06T15:12:00Z", "Critical", "/access/exposure", false),
    alert("al-2", "ar-guest", "Guests are past the inactive threshold", "They still have group access. Outsider uses the same threshold as the Users directory.", "2026-12-07T06:12:00Z", "High", "/access/outsider", false),
    alert("al-3", "ar-owner", "Sites have no owner", "Lifecycle lists them. Assigning an owner clears the finding.", "2026-12-07T06:20:00Z", "High", "/govern/lifecycle", false),
    alert("al-4", "ar-sweep", "Blocked or deleted accounts still have access", "Sweep has the candidate list. Live removal is off.", "2026-12-06T02:20:00Z", "High", "/access/sweep", false),
    alert("al-5", "ar-preview", "Cold-file preview refreshed", "The match count uses the shared cold definition.", "2026-12-05T06:40:00Z", "Medium", "/data/policies", true),
    alert("al-6", "ar-anyone", "Company link created", `${everyoneFile.name} is shared with everyone in the organization.`, "2026-12-03T15:18:00Z", "High", "/access/exposure", true),
  ];

  function alert(id: string, ruleId: string, title: string, detail: string, at: string, severity: AlertItem["severity"], href: string, acknowledged: boolean): AlertItem {
    return { id, ruleId, title, detail, at, severity, href, acknowledged };
  }

  const mirrorTemplates: MirrorTemplate[] = (cfg.profile === "firm"
    ? [
        ["Legal associate starter", "Counsel", ["Legal workspace · Edit", "Knowledge base · Read", "Matter group · member"]],
        ["Finance reviewer", "Finance manager", ["Finance close · Read", "Vendor contracts · Read"]],
        ["Client matter contributor", "Counsel", ["Client Matter 4418 · Edit", "Client intake · Edit"]],
        ["Records reader", "Records manager", ["Records vault · Read", "Compliance archive · Read"]],
        ["External counsel, limited", "Counsel", ["Client Matter 4418 · Edit on one folder", "No group ownership"]],
      ]
    : [
        ["Clinician starter", "Medical director", ["Nursing leadership · Edit", "Clinical policies · Read"]],
        ["Finance reviewer", "Finance manager", ["Finance close · Read", "Vendor contracts · Read"]],
        ["Site contributor", "Privacy officer", ["Quality and compliance · Edit"]],
        ["Compliance reader", "Privacy officer", ["Clinical policies · Read", "Quality and compliance · Read"]],
        ["Vendor guest, limited", "Finance manager", ["Vendor contracts · Edit on one folder"]],
      ]).map((row, index) => ({
    id: `mt-${index + 1}`,
    name: row[0] as string,
    description: `Saved from ${row[1] as string}. Applying it copies these grants and nothing else.`,
    source: row[1] as string,
    grants: (row[2] as string[]).map((object) => ({ object, role: object.includes("Read") ? "Read" : "Edit" })),
    updated: "2026-11-02T10:00:00Z",
  }));

  const mirrorRuns: MirrorRun[] = [
    { id: "mr-1", at: "2026-11-12T09:24:00Z", source: mirrorTemplates[0].name, targets: [members[5]?.displayName ?? "Associate"], mode: "apply", outcome: "Succeeded", grants: mirrorTemplates[0].grants.length, actor: governance.displayName },
    { id: "mr-2", at: "2026-11-20T14:02:00Z", source: counsel.displayName, targets: [members[7]?.displayName ?? "Associate", members[9]?.displayName ?? "Associate"], mode: "dry-run", outcome: "Dry run", grants: counsel.lens.length, actor: governance.displayName },
    { id: "mr-3", at: "2026-12-02T08:16:00Z", source: mirrorTemplates[1].name, targets: [byKey.get("finance")!.displayName], mode: "apply", outcome: "Succeeded", grants: mirrorTemplates[1].grants.length, actor: breakglass.displayName },
  ];

  const userCount = users.filter((user) => !user.deleted).length;
  const connectors: Connector[] = [
    { id: "entra", name: "Microsoft Entra ID", status: "healthy", lastSuccess: "2026-12-07T11:29:00Z", lagMinutes: 4, records: `${userCount} accounts`, detail: "Directory, sign-in and licenses." },
    { id: "spo", name: "SharePoint and OneDrive", status: "healthy", lastSuccess: "2026-12-07T11:15:00Z", lagMinutes: 18, records: `${cfg.summary.totalFiles.toLocaleString("en-US")} files`, detail: "Inventory used by Data Sentinel. Classification is precomputed." },
    { id: "audit", name: "Unified audit log", status: "healthy", lastSuccess: "2026-12-07T11:21:00Z", lagMinutes: 12, records: `${events.length} events in the open window`, detail: "Trail and Activity Explorer both read this feed." },
    { id: "teams", name: "Microsoft Teams", status: "healthy", lastSuccess: "2026-12-07T11:11:00Z", lagMinutes: 22, records: `${groups.filter((group) => group.team).length} team-connected groups`, detail: "Team membership and ownership." },
    cfg.labelConnectorError
      ? { id: "labels", name: "Sensitivity labels", status: "error", lastSuccess: "2026-12-06T02:11:00Z", lagMinutes: null, records: "Labels unavailable", detail: "The labels request timed out after 30 seconds. Retry it. File inventory is unaffected." }
      : { id: "labels", name: "Sensitivity labels", status: "healthy", lastSuccess: "2026-12-07T11:00:00Z", lagMinutes: 33, records: "Labels current", detail: "Labels used by File intelligence." },
    { id: "storage", name: "Storage metrics", status: "healthy", lastSuccess: "2026-12-07T10:58:00Z", lagMinutes: 35, records: "31 of 31 daily buckets", detail: "Storage history is complete for 7 Nov through 7 Dec." },
  ];

  const reportRuns: ReportRun[] = [
    { id: "rr-1", reportId: "user-activity", name: "User activity", status: "Succeeded", requestedAt: "2026-12-06T09:00:00Z", finishedAt: "2026-12-06T09:00:40Z", rows: 128, scope: counsel.displayName, error: null },
    { id: "rr-2", reportId: "permissions-matrix", name: "Permissions matrix", status: "Succeeded", requestedAt: "2026-12-05T15:12:00Z", finishedAt: "2026-12-05T15:12:55Z", rows: matter.permissions.length + 12, scope: matter.name, error: null },
    cfg.failedReport
      ? { id: "rr-3", reportId: "external-content", name: "Externally shared content", status: "Failed", requestedAt: "2026-12-04T11:08:00Z", finishedAt: "2026-12-04T11:08:30Z", rows: null, scope: "All sites", error: "The export worker lost its connection. Retry the run." }
      : { id: "rr-3", reportId: "external-content", name: "Externally shared content", status: "Succeeded", requestedAt: "2026-12-04T11:08:00Z", finishedAt: "2026-12-04T11:08:50Z", rows: exposure.length, scope: "All sites", error: null },
  ];

  const roleAssignments: RoleAssignment[] = [
    { id: "ra-1", person: governance.displayName, email: governance.email, role: "Governance admin", scope: "Whole tenant", granted: "2024-01-08T00:00:00Z" },
    { id: "ra-2", person: breakglass.displayName, email: breakglass.email, role: "Governance admin", scope: "Whole tenant", granted: "2024-01-08T00:00:00Z" },
    { id: "ra-3", person: byKey.get("finance")!.displayName, email: byKey.get("finance")!.email, role: "Site owner delegate", scope: "Finance sites", granted: "2025-02-01T00:00:00Z" },
    { id: "ra-4", person: counsel.displayName, email: counsel.email, role: "Access reviewer", scope: "Guest reviews", granted: "2025-06-01T00:00:00Z" },
    { id: "ra-5", person: members.find((user) => !user.admin && user.department === (cfg.profile === "firm" ? "Records" : "Quality"))?.displayName ?? partner.displayName, email: members.find((user) => !user.admin && user.department === (cfg.profile === "firm" ? "Records" : "Quality"))?.email ?? partner.email, role: "Auditor", scope: "Whole tenant, read only", granted: "2025-09-01T00:00:00Z" },
    { id: "ra-6", person: byKey.get("it")!.displayName, email: byKey.get("it")!.email, role: "Helpdesk", scope: "Sign-in help. No permission changes.", granted: "2025-03-01T00:00:00Z" },
  ];

  const liveMembers = users.filter((user) => user.kind === "member" && !user.deleted);
  assert(liveMembers.length === cfg.memberTarget, `${cfg.id} members ${liveMembers.length}`);
  assert(liveMembers.filter((user) => !user.licensed).length === cfg.unlicensedMemberTarget, `${cfg.id} unlicensed members`);
  assert(groups.filter((group) => group.name === "Directory Sync Admins").length === 1, "duplicate sync group");
  (Object.keys(cfg.groupTargets) as GroupType[]).forEach((type) => {
    assert(groups.filter((group) => group.type === type).length === cfg.groupTargets[type], `${type} count`);
  });
  assert(new Set(groups.map((group) => group.name)).size === groups.length, "group names");
  assert(groups.filter((group) => group.ownerIds.length === 0).length === cfg.ownerlessGroups, "ownerless groups");
  assert(groups.every((group) => (group.type === "security" ? group.email === null : Boolean(group.email))), "group email");
  for (const row of sites) {
    assert(row.permissions.length > 0, `${row.name} permissions`);
    if (row.primaryAdminId) assert(row.permissions.some((permission) => permission.via === "Primary admin" || permission.via === "Personal storage"), row.name);
  }
  fileBreakdown(cfg.summary);
  assert(buildSeries(cfg.summary.totalStorageGb, cfg.rng).length === 31, "series");
  const storageSum = Math.round(sites.reduce((sum, row) => sum + row.storageGb, 0) * 100);
  assert(storageSum === Math.round(cfg.summary.totalStorageGb * 100), `storage ${storageSum}`);
  const inactiveSum = Math.round(sites.reduce((sum, row) => sum + row.inactiveGb, 0) * 100);
  assert(inactiveSum === Math.round(cfg.summary.inactiveStorageGb * 100), `inactive storage ${inactiveSum}`);

  return {
    id: cfg.id,
    name: cfg.name,
    short: cfg.short,
    domain: cfg.domain,
    sharePointHost: cfg.sharePointHost,
    region: cfg.region,
    previousScore: cfg.previousScore,
    summary: cfg.summary,
    series: buildSeries(cfg.summary.totalStorageGb, cfg.rng),
    users,
    groups,
    sites,
    files,
    events,
    policies,
    campaigns,
    provTemplates: templates,
    requests,
    alertRules,
    alerts,
    mirrorTemplates,
    mirrorRuns,
    exposure,
    guestActivity,
    reportCatalog: REPORTS,
    reportRuns,
    connectors,
    roleAssignments,
    breakGlassIds: [breakglass.id, recovery.id],
    scans: {
      outsider: "2026-12-07T06:12:00Z",
      exposure: "2026-12-07T06:14:00Z",
      sweep: "2026-12-06T02:14:00Z",
      lens: "2026-12-06T22:40:00Z",
    },
  };
}
