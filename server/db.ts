import crypto from "crypto";
import fs from "fs";
import path from "path";
import { neon } from "@neondatabase/serverless";
import type {
  AdminAccountStatus,
  AdminRole,
  AdminUserSummary,
  AppNotification,
  ClubEvent,
  Committee,
  CommitteeMember,
  ContactMessage,
  Donation,
  Member,
  Notice,
  RecycleBinEntityType,
  RecycleBinItem,
  SiteSettings,
  StoragePayload,
} from "../src/types";
import { DEFAULT_LOGO_URL } from "../src/data/seedData.js";
import { buildInitialSeedPayload } from "./seedData.js";
import {
  hasSheetsAuthError,
  isSheetsEnabled,
  SheetsAuthError,
  SheetsTimeoutError,
  sheetsReadAll,
  sheetsWriteAll,
  sheetsWriteTable,
} from "./sheets.js";

export { hasSheetsAuthError, SheetsAuthError, SheetsTimeoutError };

export type StorageBackend = "sheets" | "neon" | "json";

export interface SessionActor {
  userId: string;
  username: string;
  role: AdminRole;
}

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_SNAPSHOT_JSON_CHARS = 46_000;
let sheetsAuthWarned = false;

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

// --- Backward-compatible row normalizers ---

function normalizeAdminUser(
  raw: Partial<StoragePayload["admin_users"][number]>
): StoragePayload["admin_users"][number] {
  return {
    id: String(raw.id || ""),
    username: String(raw.username || ""),
    passwordHash: String(raw.passwordHash || ""),
    role: raw.role === "moderator" ? "moderator" : "admin",
    status: raw.status === "revoked" ? "revoked" : "active",
    createdAt: String(raw.createdAt || new Date().toISOString()),
  };
}

function normalizeAdminSession(
  raw: Partial<StoragePayload["admin_sessions"][number]>
): StoragePayload["admin_sessions"][number] {
  return {
    tokenHash: String(raw.tokenHash || ""),
    userId: String(raw.userId || ""),
    username: String(raw.username || ""),
    role: raw.role === "moderator" ? "moderator" : "admin",
    expiresAt: String(raw.expiresAt || ""),
    createdAt: String(raw.createdAt || new Date().toISOString()),
  };
}

function serializeSnapshotSafely(snapshot: Record<string, unknown>): string {
  const raw = JSON.stringify(snapshot);
  if (raw.length <= MAX_SNAPSHOT_JSON_CHARS) return raw;
  // Strip inline base64 photo payloads only if snapshot would exceed Google Sheets 50k cell limit
  const trimmed = JSON.parse(raw) as Record<string, unknown>;
  const stripBigPhoto = (obj: unknown) => {
    if (!obj || typeof obj !== "object") return;
    const rec = obj as Record<string, unknown>;
    if (typeof rec.photo === "string" && rec.photo.startsWith("data:") && rec.photo.length > 2000) {
      rec.photo = "";
    }
  };
  stripBigPhoto(trimmed.record);
  if (Array.isArray(trimmed.committeeMembers)) {
    trimmed.committeeMembers.forEach(stripBigPhoto);
  }
  const second = JSON.stringify(trimmed);
  return second.length <= MAX_SNAPSHOT_JSON_CHARS ? second : JSON.stringify({ truncated: true });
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
      admin_users: Array.isArray(raw.admin_users)
        ? raw.admin_users.map(normalizeAdminUser)
        : [],
      admin_sessions: Array.isArray(raw.admin_sessions)
        ? raw.admin_sessions.map(normalizeAdminSession)
        : [],
      recycle_bin: Array.isArray(raw.recycle_bin) ? raw.recycle_bin : [],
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
  const existingNames = new Set(existing.map((r) => r.table_name));
  const seed = buildInitialSeedPayload();
  // Backward-compatible migration: insert only missing tables (e.g. recycle_bin) without touching old data
  for (const key of Object.keys(seed) as (keyof StoragePayload)[]) {
    if (!existingNames.has(key)) {
      const value = existing.length === 0 ? seed[key] : key === "recycle_bin" ? [] : seed[key];
      await sql.query(
        `INSERT INTO app_tables (table_name, payload, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (table_name) DO NOTHING`,
        [key, JSON.stringify(value)]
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
  const data = rows[0].payload;
  if (table === "admin_users") {
    return (data as StoragePayload["admin_users"]).map(normalizeAdminUser) as StoragePayload[K];
  }
  if (table === "admin_sessions") {
    return (data as StoragePayload["admin_sessions"]).map(
      normalizeAdminSession
    ) as StoragePayload[K];
  }
  return data;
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

// --- Recycle Bin helpers ---

async function pushToRecycleBin(input: {
  entityType: RecycleBinEntityType;
  entityId: string;
  title: string;
  snapshot: Record<string, unknown>;
  actor: SessionActor;
}): Promise<RecycleBinItem> {
  const current = await readTable("recycle_bin", true);
  const item: RecycleBinItem = {
    id: generateId("bin"),
    entityType: input.entityType,
    entityId: input.entityId,
    title: input.title.slice(0, 180),
    dataJson: serializeSnapshotSafely(input.snapshot),
    deletedBy: input.actor.username,
    deletedByRole: input.actor.role,
    deletedAt: new Date().toISOString(),
  };
  await writeTable("recycle_bin", [item, ...current]);
  return item;
}

export async function listRecycleBin(): Promise<RecycleBinItem[]> {
  const rows = await readTable("recycle_bin", true);
  return [...rows].sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

export async function permanentDeleteRecycleBinItem(binId: string): Promise<boolean> {
  const rows = await readTable("recycle_bin", true);
  const next = rows.filter((r) => r.id !== binId);
  if (next.length === rows.length) return false;
  await writeTable("recycle_bin", next);
  return true;
}

export async function emptyRecycleBin(): Promise<void> {
  await writeTable("recycle_bin", []);
}

export async function restoreRecycleBinItem(
  binId: string
): Promise<{ restoredType: RecycleBinEntityType; title: string } | null> {
  const rows = await readTable("recycle_bin", true);
  const item = rows.find((r) => r.id === binId);
  if (!item) return null;

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(item.dataJson) as Record<string, unknown>;
  } catch {
    throw new Error("রিস্টোর ডেটা ক্ষতিগ্রস্ত হয়েছে।");
  }
  if (parsed.truncated || !parsed.record) {
    throw new Error("এই আইটেমটির পূর্ণ ডেটা সংরক্ষিত নেই।");
  }

  switch (item.entityType) {
    case "member": {
      const rec = parsed.record as Member;
      const members = await readTable("members", true);
      if (!members.some((m) => m.id === rec.id)) {
        await writeTable("members", [...members, rec]);
      }
      const linkedCm = Array.isArray(parsed.committeeMembers)
        ? (parsed.committeeMembers as StoragePayload["committee_members"])
        : [];
      if (linkedCm.length > 0) {
        const committees = await readTable("committees", true);
        const validComIds = new Set(committees.map((c) => c.id));
        const allCm = await readTable("committee_members", true);
        const existingIds = new Set(allCm.map((x) => x.id));
        const toRestore = linkedCm.filter(
          (x) => validComIds.has(x.committeeId) && !existingIds.has(x.id)
        );
        if (toRestore.length > 0) {
          await writeTable("committee_members", [...allCm, ...toRestore]);
        }
      }
      break;
    }
    case "committee": {
      const rec = parsed.record as StoragePayload["committees"][number];
      const committees = await readTable("committees", true);
      if (!committees.some((c) => c.id === rec.id)) {
        await writeTable("committees", [...committees, rec]);
      }
      const linkedCm = Array.isArray(parsed.committeeMembers)
        ? (parsed.committeeMembers as StoragePayload["committee_members"])
        : [];
      if (linkedCm.length > 0) {
        const allCm = await readTable("committee_members", true);
        const existingIds = new Set(allCm.map((x) => x.id));
        const toRestore = linkedCm.filter((x) => !existingIds.has(x.id));
        if (toRestore.length > 0) {
          await writeTable("committee_members", [...allCm, ...toRestore]);
        }
      }
      break;
    }
    case "committee_member": {
      const rec = parsed.record as StoragePayload["committee_members"][number];
      const committees = await readTable("committees", true);
      if (!committees.some((c) => c.id === rec.committeeId)) {
        throw new Error("মূল কমিটি মুছে ফেলা আছে। আগে কমিটিটি রিস্টোর করুন।");
      }
      const allCm = await readTable("committee_members", true);
      if (!allCm.some((x) => x.id === rec.id)) {
        await writeTable("committee_members", [...allCm, rec]);
      }
      break;
    }
    case "event": {
      const rec = parsed.record as ClubEvent;
      const list = await readTable("events", true);
      if (!list.some((x) => x.id === rec.id)) {
        await writeTable("events", [rec, ...list]);
      }
      break;
    }
    case "notice": {
      const rec = parsed.record as Notice;
      const list = await readTable("notices", true);
      if (!list.some((x) => x.id === rec.id)) {
        await writeTable("notices", [rec, ...list]);
      }
      break;
    }
    case "notification": {
      const rec = parsed.record as AppNotification;
      const list = await readTable("notifications", true);
      if (!list.some((x) => x.id === rec.id)) {
        await writeTable("notifications", [rec, ...list]);
      }
      break;
    }
    case "donation": {
      const rec = parsed.record as Donation;
      const list = await readTable("donations", true);
      if (!list.some((x) => x.id === rec.id)) {
        await writeTable("donations", [rec, ...list]);
      }
      break;
    }
    case "message": {
      const rec = parsed.record as ContactMessage;
      const list = await readTable("messages", true);
      if (!list.some((x) => x.id === rec.id)) {
        await writeTable("messages", [rec, ...list]);
      }
      break;
    }
  }

  await writeTable(
    "recycle_bin",
    rows.filter((r) => r.id !== binId)
  );
  return { restoredType: item.entityType, title: item.title };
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

export async function deleteMember(id: string, actor: SessionActor): Promise<boolean> {
  const members = await readTable("members", true);
  const target = members.find((m) => m.id === id);
  if (!target) return false;

  const cm = await readTable("committee_members", true);
  const linkedCm = cm.filter((item) => item.memberId === id);

  await pushToRecycleBin({
    entityType: "member",
    entityId: target.id,
    title: `${target.name} (#${target.memberNumber})`,
    snapshot: { record: target, committeeMembers: linkedCm },
    actor,
  });

  await writeTable(
    "members",
    members.filter((m) => m.id !== id)
  );
  if (linkedCm.length > 0) {
    await writeTable(
      "committee_members",
      cm.filter((item) => item.memberId !== id)
    );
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
): Promise<Omit<Committee, "members"> | null> {
  const committees = await readTable("committees", true);
  const idx = committees.findIndex((c) => c.id === id);
  if (idx === -1) return null;
  const updated = {
    ...committees[idx],
    ...(patch.name !== undefined ? { name: patch.name } : {}),
    ...(patch.description !== undefined ? { description: patch.description } : {}),
  };
  const next = [...committees];
  next[idx] = updated;
  await writeTable("committees", next);
  return updated;
}

export async function deleteCommittee(id: string, actor: SessionActor): Promise<boolean> {
  const committees = await readTable("committees", true);
  const target = committees.find((c) => c.id === id);
  if (!target) return false;

  const cm = await readTable("committee_members", true);
  const linkedCm = cm.filter((item) => item.committeeId === id);

  await pushToRecycleBin({
    entityType: "committee",
    entityId: target.id,
    title: `${target.name} (${linkedCm.length} সদস্য)`,
    snapshot: { record: target, committeeMembers: linkedCm },
    actor,
  });

  await writeTable(
    "committees",
    committees.filter((c) => c.id !== id)
  );
  if (linkedCm.length > 0) {
    await writeTable(
      "committee_members",
      cm.filter((item) => item.committeeId !== id)
    );
  }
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

export async function bulkAddCommitteeMembers(
  committeeId: string,
  items: { memberId: string; position: string }[]
): Promise<{ added: number; skipped: number }> {
  const [committees, members, allCm] = await Promise.all([
    readTable("committees", true),
    readTable("members", true),
    readTable("committee_members", true),
  ]);
  if (!committees.some((c) => c.id === committeeId)) {
    throw new Error("কমিটি পাওয়া যায়নি।");
  }
  const memberMap = new Map(members.map((m) => [m.id, m]));
  const inCommittee = allCm.filter((cm) => cm.committeeId === committeeId);
  const existingMemberIds = new Set(inCommittee.map((cm) => cm.memberId).filter(Boolean));
  let maxOrder = inCommittee.reduce((m, item) => Math.max(m, item.orderIndex || 0), 0);

  const toAppend: StoragePayload["committee_members"] = [];
  let skipped = 0;
  const now = new Date().toISOString();

  for (const item of items) {
    const linked = memberMap.get(item.memberId);
    if (!linked || existingMemberIds.has(item.memberId)) {
      skipped += 1;
      continue;
    }
    existingMemberIds.add(item.memberId);
    maxOrder += 1;
    toAppend.push({
      id: generateId("cm"),
      committeeId,
      memberId: linked.id,
      name: linked.name,
      position: item.position,
      photo: linked.photo || "",
      orderIndex: maxOrder,
      createdAt: now,
    });
  }

  if (toAppend.length > 0) {
    await writeTable("committee_members", [...allCm, ...toAppend]);
  }
  return { added: toAppend.length, skipped };
}

export async function updateCommitteeMember(
  id: string,
  patch: { position?: string; name?: string }
): Promise<CommitteeMember | null> {
  const all = await readTable("committee_members", true);
  const idx = all.findIndex((item) => item.id === id);
  if (idx === -1) return null;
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

export async function deleteCommitteeMember(
  id: string,
  actor: SessionActor
): Promise<boolean> {
  const all = await readTable("committee_members", true);
  const target = all.find((item) => item.id === id);
  if (!target) return false;

  await pushToRecycleBin({
    entityType: "committee_member",
    entityId: target.id,
    title: `${target.name} (${target.position})`,
    snapshot: { record: target },
    actor,
  });

  await writeTable(
    "committee_members",
    all.filter((item) => item.id !== id)
  );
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

export async function deleteEvent(id: string, actor: SessionActor): Promise<boolean> {
  const rows = await readTable("events", true);
  const target = rows.find((r) => r.id === id);
  if (!target) return false;

  await pushToRecycleBin({
    entityType: "event",
    entityId: target.id,
    title: target.title,
    snapshot: { record: target },
    actor,
  });

  await writeTable(
    "events",
    rows.filter((r) => r.id !== id)
  );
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

export async function deleteNotice(id: string, actor: SessionActor): Promise<boolean> {
  const rows = await readTable("notices", true);
  const target = rows.find((r) => r.id === id);
  if (!target) return false;

  await pushToRecycleBin({
    entityType: "notice",
    entityId: target.id,
    title: target.title,
    snapshot: { record: target },
    actor,
  });

  await writeTable(
    "notices",
    rows.filter((r) => r.id !== id)
  );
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

export async function deleteNotification(id: string, actor: SessionActor): Promise<boolean> {
  const rows = await readTable("notifications", true);
  const target = rows.find((r) => r.id === id);
  if (!target) return false;

  await pushToRecycleBin({
    entityType: "notification",
    entityId: target.id,
    title: target.title,
    snapshot: { record: target },
    actor,
  });

  await writeTable(
    "notifications",
    rows.filter((r) => r.id !== id)
  );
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

export async function deleteDonation(id: string, actor: SessionActor): Promise<boolean> {
  const rows = await readTable("donations", true);
  const target = rows.find((r) => r.id === id);
  if (!target) return false;

  await pushToRecycleBin({
    entityType: "donation",
    entityId: target.id,
    title: `${target.donorName} — ৳${target.amount} (${target.method})`,
    snapshot: { record: target },
    actor,
  });

  await writeTable(
    "donations",
    rows.filter((r) => r.id !== id)
  );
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

export async function deleteMessage(id: string, actor: SessionActor): Promise<boolean> {
  const rows = await readTable("messages", true);
  const target = rows.find((r) => r.id === id);
  if (!target) return false;

  await pushToRecycleBin({
    entityType: "message",
    entityId: target.id,
    title: `${target.name}${target.email ? ` (${target.email})` : ""}`,
    snapshot: { record: target },
    actor,
  });

  await writeTable(
    "messages",
    rows.filter((r) => r.id !== id)
  );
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

// --- Admin / Moderator Auth, RBAC & Sessions ---

export async function listAdminUsers(): Promise<AdminUserSummary[]> {
  const rows = (await readTable("admin_users", true)).map(normalizeAdminUser);
  return rows.map((u) => ({
    id: u.id,
    username: u.username,
    role: u.role,
    status: u.status,
    createdAt: u.createdAt,
  }));
}

export async function hasAnyAdminUser(): Promise<boolean> {
  const rows = (await readTable("admin_users")).map(normalizeAdminUser);
  return rows.some((u) => u.status === "active" && u.role === "admin");
}

export async function upsertAdminUserPassword(
  username: string,
  plainPassword: string,
  forceRole?: AdminRole
): Promise<{ id: string; username: string; role: AdminRole }> {
  const rows = (await readTable("admin_users", true)).map(normalizeAdminUser);
  const normalized = username.trim().toLowerCase();
  const idx = rows.findIndex((u) => u.username.trim().toLowerCase() === normalized);
  const passwordHash = hashPassword(plainPassword);
  if (idx !== -1) {
    const updated = {
      ...rows[idx],
      passwordHash,
      ...(forceRole ? { role: forceRole, status: "active" as AdminAccountStatus } : {}),
    };
    const next = [...rows];
    next[idx] = updated;
    await writeTable("admin_users", next);
    return { id: updated.id, username: updated.username, role: updated.role };
  }
  const created = {
    id: generateId("adm"),
    username: username.trim(),
    passwordHash,
    role: forceRole || ("admin" as AdminRole),
    status: "active" as AdminAccountStatus,
    createdAt: new Date().toISOString(),
  };
  await writeTable("admin_users", [...rows, created]);
  return { id: created.id, username: created.username, role: created.role };
}

export async function createAdminUser(
  username: string,
  plainPassword: string,
  role: AdminRole = "admin"
): Promise<AdminUserSummary> {
  const rows = (await readTable("admin_users", true)).map(normalizeAdminUser);
  const normalized = username.trim().toLowerCase();
  if (rows.some((u) => u.username.trim().toLowerCase() === normalized)) {
    throw new Error("এই ইউজারনেম ইতিমধ্যে ব্যবহৃত হয়েছে।");
  }
  const created = {
    id: generateId("adm"),
    username: username.trim(),
    passwordHash: hashPassword(plainPassword),
    role: role === "moderator" ? ("moderator" as AdminRole) : ("admin" as AdminRole),
    status: "active" as AdminAccountStatus,
    createdAt: new Date().toISOString(),
  };
  await writeTable("admin_users", [...rows, created]);
  return {
    id: created.id,
    username: created.username,
    role: created.role,
    status: created.status,
    createdAt: created.createdAt,
  };
}

export async function revokeUserSessions(userId: string): Promise<void> {
  const sessions = (await readTable("admin_sessions", true)).map(normalizeAdminSession);
  const now = Date.now();
  const remaining = sessions.filter(
    (s) => s.userId !== userId && new Date(s.expiresAt).getTime() > now
  );
  await writeTable("admin_sessions", remaining);
}

export async function updateAdminUser(
  id: string,
  patch: { role?: AdminRole; status?: AdminAccountStatus },
  currentUserId: string
): Promise<AdminUserSummary> {
  const rows = (await readTable("admin_users", true)).map(normalizeAdminUser);
  const idx = rows.findIndex((u) => u.id === id);
  if (idx === -1) {
    throw new Error("ব্যবহারকারী পাওয়া যায়নি।");
  }
  const target = rows[idx];
  const nextRole = patch.role ?? target.role;
  const nextStatus = patch.status ?? target.status;

  if (target.id === currentUserId && (nextStatus === "revoked" || nextRole !== "admin")) {
    throw new Error("আপনি নিজের অ্যাডমিন অনুমতি বাতিল বা কমাতে পারবেন না।");
  }

  const activeAdminsAfter = rows.filter((u) => {
    const r = u.id === id ? nextRole : u.role;
    const s = u.id === id ? nextStatus : u.status;
    return r === "admin" && s === "active";
  }).length;

  if (activeAdminsAfter < 1) {
    throw new Error("অন্তত একজন সক্রিয় অ্যাডমিন থাকতে হবে।");
  }

  const updated = { ...target, role: nextRole, status: nextStatus };
  const next = [...rows];
  next[idx] = updated;
  await writeTable("admin_users", next);

  if (nextStatus === "revoked" || nextRole !== target.role) {
    await revokeUserSessions(target.id);
  }

  return {
    id: updated.id,
    username: updated.username,
    role: updated.role,
    status: updated.status,
    createdAt: updated.createdAt,
  };
}

export async function deleteAdminUser(
  id: string,
  currentUserId: string
): Promise<boolean> {
  const rows = (await readTable("admin_users", true)).map(normalizeAdminUser);
  const target = rows.find((u) => u.id === id);
  if (!target) return false;

  if (target.id === currentUserId) {
    throw new Error("আপনি নিজের লগইন করা অ্যাকাউন্ট মুছে ফেলতে পারবেন না।");
  }

  const remaining = rows.filter((u) => u.id !== id);
  const activeAdminsLeft = remaining.filter(
    (u) => u.role === "admin" && u.status === "active"
  ).length;
  if (activeAdminsLeft < 1) {
    throw new Error("সর্বশেষ সক্রিয় অ্যাডমিন অ্যাকাউন্ট মুছে ফেলা যাবে না।");
  }

  await writeTable("admin_users", remaining);
  await revokeUserSessions(target.id);
  return true;
}

export async function findAdminByUsername(username: string) {
  const rows = (await readTable("admin_users", true)).map(normalizeAdminUser);
  const normalized = username.trim().toLowerCase();
  return rows.find((u) => u.username.trim().toLowerCase() === normalized) || null;
}

function getStatelessSigningKey(): Buffer | null {
  const secret = (process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD || "").trim();
  if (!secret || secret.length < 6) return null;
  return crypto.createHash("sha256").update(`chirakumar-session:${secret}`).digest();
}

function createSignedStatelessToken(
  userId: string,
  username: string,
  role: AdminRole,
  expMs: number
): string | null {
  const key = getStatelessSigningKey();
  if (!key) return null;
  const payload = Buffer.from(
    JSON.stringify({ u: userId, n: username, r: role, e: expMs }),
    "utf8"
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", key).update(payload).digest("base64url");
  return `v1.${payload}.${sig}`;
}

function verifySignedStatelessToken(token: string): SessionActor | null {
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
      r?: string;
      e?: number;
    };
    if (!parsed.u || !parsed.n || !parsed.e || parsed.e <= Date.now()) return null;
    return {
      userId: parsed.u,
      username: parsed.n,
      role: parsed.r === "moderator" ? "moderator" : "admin",
    };
  } catch {
    return null;
  }
}

export async function createAdminSession(
  userId: string,
  username: string,
  role: AdminRole = "admin"
): Promise<string> {
  const now = Date.now();
  const expMs = now + SESSION_TTL_MS;
  const isEphemeralVercel =
    Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) &&
    getActiveBackend() === "json";
  const rawToken =
    (isEphemeralVercel && createSignedStatelessToken(userId, username, role, expMs)) ||
    crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const sessions = (await readTable("admin_sessions", true)).map(normalizeAdminSession);
  const valid = sessions.filter((s) => new Date(s.expiresAt).getTime() > now);
  valid.push({
    tokenHash,
    userId,
    username,
    role,
    expiresAt: new Date(expMs).toISOString(),
    createdAt: new Date(now).toISOString(),
  });
  await writeTable("admin_sessions", valid.slice(-50));
  return rawToken;
}

export async function validateAdminSession(
  rawToken: string | undefined
): Promise<SessionActor | null> {
  if (!rawToken || rawToken.length < 32) return null;
  const targetHash = hashToken(rawToken);
  const [rawSessions, rawUsers] = await Promise.all([
    readTable("admin_sessions"),
    readTable("admin_users"),
  ]);
  const sessions = rawSessions.map(normalizeAdminSession);
  const users = rawUsers.map(normalizeAdminUser);
  const now = Date.now();
  const match = sessions.find(
    (s) =>
      timingSafeStringEqual(s.tokenHash, targetHash) &&
      new Date(s.expiresAt).getTime() > now
  );

  if (match) {
    const liveUser = users.find((u) => u.id === match.userId);
    if (!liveUser || liveUser.status !== "active") {
      return null;
    }
    return { userId: liveUser.id, username: liveUser.username, role: liveUser.role };
  }

  if (
    Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) &&
    getActiveBackend() === "json"
  ) {
    const stateless = verifySignedStatelessToken(rawToken);
    if (!stateless) return null;
    const liveUser = users.find((u) => u.id === stateless.userId);
    if (liveUser && liveUser.status !== "active") return null;
    return liveUser
      ? { userId: liveUser.id, username: liveUser.username, role: liveUser.role }
      : stateless;
  }
  return null;
}

export async function deleteAdminSession(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  const targetHash = hashToken(rawToken);
  const sessions = (await readTable("admin_sessions", true)).map(normalizeAdminSession);
  const now = Date.now();
  const remaining = sessions.filter(
    (s) =>
      !timingSafeStringEqual(s.tokenHash, targetHash) &&
      new Date(s.expiresAt).getTime() > now
  );
  await writeTable("admin_sessions", remaining);
}
