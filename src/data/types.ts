export type AppRole = "governance-admin" | "auditor" | "site-owner";
export type UserKind = "member" | "guest" | "service";
export type SignInState = "allowed" | "blocked";
export type GroupType = "security" | "m365" | "distribution" | "mail-security";
export type SiteKind = "team" | "m365" | "sharepoint" | "onedrive";
export type SharingMode = "org" | "existing-guests" | "new-guests" | "anyone";
export type ActivityClass = "hot" | "warm" | "cool" | "cold" | "never";
export type Sensitivity = "Public" | "General" | "Confidential" | "Highly confidential";
export type ShareState = "Internal" | "External" | "Everyone" | "Everyone except external users" | "Anonymous link";

export interface LensGrant {
  siteId: string;
  siteName: string;
  role: string;
  via: string;
  used: boolean;
  lastUsed: string | null;
  unique: { object: string; permission: string }[];
}

export interface User {
  id: string;
  displayName: string;
  email: string;
  department: string;
  title: string;
  kind: UserKind;
  licensed: boolean;
  license: string;
  signIn: SignInState;
  lastSignIn: string | null;
  created: string;
  managerId: string | null;
  entraRoles: string[];
  admin: boolean;
  deleted: boolean;
  key?: string;
  analytics: { viewed: number; created: number; edited: number; shared: number };
  onedriveGb: number | null;
  groupIds: string[];
  lens: LensGrant[];
}

export interface Group {
  id: string;
  name: string;
  email: string | null;
  type: GroupType;
  visibility: "Private" | "Public";
  created: string;
  description: string;
  ownerIds: string[];
  memberIds: string[];
  nestedGroupIds: string[];
  team: boolean;
  sensitivity: string;
}

export interface SitePermission {
  id: string;
  name: string;
  principalType: "User" | "Group" | "SharePoint group";
  role: string;
  via: string;
}

export interface Site {
  id: string;
  name: string;
  path: string;
  kind: SiteKind;
  template: string;
  primaryAdminId: string | null;
  lastModified: string;
  created: string;
  storageGb: number;
  inactiveGb: number;
  sharing: SharingMode;
  lifecycle: {
    ownerId: string | null;
    policy: string | null;
    reviewDue: string | null;
    keptUntil: string | null;
    workspaceReview: string;
  };
  permissions: SitePermission[];
  activity30d: { views: number; edits: number; shares: number };
  counts: {
    users: number;
    anonymousLinks: number;
    externalUsers: number;
    uniquePermissions: number;
    companyLinks: number;
    everyoneShares: number;
    externalShares: number;
  };
}

export interface FileSummary {
  totalFiles: number;
  totalStorageGb: number;
  hot: number;
  warm: number;
  cool: number;
  coldWithAccess: number;
  neverAccessed: number;
  neverOlderThanCold: number;
  inactiveStorageGb: number;
  assessedAt: string;
  scanAt: string;
  indexProcessed: number;
  indexStatus: "completed";
}

export interface SeriesPoint {
  date: string;
  accesses: number;
  modifications: number;
  downloads: number;
  storageGb: number;
}

export interface AuditEvent {
  id: string;
  at: string;
  operation: string;
  category: "permission" | "activity";
  actorId: string | null;
  actorName: string;
  objectName: string;
  objectNote: string | null;
  siteId: string | null;
  siteName: string;
  detail: string;
}

export interface GovernedFile {
  id: string;
  name: string;
  siteId: string;
  siteName: string;
  sensitivity: Sensitivity;
  sizeMb: number;
  lastAccess: string | null;
  created: string;
  shared: ShareState;
  ownerId: string;
  ownerName: string;
  duplicateOf: string | null;
  note: string | null;
}

export interface Policy {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  mode: "enforce" | "preview";
  category: "Retention" | "Sharing" | "Lifecycle" | "Ownership" | "Guests" | "Sensitivity";
  matchFiles: number | null;
  matchGb: number | null;
  matchLabel: string;
  lastPreview: string;
  derived: "cold" | "exposure" | "ownerless" | "inactive-guests" | null;
}

export interface ReviewItem {
  id: string;
  subject: string;
  type: string;
  risk: "High" | "Medium" | "Low";
  reviewer: string;
  decision: "pending" | "approve" | "revoke";
  note: string;
}

export interface Campaign {
  id: string;
  name: string;
  status: "in-progress" | "scheduled" | "completed";
  due: string;
  owner: string;
  scope: string;
  cadence: string;
  items: ReviewItem[];
}

export interface ProvTemplate {
  id: string;
  name: string;
  description: string;
  includes: string[];
  approval: string;
  sensitivity: string;
  used: number;
}

export interface ProvRequest {
  id: string;
  name: string;
  templateId: string;
  templateName: string;
  requester: string;
  status: "pending" | "approved" | "provisioned" | "rejected";
  submitted: string;
  justification: string;
  owner: string;
}

export interface AlertRule {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  severity: "Critical" | "High" | "Medium";
  channel: string;
}

export interface AlertItem {
  id: string;
  ruleId: string;
  title: string;
  detail: string;
  at: string;
  severity: "Critical" | "High" | "Medium";
  href: string;
  acknowledged: boolean;
}

export interface MirrorTemplate {
  id: string;
  name: string;
  description: string;
  source: string;
  grants: { object: string; role: string }[];
  updated: string;
}

export interface MirrorRun {
  id: string;
  at: string;
  source: string;
  targets: string[];
  mode: "apply" | "dry-run" | "add-only" | "replace";
  outcome: "Succeeded" | "Dry run" | "Failed" | "Partial" | "Rolled back" | "Scheduled";
  grants: number;
  actor: string;
}

export interface ExposureItem {
  id: string;
  fileId: string | null;
  name: string;
  siteId: string;
  siteName: string;
  scope: "Everyone" | "Everyone except external users" | "Anonymous link";
  sharedBy: string;
  sharedAt: string;
  owner: string;
}

export interface GuestEvent {
  id: string;
  userId: string;
  guest: string;
  email: string;
  action: string;
  file: string;
  siteName: string;
  at: string;
}

export interface ReportDefinition {
  id: string;
  name: string;
  area: "AccessCTRL" | "Data Sentinel" | "Governance";
  description: string;
  needs: ("user" | "site" | "range")[];
}

export interface ReportRun {
  id: string;
  reportId: string;
  name: string;
  status: "Succeeded" | "Running" | "Failed";
  requestedAt: string;
  finishedAt: string | null;
  rows: number | null;
  scope: string;
  error: string | null;
}

export interface Connector {
  id: string;
  name: string;
  status: "healthy" | "warning" | "error";
  lastSuccess: string | null;
  lagMinutes: number | null;
  records: string;
  detail: string;
}

export interface RoleAssignment {
  id: string;
  person: string;
  email: string;
  role: "Governance admin" | "Auditor" | "Site owner delegate" | "Access reviewer" | "Helpdesk";
  scope: string;
  granted: string;
}

export interface Tenant {
  id: string;
  name: string;
  short: string;
  domain: string;
  sharePointHost: string;
  region: string;
  previousScore: number;
  summary: FileSummary;
  series: SeriesPoint[];
  users: User[];
  groups: Group[];
  sites: Site[];
  files: GovernedFile[];
  events: AuditEvent[];
  policies: Policy[];
  campaigns: Campaign[];
  provTemplates: ProvTemplate[];
  requests: ProvRequest[];
  alertRules: AlertRule[];
  alerts: AlertItem[];
  mirrorTemplates: MirrorTemplate[];
  mirrorRuns: MirrorRun[];
  exposure: ExposureItem[];
  guestActivity: GuestEvent[];
  reportCatalog: ReportDefinition[];
  reportRuns: ReportRun[];
  connectors: Connector[];
  roleAssignments: RoleAssignment[];
  breakGlassIds: string[];
  scans: { outsider: string; exposure: string; sweep: string; lens: string };
}
