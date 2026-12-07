export type PhotoVisibility = "show" | "hide";

export interface Member {
  id: string;
  memberNumber: string;
  name: string;
  age: number;
  profession: string;
  area: string;
  education: string;
  phone?: string;
  email?: string;
  hobbies: string;
  about: string;
  photo: string;
  photoVisibility: PhotoVisibility;
  createdAt: string;
}

export interface CommitteeMember {
  id: string;
  committeeId: string;
  memberId?: string;
  memberNumber?: string;
  name: string;
  position: string;
  photo: string;
  photoVisibility?: PhotoVisibility;
  orderIndex: number;
  createdAt: string;
}

export interface Committee {
  id: string;
  name: string;
  description: string;
  orderIndex: number;
  createdAt: string;
  members: CommitteeMember[];
}

export interface ClubEvent {
  id: string;
  title: string;
  date: string;
  time: string;
  location: string;
  description: string;
  createdAt: string;
}

export interface Notice {
  id: string;
  title: string;
  date: string;
  content: string;
  createdAt: string;
}

export type NotificationType = "info" | "announcement" | "alert";

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: NotificationType;
  createdAt: string;
}

export type DonationMethod = "বিকাশ" | "নগদ" | "রকেট";
export type DonationStatus = "pending" | "verified";

export interface Donation {
  id: string;
  donorName: string;
  phone: string;
  method: DonationMethod;
  amount: number;
  transactionId: string;
  note: string;
  status: DonationStatus;
  createdAt: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  message: string;
  createdAt: string;
}

export interface SiteSettings {
  logoUrl: string;
  appDownloadUrl: string;
}

export type AdminRole = "admin" | "moderator";
export type AdminAccountStatus = "active" | "revoked";

export interface AdminUserSummary {
  id: string;
  username: string;
  role: AdminRole;
  status: AdminAccountStatus;
  createdAt: string;
}

export interface AdminSessionStatus {
  authenticated: boolean;
  needsSetup: boolean;
  hasEnvAdmin: boolean;
  ephemeral?: boolean;
  sheetsAuthError?: boolean;
  username?: string;
  role?: AdminRole;
}

export type RecycleBinEntityType =
  | "member"
  | "committee"
  | "committee_member"
  | "event"
  | "notice"
  | "notification"
  | "donation"
  | "message";

export interface RecycleBinItem {
  id: string;
  entityType: RecycleBinEntityType;
  entityId: string;
  title: string;
  dataJson: string;
  deletedBy: string;
  deletedByRole: AdminRole;
  deletedAt: string;
}

export interface StoragePayload {
  members: Member[];
  committees: Omit<Committee, "members">[];
  committee_members: Omit<CommitteeMember, "memberNumber" | "photoVisibility">[];
  events: ClubEvent[];
  notices: Notice[];
  notifications: AppNotification[];
  donations: Donation[];
  messages: ContactMessage[];
  settings: { key: string; value: string }[];
  admin_users: {
    id: string;
    username: string;
    passwordHash: string;
    role: AdminRole;
    status: AdminAccountStatus;
    createdAt: string;
  }[];
  admin_sessions: {
    tokenHash: string;
    userId: string;
    username: string;
    role: AdminRole;
    expiresAt: string;
    createdAt: string;
  }[];
  recycle_bin: RecycleBinItem[];
}
