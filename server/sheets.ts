import type { StoragePayload } from "../src/types";

const ALLOWED_SHEET_HOSTS = new Set([
  "script.google.com",
  "script.googleusercontent.com",
]);

const CACHE_TTL_MS = 30_000;
const REQUEST_TIMEOUT_MS = 40_000;
const MAX_CELL_CHARS = 48_000;

export class SheetsAuthError extends Error {
  constructor() {
    super(
      "Google Sheet অনুমোদন ব্যর্থ হয়েছে: Environment Variables-এ GOOGLE_SHEET_SECRET যুক্ত করুন এবং Apps Script-এর API_SECRET-এর সাথে হুবহু মিলিয়ে নিন।"
    );
    this.name = "SheetsAuthError";
  }
}

export class SheetsTimeoutError extends Error {
  constructor() {
    super(
      "Google Sheets থেকে সাড়া পেতে নির্ধারিত সময়ের চেয়ে বেশি সময় লাগছে। অনুগ্রহ করে কয়েক সেকেন্ড পর আবার চেষ্টা করুন।"
    );
    this.name = "SheetsTimeoutError";
  }
}

let cachedData: StoragePayload | null = null;
let cacheTimestamp = 0;
let inFlightRead: Promise<StoragePayload> | null = null;
let lastAuthError = false;

export function hasSheetsAuthError(): boolean {
  return lastAuthError;
}

export function getValidatedSheetUrl(): string | null {
  const raw = (process.env.GOOGLE_SHEET_URL || "").trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") {
      throw new Error("GOOGLE_SHEET_URL must use https:");
    }
    if (!ALLOWED_SHEET_HOSTS.has(parsed.hostname.toLowerCase())) {
      throw new Error(`Disallowed Google Sheet host: ${parsed.hostname}`);
    }
    return parsed.toString();
  } catch (err) {
    console.error("[sheets] Invalid GOOGLE_SHEET_URL:", err);
    return null;
  }
}

export function isSheetsEnabled(): boolean {
  return Boolean(getValidatedSheetUrl());
}

export function invalidateSheetsCache(): void {
  cachedData = null;
  cacheTimestamp = 0;
}

function getSecret(): string {
  return (process.env.GOOGLE_SHEET_SECRET || "").trim();
}

function sanitizeRowsForSheet<T extends Record<string, unknown>>(rows: T[]): Record<string, string>[] {
  return rows.map((row) => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(row)) {
      let s = v === undefined || v === null ? "" : String(v);
      if (s.length > MAX_CELL_CHARS) s = s.slice(0, MAX_CELL_CHARS);
      out[k] = s;
    }
    return out;
  });
}

function normalizePayload(raw: Record<string, unknown>): StoragePayload {
  const arr = (key: string) => (Array.isArray(raw[key]) ? (raw[key] as Record<string, string>[]) : []);
  return {
    members: arr("members").map((m) => ({
      id: String(m.id || ""),
      memberNumber: String(m.memberNumber || m.id || ""),
      name: String(m.name || ""),
      age: Number(m.age) || 22,
      profession: String(m.profession || ""),
      area: String(m.area || ""),
      education: String(m.education || ""),
      phone: String(m.phone || ""),
      email: String(m.email || ""),
      hobbies: String(m.hobbies || ""),
      about: String(m.about || ""),
      photo: String(m.photo || ""),
      photoVisibility: m.photoVisibility === "hide" ? "hide" : "show",
      createdAt: String(m.createdAt || new Date().toISOString()),
    })),
    committees: arr("committees").map((c) => ({
      id: String(c.id || ""),
      name: String(c.name || ""),
      description: String(c.description || ""),
      orderIndex: Number(c.orderIndex) || 0,
      createdAt: String(c.createdAt || new Date().toISOString()),
    })),
    committee_members: arr("committee_members").map((cm) => ({
      id: String(cm.id || ""),
      committeeId: String(cm.committeeId || ""),
      memberId: String(cm.memberId || ""),
      name: String(cm.name || ""),
      position: String(cm.position || ""),
      photo: String(cm.photo || ""),
      orderIndex: Number(cm.orderIndex) || 0,
      createdAt: String(cm.createdAt || new Date().toISOString()),
    })),
    events: arr("events").map((e) => ({
      id: String(e.id || ""),
      title: String(e.title || ""),
      date: String(e.date || ""),
      time: String(e.time || ""),
      location: String(e.location || ""),
      description: String(e.description || ""),
      createdAt: String(e.createdAt || new Date().toISOString()),
    })),
    notices: arr("notices").map((n) => ({
      id: String(n.id || ""),
      title: String(n.title || ""),
      date: String(n.date || ""),
      content: String(n.content || ""),
      createdAt: String(n.createdAt || new Date().toISOString()),
    })),
    notifications: arr("notifications").map((n) => ({
      id: String(n.id || ""),
      title: String(n.title || ""),
      message: String(n.message || ""),
      type: n.type === "alert" || n.type === "announcement" ? n.type : "info",
      createdAt: String(n.createdAt || new Date().toISOString()),
    })),
    donations: arr("donations").map((d) => ({
      id: String(d.id || ""),
      donorName: String(d.donorName || ""),
      phone: String(d.phone || ""),
      method: d.method === "নগদ" || d.method === "রকেট" ? d.method : "বিকাশ",
      amount: Number(d.amount) || 0,
      transactionId: String(d.transactionId || ""),
      note: String(d.note || ""),
      status: d.status === "verified" ? "verified" : "pending",
      createdAt: String(d.createdAt || new Date().toISOString()),
    })),
    messages: arr("messages").map((m) => ({
      id: String(m.id || ""),
      name: String(m.name || ""),
      email: String(m.email || ""),
      message: String(m.message || ""),
      createdAt: String(m.createdAt || new Date().toISOString()),
    })),
    settings: arr("settings").map((s) => ({
      key: String(s.key || ""),
      value: String(s.value || ""),
    })),
    admin_users: arr("admin_users").map((u) => ({
      id: String(u.id || ""),
      username: String(u.username || ""),
      passwordHash: String(u.passwordHash || ""),
      role: u.role === "moderator" ? "moderator" : "admin",
      status: u.status === "revoked" ? "revoked" : "active",
      createdAt: String(u.createdAt || new Date().toISOString()),
    })),
    admin_sessions: arr("admin_sessions").map((s) => ({
      tokenHash: String(s.tokenHash || ""),
      userId: String(s.userId || ""),
      username: String(s.username || ""),
      role: s.role === "moderator" ? "moderator" : "admin",
      expiresAt: String(s.expiresAt || ""),
      createdAt: String(s.createdAt || new Date().toISOString()),
    })),
    recycle_bin: arr("recycle_bin").map((r) => ({
      id: String(r.id || ""),
      entityType: (
        [
          "member",
          "committee",
          "committee_member",
          "event",
          "notice",
          "notification",
          "donation",
          "message",
        ].includes(String(r.entityType))
          ? r.entityType
          : "member"
      ) as StoragePayload["recycle_bin"][number]["entityType"],
      entityId: String(r.entityId || ""),
      title: String(r.title || ""),
      dataJson: String(r.dataJson || "{}"),
      deletedBy: String(r.deletedBy || ""),
      deletedByRole: r.deletedByRole === "moderator" ? "moderator" : "admin",
      deletedAt: String(r.deletedAt || new Date().toISOString()),
    })),
  };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal, redirect: "follow" });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new SheetsTimeoutError();
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function sheetsReadAll(forceRefresh = false): Promise<StoragePayload> {
  const now = Date.now();
  if (!forceRefresh && cachedData && now - cacheTimestamp < CACHE_TTL_MS) {
    return cachedData;
  }
  if (!forceRefresh && inFlightRead) {
    return inFlightRead;
  }

  const baseUrl = getValidatedSheetUrl();
  if (!baseUrl) {
    throw new Error("Google Sheets URL is not configured or invalid");
  }

  const secret = getSecret();
  inFlightRead = (async () => {
    const res = await fetchWithTimeout(baseUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "readAll", secret }),
    });
    if (!res.ok) {
      throw new Error(`Google Sheets HTTP ${res.status}`);
    }
    const json = (await res.json()) as { ok?: boolean; data?: Record<string, unknown>; error?: string };
    if (!json.ok || !json.data) {
      if (String(json.error || "").toLowerCase().includes("unauthorized")) {
        lastAuthError = true;
        throw new SheetsAuthError();
      }
      throw new Error(json.error || "Invalid response from Google Sheets");
    }
    lastAuthError = false;
    const normalized = normalizePayload(json.data);
    cachedData = normalized;
    cacheTimestamp = Date.now();
    return normalized;
  })();

  try {
    return await inFlightRead;
  } catch (err) {
    if (!forceRefresh && cachedData && err instanceof SheetsTimeoutError) {
      return cachedData;
    }
    throw err;
  } finally {
    inFlightRead = null;
  }
}

export async function sheetsWriteTable<K extends keyof StoragePayload>(
  table: K,
  rows: StoragePayload[K]
): Promise<void> {
  const baseUrl = getValidatedSheetUrl();
  if (!baseUrl) {
    throw new Error("Google Sheets URL is not configured or invalid");
  }
  const res = await fetchWithTimeout(baseUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "writeTable",
      secret: getSecret(),
      table,
      rows: sanitizeRowsForSheet(rows as unknown as Record<string, unknown>[]),
    }),
  });
  if (!res.ok) {
    throw new Error(`Google Sheets write HTTP ${res.status}`);
  }
  const json = (await res.json()) as { ok?: boolean; error?: string };
  if (!json.ok) {
    const errText = String(json.error || "");
    if (errText.toLowerCase().includes("unauthorized")) {
      lastAuthError = true;
      throw new SheetsAuthError();
    }
    if (errText.includes("Invalid table: recycle_bin")) {
      throw new Error(
        "রিসাইকেল বিন ব্যবহার করতে Google Apps Script (Code.gs) নতুন ভার্সনে আপডেট করে Deploy করুন।"
      );
    }
    throw new Error(errText || "Google Sheets write failed");
  }
  lastAuthError = false;
  if (cachedData) {
    cachedData = { ...cachedData, [table]: rows };
    cacheTimestamp = Date.now();
  }
}

export async function sheetsWriteAll(data: StoragePayload): Promise<void> {
  const baseUrl = getValidatedSheetUrl();
  if (!baseUrl) {
    throw new Error("Google Sheets URL is not configured or invalid");
  }
  const sanitized: Record<string, Record<string, string>[]> = {};
  for (const key of Object.keys(data) as (keyof StoragePayload)[]) {
    sanitized[key] = sanitizeRowsForSheet(data[key] as unknown as Record<string, unknown>[]);
  }
  const res = await fetchWithTimeout(baseUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "writeAll",
      secret: getSecret(),
      data: sanitized,
    }),
  });
  if (!res.ok) {
    throw new Error(`Google Sheets writeAll HTTP ${res.status}`);
  }
  const json = (await res.json()) as { ok?: boolean; error?: string };
  if (!json.ok) {
    if (String(json.error || "").toLowerCase().includes("unauthorized")) {
      lastAuthError = true;
      throw new SheetsAuthError();
    }
    throw new Error(json.error || "Google Sheets writeAll failed");
  }
  lastAuthError = false;
  cachedData = data;
  cacheTimestamp = Date.now();
}
