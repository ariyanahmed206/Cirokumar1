import crypto from "crypto";
import fs from "fs";
import path from "path";
import { neon } from "@neondatabase/serverless";
import type {
  AdminUserSummary,
  AppNotification,
  ClubEvent,
  Committee,
  CommitteeMember,
  ContactMessage,
  Donation,
  Member,
  Notice,
  SiteSettings,
  StoragePayload,
} from "../src/types";
import { DEFAULT_LOGO_URL } from "../src/data/seedData.js";
import { buildInitialSeedPayload } from "./seedData.js";
import {
  hasSheetsAuthError,
  isSheetsEnabled,
  SheetsAuthError,
  sheetsReadAll,
  sheetsWriteAll,
  sheetsWriteTable,
} from "./sheets.js";

export { hasSheetsAuthError, SheetsAuthError };

let sheetsAuthWarned = false;

export type StorageBackend = "sheets" | "neon" | "json";

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export function getActiveBackend(): StorageBackend {
  if (isSheetsEnabled()) return "sheets";
  if ((process.env.DATABASE_URL || process.env.POSTGRES_URL || "").trim()) {
    return "neon";
  }
  return "json";
}

function getJsonDbPath(): string {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return "/tmp/chirakumar-data/db.json";
  }
  return path.resolve(process.cwd(), "data", "db.json");
}

function getNeonClient() {
  const url = (process.env.DATABASE_URL || process.env.POSTGRES_URL || "").trim();
  if (!url) throw new Error("DATABASE_URL is not configured");
  return neon(url);
}

// --- Password & token helpers ---

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = String(stored || "").split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const expected = Buffer.from(keyHex, "hex");
    const actual = crypto.scryptSync(password, salt, 64);
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString("hex")}`;
}

// --- Local JSON store ---

function readJsonStore(): StoragePayload {
  const filePath = getJsonDbPath();
  if (!fs.existsSync(filePath)) {
    const initial = buildInitialSeedPayload();
    writeJsonStore(initial);
    return initial;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as Partial<StoragePayload>;
    const seed = buildInitialSeedPayload();
    return {
      members: Array.isArray(raw.members) ? raw.members : seed.members,
      committees: Array.isArray(raw.committees) ? raw.committees : seed.committees,
      committee_members: Array.isArray(raw.committee_members)
        ? raw.committee_members
        : seed.committee_members,
      events: Array.isArray(raw.events) ? raw.events : seed.events,
      notices: Array.isArray(raw.notices) ? raw.notices : seed.notices,
      notifications: Array.isArray(raw.notifications) ? raw.notifications : seed.notifications,
      donations: Array.isArray(raw.donations) ? raw.donations : [],
      messages: Array.isArray(raw.messages) ? raw.messages : [],
      settings: Array.isArray(raw.settings) ? raw.settings : seed.settings,
      admin_users: Array.isArray(raw.admin_users) ? raw.admin_users : [],
      recycle_bin: Array.isArray(raw.recycle_bin) ? raw.recycle_bin : [],
      admin_sessions: Array.isArray(raw.admin_sessions) ? raw.admin_sessions : [],
    };
  } catch {
    const initial = buildInitialSeedPayload();
    writeJsonStore(initial);
    return initial;
  }
}

function writeJsonStore(data: StoragePayload): void {
  const filePath = getJsonDbPath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmpPath, filePath);
}

// --- Neon PostgreSQL store ---

let neonInitialized = false;

async function ensureNeonSchema(): Promise<void> {
  if (neonInitialized) return;
  const sql = getNeonClient();
  await sql.query(`
    CREATE TABLE IF NOT EXISTS app_tables (
      table_name TEXT PRIMARY KEY,
      payload JSONB NOT NULL DEFAULT '[]'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  const existing = (await sql.query(`SELECT table_name FROM app_tables`)) as {
    table_name: string;
  }[];
  if (existing.length === 0) {
    const seed = buildInitialSeedPayload();
    for (const key of Object.keys(seed) as (keyof StoragePayload)[]) {
      await sql.query(
        `INSERT INTO app_tables (table_name, payload, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (table_name) DO NOTHING`,
        [key, JSON.stringify(seed[key])]
      );
    }
  }
  neonInitialized = true;
}

async function readNeonTable<K extends keyof StoragePayload>(
  table: K
): Promise<StoragePayload[K]> {
  await ensureNeonSchema();
  const sql = getNeonClient();
  const rows = (await sql.query(
    `SELECT payload FROM app_tables WHERE table_name = $1`,
    [table]
  )) as { payload: StoragePayload[K] }[];
  if (!rows[0] || !Array.isArray(rows[0].payload)) {
    const fallback = buildInitialSeedPayload()[table];
    await writeNeonTable(table, fallback);
    return fallback;
  }
  return rows[0].payload;
}

async function writeNeonTable<K extends keyof StoragePayload>(
  table: K,
  data: StoragePayload[K]
): Promise<void> {
  await ensureNeonSchema();
  const sql = getNeonClient();
  await sql.query(
    `INSERT INTO app_tables (table_name, payload, updated_at)
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (table_name) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
    [table, JSON.stringify(data)]
  );
}

// --- Unified table access ---

let sheetsSeedChecked = false;

async function ensureSheetsSeeded(): Promise<StoragePayload> {
  const data = await sheetsReadAll();
  if (
    !sheetsSeedChecked &&
    data.members.length === 0 &&
    data.committees.length === 0 &&
    data.notices.length === 0 &&
    data.events.length === 0 &&
    data.settings.length === 0
  ) {
    const initial = buildInitialSeedPayload();
    await sheetsWriteAll(initial);
    sheetsSeedChecked = true;
    return initial;
  }
  sheetsSeedChecked = true;
  return data;
}

async function readTable<K extends keyof StoragePayload>(
  table: K,
  forceRefresh = false
): Promise<StoragePayload[K]> {
  const backend = getActiveBackend();
  if (backend === "sheets") {
    try {
      const all = forceRefresh ? await sheetsReadAll(true) : await ensureSheetsSeeded();
      return all[table];
    } catch (err) {
      if (err instanceof SheetsAuthError && !forceRefresh) {
        if (!sheetsAuthWarned) {
          sheetsAuthWarned = true;
          console.warn(
            "[sheets] Unauthorized: GOOGLE_SHEET_SECRET is missing or does not match Apps Script API_SECRET. Serving read-only fallback until configured."
          );
        }
        return readJsonStore()[table];
      }
      throw err;
    }
  }
  if (backend === "neon") {
    return readNeonTable(table);
  }
  return readJsonStore()[table];
}

async function writeTable<K extends keyof StoragePayload>(
  table: K,
  rows: StoragePayload[K]
): Promise<void> {
  const backend = getActiveBackend();
  if (backend === "sheets") {
    await sheetsWriteTable(table, rows);
    return;
  }
  if (backend === "neon") {
    await writeNeonTable(table, rows);
    return;
  }
  const current = readJsonStore();
  current[table] = rows;
  writeJsonStore(current);
}

// --- Domain helpers ---

export function stripPrivateMemberFields(member: Member): Member {
  return {
    id: member.id,
    memberNumber: member.memberNumber,
    name: member.name,
    age: member.age,
    profession: member.profession,
    area: member.area,
    education: member.education,
    hobbies: member.hobbies,
    about: member.about,
    photo: member.photo,
    photoVisibility: member.photoVisibility,
    createdAt: member.createdAt,
  };
}

export async function listMembers(includePrivate: boolean): Promise<Member[]> {
  const members = await readTable("members");
  const sorted = [...members].sort((a, b) => {
    const numA = parseInt(a.memberNumber, 10) || 0;
    const numB = parseInt(b.memberNumber, 10) || 0;
    if (numA !== numB) return numA - numB;
    return a.name.localeCompare(b.name, "bn");
  });
  return includePrivate ? sorted : sorted.map(stripPrivateMemberFields);
}

export async function getMemberById(
  id: string,
  includePrivate: boolean
): Promise<Member | null> {
  const members = await readTable("members");
  const found = members.find((m) => m.id === id);
  if (!found) return null;
  return includePrivate ? found : stripPrivateMemberFields(found);
}

export async function createMember(
  input: Omit<Member, "id" | "memberNumber" | "createdAt">
): Promise<Member> {
  const members = await readTable("members", true);
  const maxNum = members.reduce((max, m) => {
    const n = parseInt(m.memberNumber, 10);
    return Number.isFinite(n) && n > max ? n : max;
  }, 0);
  const nextMember: Member = {
    id: generateId("mem"),
    memberNumber: String(maxNum + 1),
    name: input.name,
    age: input.age,
    profession: input.profession,
    area: input.area,
    education: input.education,
    phone: input.phone || "",
    email: input.email || "",
    hobbies: input.hobbies,
    about: input.about,
    photo: input.photo,
    photoVisibility: input.photoVisibility === "hide" ? "hide" : "show",
    createdAt: new Date().toISOString(),
  };
  await writeTable("members", [...members, nextMember]);
  return nextMember;
}

export async function updateMember(
  id: string,
  patch: Partial<Omit<Member, "id" | "createdAt">>
): Promise<Member | null> {
  const members = await readTable("members", true);
  const idx = members.findIndex((m) => m.id === id);
  if (idx === -1) return null;
  await archiveDeletedRecord("members", members[idx] as unknown as Record<string, unknown>, "edit-backup");
  const updated: Member = {
    ...members[idx],
    ...patch,
    id: members[idx].id,
    createdAt: members[idx].createdAt,
  };
  const next = [...members];
  next[idx] = updated;
  await writeTable("members", next);
  return updated;
}

async function archiveDeletedRecord(
  tableName: "members" | "committees" | "committee_members" | "events" | "notices" | "notifications" | "donations" | "messages",
  record: Record<string, unknown>,
  deletedBy = "admin"
): Promise<void> {
  const bin = await readTable("recycle_bin", true);
  const id = generateId("trash");
  const label = String(record.name || record.title || record.donorName || record.id || tableName);
  await writeTable("recycle_bin", [...bin, { id, tableName, recordId: String(record.id || ""), label, payload: JSON.stringify(record), deletedBy, deletedAt: new Date().toISOString() }]);
}

export async function listRecycleBin() {
  return (await readTable("recycle_bin", true)).sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

export async function restoreRecycleBinItem(id: string): Promise<boolean> {
  const bin = await readTable("recycle_bin", true);
  const item = bin.find((entry) => entry.id === id);
  if (!item) return false;
  const allowed = ["members", "committees", "committee_members", "events", "notices", "notifications", "donations", "messages"];
  if (!allowed.includes(item.tableName)) throw new Error("এই তথ্য Restore করা যাবে না");
  const table = item.tableName as "members" | "committees" | "committee_members" | "events" | "notices" | "notifications" | "donations" | "messages";
  const rows = await readTable(table, true) as unknown as Record<string, unknown>[];
  const record = JSON.parse(item.payload) as Record<string, unknown>;
  const existingIndex = rows.findIndex((row) => String(row.id) === item.recordId);
  const restoredRows = existingIndex < 0
    ? [...rows, record]
    : rows.map((row, index) => index === existingIndex ? record : row);
  await writeTable(table, restoredRows as never);
  await writeTable("recycle_bin", bin.filter((entry) => entry.id !== id));
  return true;
}

export async function permanentlyDeleteRecycleBinItem(id: string): Promise<boolean> {
  const bin = await readTable("recycle_bin", true);
  if (!bin.some((entry) => entry.id === id)) return false;
  await writeTable("recycle_bin", bin.filter((entry) => entry.id !== id));
  return true;
}

export async function deleteMember(id: string): Promise<boolean> {
  const members = await readTable("members", true);
  const next = members.filter((m) => m.id !== id);
  if (next.length === members.length) return false;
  await archiveDeletedRecord("members", members.find((m) => m.id === id)! as unknown as Record<string, unknown>);
  await writeTable("members", next);
  const cm = await readTable("committee_members", true);
  const filteredCm = cm.filter((item) => item.memberId !== id);
  for (const item of cm.filter((entry) => entry.memberId === id)) await archiveDeletedRecord("committee_members", item as unknown as Record<string, unknown>);
  if (filteredCm.length !== cm.length) {
    await writeTable("committee_members", filteredCm);
  }
  return true;
}

export async function listCommittees(): Promise<Committee[]> {
  const [committees, committeeMembers, members] = await Promise.all([
    readTable("committees"),
    readTable("committee_members"),
    readTable("members"),
  ]);
  const memberMap = new Map(members.map((m) => [m.id, m]));
  return [...committees]
    .sort((a, b) => (a.orderIndex || 0) - (b.orderIndex || 0))
    .map((c) => {
      const hydrated: CommitteeMember[] = committeeMembers
        .filter((cm) => cm.committeeId === c.id)
        .sort((a, b) => (a.orderIndex || 0) - (b.orderIndex || 0))
        .map((cm) => {
          const linked = cm.memberId ? memberMap.get(cm.memberId) : undefined;
          return {
            ...cm,
            name: cm.name || linked?.name || "সদস্য",
            memberNumber: linked?.memberNumber,
            photo: cm.photo || linked?.photo || "",
            photoVisibility: linked?.photoVisibility || "show",
          };
        });
      return { ...c, members: hydrated };
    });
}

export async function getCommitteeById(id: string): Promise<Committee | null> {
  const all = await listCommittees();
  return all.find((c) => c.id === id) || null;
}

export async function createCommittee(name: string, description: string): Promise<Committee> {
  const committees = await readTable("committees", true);
  const maxOrder = committees.reduce((m, c) => Math.max(m, c.orderIndex || 0), 0);
  const created = {
    id: generateId("com"),
    name,
    description,
    orderIndex: maxOrder + 1,
    createdAt: new Date().toISOString(),
  };
  await writeTable("committees", [...committees, created]);
  return { ...created, members: [] };
}

export async function updateCommittee(
  id: string,
  patch: { name?: string; description?: string }
): Promise<Committee | null> {
  const rows = await readTable("committees", true);
  const index = rows.findIndex((item) => item.id === id);
  if (index < 0) return null;
  await archiveDeletedRecord("committees", rows[index] as unknown as Record<string, unknown>, "edit-backup");
  const updated = { ...rows[index], ...patch };
  const next = [...rows]; next[index] = updated;
  await writeTable("committees", next);
  return { ...updated, members: (await listCommittees()).find((item) => item.id === id)?.members || [] };
}

export async function bulkAddCommitteeMembers(
  committeeId: string,
  entries: { memberId?: string; name?: string; position: string; photo?: string }[]
): Promise<CommitteeMember[]> {
  const committees = await readTable("committees", true);
  if (!committees.some((item) => item.id === committeeId)) throw new Error("কমিটি পাওয়া যায়নি");
  const all = await readTable("committee_members", true);
  let order = all.filter((item) => item.committeeId === committeeId).reduce((max, item) => Math.max(max, item.orderIndex || 0), 0);
  const now = new Date().toISOString();
  const created = entries.map((entry) => ({
    id: generateId("cm"), committeeId, memberId: entry.memberId || "",
    name: entry.name || "", position: entry.position, photo: entry.photo || "",
    orderIndex: ++order, createdAt: now,
  }));
  await writeTable("committee_members", [...all, ...created]);
  return created;
}

export async function deleteCommittee(id: string): Promise<boolean> {
  const committees = await readTable("committees", true);
  const next = committees.filter((c) => c.id !== id);
  if (next.length === committees.length) return false;
  await archiveDeletedRecord("committees", committees.find((c) => c.id === id)! as unknown as Record<string, unknown>);
  await writeTable("committees", next);
  const cm = await readTable("committee_members", true);
  for (const item of cm.filter((entry) => entry.committeeId === id)) await archiveDeletedRecord("committee_members", item as unknown as Record<string, unknown>);
  await writeTable(
    "committee_members",
    cm.filter((item) => item.committeeId !== id)
  );
  return true;
}

export async function addCommitteeMember(input: {
  committeeId: string;
  memberId?: string;
  name: string;
  position: string;
  photo: string;
}): Promise<CommitteeMember> {
  const committees = await readTable("committees", true);
  if (!committees.some((c) => c.id === input.committeeId)) {
    throw new Error("কমিটি পাওয়া যায়নি");
  }
  const all = await readTable("committee_members", true);
  const inCommittee = all.filter((item) => item.committeeId === input.committeeId);
  const maxOrder = inCommittee.reduce((m, item) => Math.max(m, item.orderIndex || 0), 0);
  const created = {
    id: generateId("cm"),
    committeeId: input.committeeId,
    memberId: input.memberId || "",
    name: input.name,
    position: input.position,
    photo: input.photo,
    orderIndex: maxOrder + 1,
    createdAt: new Date().toISOString(),
  };
  await writeTable("committee_members", [...all, created]);
  return created;
}

export async function updateCommitteeMember(
  id: string,
  patch: { position?: string; name?: string }
): Promise<CommitteeMember | null> {
  const all = await readTable("committee_members", true);
  const idx = all.findIndex((item) => item.id === id);
  if (idx === -1) return null;
  await archiveDeletedRecord("committee_members", all[idx] as unknown as Record<string, unknown>, "edit-backup");
  const updated = {
    ...all[idx],
    ...(patch.position !== undefined ? { position: patch.position } : {}),
    ...(patch.name !== undefined ? { name: patch.name } : {}),
  };
  const next = [...all];
  next[idx] = updated;
  await writeTable("committee_members", next);
  return updated;
}

export async function deleteCommitteeMember(id: string): Promise<boolean> {
  const all = await readTable("committee_members", true);
  const next = all.filter((item) => item.id !== id);
  if (next.length === all.length) return false;
  await archiveDeletedRecord("committee_members", all.find((item) => item.id === id)! as unknown as Record<string, unknown>);
  await writeTable("committee_members", next);
  return true;
}

export async function listEvents(): Promise<ClubEvent[]> {
  const rows = await readTable("events");
  return [...rows].sort((a, b) => (b.date || b.createdAt).localeCompare(a.date || a.createdAt));
}

export async function createEvent(
  input: Omit<ClubEvent, "id" | "createdAt">
): Promise<ClubEvent> {
  const rows = await readTable("events", true);
  const created: ClubEvent = {
    ...input,
    id: generateId("evt"),
    createdAt: new Date().toISOString(),
  };
  await writeTable("events", [created, ...rows]);
  return created;
}

export async function deleteEvent(id: string): Promise<boolean> {
  const rows = await readTable("events", true);
  const next = rows.filter((r) => r.id !== id);
  if (next.length === rows.length) return false;
  await archiveDeletedRecord("events", rows.find((item) => item.id === id)! as unknown as Record<string, unknown>);
  await writeTable("events", next);
  return true;
}

export async function listNotices(): Promise<Notice[]> {
  const rows = await readTable("notices");
  return [...rows].sort((a, b) => (b.date || b.createdAt).localeCompare(a.date || a.createdAt));
}

export async function createNotice(
  input: Omit<Notice, "id" | "createdAt">
): Promise<Notice> {
  const rows = await readTable("notices", true);
  const created: Notice = {
    ...input,
    id: generateId("not"),
    createdAt: new Date().toISOString(),
  };
  await writeTable("notices", [created, ...rows]);
  return created;
}

export async function deleteNotice(id: string): Promise<boolean> {
  const rows = await readTable("notices", true);
  const next = rows.filter((r) => r.id !== id);
  if (next.length === rows.length) return false;
  await archiveDeletedRecord("notices", rows.find((item) => item.id === id)! as unknown as Record<string, unknown>);
  await writeTable("notices", next);
  return true;
}

export async function listNotifications(): Promise<AppNotification[]> {
  const rows = await readTable("notifications");
  return [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createNotification(
  input: Omit<AppNotification, "id" | "createdAt">
): Promise<AppNotification> {
  const rows = await readTable("notifications", true);
  const created: AppNotification = {
    ...input,
    id: generateId("ntf"),
    createdAt: new Date().toISOString(),
  };
  await writeTable("notifications", [created, ...rows]);
  return created;
}

export async function deleteNotification(id: string): Promise<boolean> {
  const rows = await readTable("notifications", true);
  const next = rows.filter((r) => r.id !== id);
  if (next.length === rows.length) return false;
  await archiveDeletedRecord("notifications", rows.find((item) => item.id === id)! as unknown as Record<string, unknown>);
  await writeTable("notifications", next);
  return true;
}

export async function listDonations(): Promise<Donation[]> {
  const rows = await readTable("donations");
  return [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createDonation(
  input: Omit<Donation, "id" | "status" | "createdAt">
): Promise<Donation> {
  const rows = await readTable("donations", true);
  const created: Donation = {
    ...input,
    id: generateId("don"),
    status: "pending",
    createdAt: new Date().toISOString(),
  };
  await writeTable("donations", [created, ...rows]);
  return created;
}

export async function verifyDonation(id: string): Promise<Donation | null> {
  const rows = await readTable("donations", true);
  const idx = rows.findIndex((r) => r.id === id);
  if (idx === -1) return null;
  const updated: Donation = { ...rows[idx], status: "verified" };
  const next = [...rows];
  next[idx] = updated;
  await writeTable("donations", next);
  return updated;
}

export async function deleteDonation(id: string): Promise<boolean> {
  const rows = await readTable("donations", true);
  const next = rows.filter((r) => r.id !== id);
  if (next.length === rows.length) return false;
  await archiveDeletedRecord("donations", rows.find((item) => item.id === id)! as unknown as Record<string, unknown>);
  await writeTable("donations", next);
  return true;
}

export async function listMessages(): Promise<ContactMessage[]> {
  const rows = await readTable("messages");
  return [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createMessage(
  input: Omit<ContactMessage, "id" | "createdAt">
): Promise<ContactMessage> {
  const rows = await readTable("messages", true);
  const created: ContactMessage = {
    ...input,
    id: generateId("msg"),
    createdAt: new Date().toISOString(),
  };
  await writeTable("messages", [created, ...rows]);
  return created;
}

export async function deleteMessage(id: string): Promise<boolean> {
  const rows = await readTable("messages", true);
  const next = rows.filter((r) => r.id !== id);
  if (next.length === rows.length) return false;
  await archiveDeletedRecord("messages", rows.find((item) => item.id === id)! as unknown as Record<string, unknown>);
  await writeTable("messages", next);
  return true;
}

export async function getSettings(): Promise<SiteSettings> {
  const rows = await readTable("settings");
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    logoUrl: map.get("logoUrl") || DEFAULT_LOGO_URL,
    appDownloadUrl: map.get("appDownloadUrl") || "",
  };
}

export async function updateSettings(patch: Partial<SiteSettings>): Promise<SiteSettings> {
  const current = await getSettings();
  const next: SiteSettings = {
    logoUrl: patch.logoUrl !== undefined ? patch.logoUrl || DEFAULT_LOGO_URL : current.logoUrl,
    appDownloadUrl:
      patch.appDownloadUrl !== undefined ? patch.appDownloadUrl : current.appDownloadUrl,
  };
  await writeTable("settings", [
    { key: "logoUrl", value: next.logoUrl },
    { key: "appDownloadUrl", value: next.appDownloadUrl },
  ]);
  return next;
}

// --- Admin Auth & Sessions ---

export async function listAdminUsers(): Promise<AdminUserSummary[]> {
  const rows = await readTable("admin_users");
  return rows.map((u) => ({
    id: u.id,
    username: u.username,
    role: u.role === "moderator" ? "moderator" : "admin",
    createdAt: u.createdAt,
  }));
}

export async function hasAnyAdminUser(): Promise<boolean> {
  const rows = await readTable("admin_users");
  return rows.length > 0;
}

export async function upsertAdminUserPassword(
  username: string,
  plainPassword: string
): Promise<{ id: string; username: string }> {
  const rows = await readTable("admin_users", true);
  const normalized = username.trim().toLowerCase();
  const idx = rows.findIndex((u) => u.username.trim().toLowerCase() === normalized);
  const passwordHash = hashPassword(plainPassword);
  if (idx !== -1) {
    const updated = { ...rows[idx], passwordHash, role: "admin" as const };
    const next = [...rows];
    next[idx] = updated;
    await writeTable("admin_users", next);
    return { id: updated.id, username: updated.username };
  }
  const created = {
    id: generateId("adm"),
    username: username.trim(),
    passwordHash,
    role: "admin" as const,
    createdAt: new Date().toISOString(),
  };
  await writeTable("admin_users", [...rows, created]);
  return { id: created.id, username: created.username };
}

export async function createAdminUser(
  username: string,
  plainPassword: string
): Promise<AdminUserSummary> {
  const rows = await readTable("admin_users", true);
  const normalized = username.trim().toLowerCase();
  if (rows.some((u) => u.username.trim().toLowerCase() === normalized)) {
    throw new Error("এই ইউজারনেম ইতিমধ্যে ব্যবহৃত হয়েছে");
  }
  const created = {
    id: generateId("adm"),
    username: username.trim(),
    passwordHash: hashPassword(plainPassword),
    role: "admin" as const,
    createdAt: new Date().toISOString(),
  };
  await writeTable("admin_users", [...rows, created]);
  return { id: created.id, username: created.username, role: "admin", createdAt: created.createdAt };
}

export async function createModerator(username: string, plainPassword: string): Promise<AdminUserSummary> {
  const rows = await readTable("admin_users", true);
  const normalized = username.trim().toLowerCase();
  if (rows.some((u) => u.username.trim().toLowerCase() === normalized)) throw new Error("এই ইউজারনেম ইতিমধ্যে ব্যবহৃত হয়েছে");
  const created = { id: generateId("mod"), username: username.trim(), passwordHash: hashPassword(plainPassword), role: "moderator" as const, createdAt: new Date().toISOString() };
  await writeTable("admin_users", [...rows, created]);
  return { id: created.id, username: created.username, role: "moderator", createdAt: created.createdAt };
}

export async function deleteAdminUser(id: string, currentUserId: string): Promise<boolean> {
  if (id === currentUserId) throw new Error("নিজের অ্যাকাউন্ট মুছতে পারবেন না");
  const rows = await readTable("admin_users", true);
  const target = rows.find((u) => u.id === id);
  if (!target) return false;
  if (target.role !== "moderator" && rows.filter((u) => (u.role || "admin") === "admin").length <= 1) {
    throw new Error("শেষ Admin অ্যাকাউন্টটি মুছে ফেলা যাবে না");
  }
  await writeTable("admin_users", rows.filter((u) => u.id !== id));
  const sessions = await readTable("admin_sessions", true);
  await writeTable("admin_sessions", sessions.filter((s) => s.userId !== id));
  return true;
}

export async function setAdminUserRole(id: string, role: "admin" | "moderator"): Promise<AdminUserSummary | null> {
  const rows = await readTable("admin_users", true);
  const index = rows.findIndex((u) => u.id === id);
  if (index < 0) return null;
  if (role === "moderator" && rows[index].role !== "moderator" && rows.filter((u) => (u.role || "admin") === "admin").length <= 1) {
    throw new Error("শেষ Admin-কে Moderator করা যাবে না");
  }
  const updated = { ...rows[index], role };
  const next = [...rows]; next[index] = updated;
  await writeTable("admin_users", next);
  return { id: updated.id, username: updated.username, role, createdAt: updated.createdAt };
}

export async function findAdminByUsername(username: string) {
  const rows = await readTable("admin_users", true);
  const normalized = username.trim().toLowerCase();
  return rows.find((u) => u.username.trim().toLowerCase() === normalized) || null;
}

function getStatelessSigningKey(): Buffer | null {
  const secret = (process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD || "").trim();
  if (!secret || secret.length < 6) return null;
  return crypto.createHash("sha256").update(`chirakumar-session:${secret}`).digest();
}

function createSignedStatelessToken(userId: string, username: string, expMs: number): string | null {
  const key = getStatelessSigningKey();
  if (!key) return null;
  const payload = Buffer.from(JSON.stringify({ u: userId, n: username, e: expMs }), "utf8").toString(
    "base64url"
  );
  const sig = crypto.createHmac("sha256", key).update(payload).digest("base64url");
  return `v1.${payload}.${sig}`;
}

function verifySignedStatelessToken(
  token: string
): { userId: string; username: string } | null {
  if (!token.startsWith("v1.")) return null;
  const key = getStatelessSigningKey();
  if (!key) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [, payload, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", key).update(payload).digest("base64url");
  if (!timingSafeStringEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      u?: string;
      n?: string;
      e?: number;
    };
    if (!parsed.u || !parsed.n || !parsed.e || parsed.e <= Date.now()) return null;
    return { userId: parsed.u, username: parsed.n };
  } catch {
    return null;
  }
}

export async function createAdminSession(userId: string, username: string): Promise<string> {
  const now = Date.now();
  const expMs = now + SESSION_TTL_MS;
  const isEphemeralVercel =
    Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) &&
    getActiveBackend() === "json";
  const rawToken =
    (isEphemeralVercel && createSignedStatelessToken(userId, username, expMs)) ||
    crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const sessions = await readTable("admin_sessions", true);
  const valid = sessions.filter((s) => new Date(s.expiresAt).getTime() > now);
  valid.push({
    tokenHash,
    userId,
    username,
    expiresAt: new Date(expMs).toISOString(),
    createdAt: new Date(now).toISOString(),
  });
  await writeTable("admin_sessions", valid.slice(-50));
  return rawToken;
}

export async function validateAdminSession(
  rawToken: string | undefined
): Promise<{ userId: string; username: string; role: "admin" | "moderator" } | null> {
  if (!rawToken || rawToken.length < 32) return null;
  const targetHash = hashToken(rawToken);
  const sessions = await readTable("admin_sessions");
  const now = Date.now();
  const match = sessions.find(
    (s) =>
      timingSafeStringEqual(s.tokenHash, targetHash) &&
      new Date(s.expiresAt).getTime() > now
  );
  const stateless = !match &&
    Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) &&
    getActiveBackend() === "json"
      ? verifySignedStatelessToken(rawToken)
      : null;
  const identity = match ? { userId: match.userId, username: match.username } : stateless;
  if (!identity) return null;
  const users = await readTable("admin_users", true);
  const user = users.find((entry) => entry.id === identity.userId);
  if (!user) return null;
  return { ...identity, role: user.role === "moderator" ? "moderator" : "admin" };
}

export async function deleteAdminSession(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  const targetHash = hashToken(rawToken);
  const sessions = await readTable("admin_sessions", true);
  const now = Date.now();
  const remaining = sessions.filter(
    (s) =>
      !timingSafeStringEqual(s.tokenHash, targetHash) &&
      new Date(s.expiresAt).getTime() > now
  );
  await writeTable("admin_sessions", remaining);
}
