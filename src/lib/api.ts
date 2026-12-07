import {
  SEED_COMMITTEES,
  SEED_EVENTS,
  SEED_MEMBERS,
  SEED_NOTICES,
  SEED_NOTIFICATIONS,
  SEED_SETTINGS,
} from "../data/seedData";
import type {
  AdminAccountStatus,
  AdminRole,
  AdminSessionStatus,
  AdminUserSummary,
  AppNotification,
  ClubEvent,
  Committee,
  CommitteeMember,
  ContactMessage,
  Donation,
  DonationMethod,
  Member,
  Notice,
  NotificationType,
  PhotoVisibility,
  RecycleBinItem,
  SiteSettings,
} from "../types";

// Keep admin session token strictly in JS memory (never localStorage/sessionStorage).
let memoryAdminToken: string | null = null;
const authListeners = new Set<(authed: boolean) => void>();

export function getAdminToken(): string | null {
  return memoryAdminToken;
}

export function setAdminToken(token: string | null): void {
  memoryAdminToken = token;
  const authed = Boolean(token);
  authListeners.forEach((fn) => fn(authed));
}

export function subscribeAdminAuth(listener: (authed: boolean) => void): () => void {
  authListeners.add(listener);
  return () => {
    authListeners.delete(listener);
  };
}

const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

export function toBnNumber(value: string | number): string {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function formatBnDate(raw: string): string {
  if (!raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return toBnNumber(raw);
  try {
    return new Intl.DateTimeFormat("bn-BD", {
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(d);
  } catch {
    return toBnNumber(raw.slice(0, 10));
  }
}

export function isSafeHttpUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  if (memoryAdminToken) {
    headers.Authorization = `Bearer ${memoryAdminToken}`;
  }
  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  if (!res.ok) {
    if (res.status === 401 && memoryAdminToken) {
      setAdminToken(null);
    }
    const errMsg =
      (parsed as { error?: string } | null)?.error ||
      `অনুরোধ সম্পন্ন করা যায়নি (HTTP ${res.status})। আবার চেষ্টা করুন।`;
    throw new Error(errMsg);
  }
  return parsed as T;
}

/**
 * Compresses an uploaded image file iteratively so the resulting base64 data URL
 * stays safely <= 44,000 characters (compatible with Google Sheets 50k cell limit).
 */
export function compressImageDataUrl(
  file: File,
  maxChars = 44_000
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("অনুগ্রহ করে একটি বৈধ ছবির ফাইল নির্বাচন করুন।"));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("ছবি পড়া সম্ভব হয়নি।"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("ছবি প্রক্রিয়াকরণে সমস্যা হয়েছে।"));
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("ব্রাউজারে ছবি কম্প্রেস করা যাচ্ছে না।"));
          return;
        }
        const dimensions = [420, 320, 260, 200, 160, 128];
        const qualities = [0.8, 0.68, 0.56, 0.45, 0.35, 0.25];
        let best = "";
        for (const maxSide of dimensions) {
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          canvas.width = w;
          canvas.height = h;
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          for (const q of qualities) {
            const candidate = canvas.toDataURL("image/jpeg", q);
            best = candidate;
            if (candidate.length <= maxChars) {
              resolve(candidate);
              return;
            }
          }
        }
        if (best.length <= 47_500) {
          resolve(best);
        } else {
          reject(new Error("ছবির সাইজ কমানো সম্ভব হয়নি। আরেকটি ছোট ছবি দিন।"));
        }
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

// --- Public Reads (with graceful fallback to local seed data if API is offline) ---

export async function fetchMembers(): Promise<Member[]> {
  try {
    return await requestJson<Member[]>("/api/members");
  } catch {
    return SEED_MEMBERS;
  }
}

export async function fetchMember(id: string): Promise<Member | null> {
  try {
    return await requestJson<Member>(`/api/members/${encodeURIComponent(id)}`);
  } catch {
    return SEED_MEMBERS.find((m) => m.id === id) || null;
  }
}

export async function fetchCommittees(): Promise<Committee[]> {
  try {
    return await requestJson<Committee[]>("/api/committees");
  } catch {
    return SEED_COMMITTEES;
  }
}

export async function fetchCommittee(id: string): Promise<Committee | null> {
  try {
    return await requestJson<Committee>(`/api/committees/${encodeURIComponent(id)}`);
  } catch {
    return SEED_COMMITTEES.find((c) => c.id === id) || null;
  }
}

export async function fetchEvents(): Promise<ClubEvent[]> {
  try {
    return await requestJson<ClubEvent[]>("/api/events");
  } catch {
    return SEED_EVENTS;
  }
}

export async function fetchNotices(): Promise<Notice[]> {
  try {
    return await requestJson<Notice[]>("/api/notices");
  } catch {
    return SEED_NOTICES;
  }
}

export async function fetchNotifications(): Promise<AppNotification[]> {
  try {
    return await requestJson<AppNotification[]>("/api/notifications");
  } catch {
    return SEED_NOTIFICATIONS;
  }
}

export async function fetchSettings(): Promise<SiteSettings> {
  try {
    return await requestJson<SiteSettings>("/api/settings");
  } catch {
    return SEED_SETTINGS;
  }
}

// --- Public Submissions ---

export async function uploadImage(dataUrl: string): Promise<string> {
  const res = await requestJson<{ url: string }>("/api/upload", {
    method: "POST",
    body: JSON.stringify({ dataUrl }),
  });
  return res.url;
}

export async function submitMember(input: {
  name: string;
  age: number;
  profession: string;
  area: string;
  education: string;
  phone: string;
  email: string;
  hobbies: string;
  about: string;
  photo: string;
  photoVisibility: PhotoVisibility;
}): Promise<Member> {
  return requestJson<Member>("/api/members", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function submitContactMessage(input: {
  name: string;
  email: string;
  message: string;
}): Promise<{ id: string }> {
  return requestJson<{ id: string }>("/api/messages", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function submitDonation(input: {
  donorName: string;
  phone: string;
  method: DonationMethod;
  amount: number;
  transactionId: string;
  note: string;
}): Promise<{ id: string; status: string }> {
  return requestJson<{ id: string; status: string }>("/api/donations", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

// --- Admin Auth ---

export async function fetchAdminStatus(): Promise<AdminSessionStatus> {
  return requestJson<AdminSessionStatus>("/api/admin/status");
}

export async function bootstrapAdmin(
  username: string,
  password: string
): Promise<{ token: string; username: string; role: AdminRole }> {
  const data = await requestJson<{ token: string; username: string; role: AdminRole }>(
    "/api/admin/bootstrap",
    {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }
  );
  setAdminToken(data.token);
  return data;
}

export async function loginAdmin(
  username: string,
  password: string
): Promise<{ token: string; username: string; role: AdminRole }> {
  const data = await requestJson<{ token: string; username: string; role: AdminRole }>(
    "/api/admin/login",
    {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }
  );
  setAdminToken(data.token);
  return data;
}

export async function logoutAdmin(): Promise<void> {
  try {
    await requestJson<{ ok: boolean }>("/api/admin/logout", { method: "POST" });
  } finally {
    setAdminToken(null);
  }
}

export async function fetchAdminUsers(): Promise<AdminUserSummary[]> {
  return requestJson<AdminUserSummary[]>("/api/admin/users");
}

export async function createAdminAccount(
  username: string,
  password: string,
  role: AdminRole = "moderator"
): Promise<AdminUserSummary> {
  return requestJson<AdminUserSummary>("/api/admin/users", {
    method: "POST",
    body: JSON.stringify({ username, password, role }),
  });
}

export async function updateAdminAccount(
  id: string,
  patch: { role?: AdminRole; status?: AdminAccountStatus }
): Promise<AdminUserSummary> {
  return requestJson<AdminUserSummary>(
    `/api/admin/users/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: JSON.stringify(patch),
    }
  );
}

export async function deleteAdminAccount(id: string): Promise<void> {
  await requestJson<{ ok: boolean }>(
    `/api/admin/users/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
    }
  );
}

export async function changeAdminPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  await requestJson<{ ok: boolean }>("/api/admin/change-password", {
    method: "POST",
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

// --- Recycle Bin (Admin only) ---

export async function adminFetchRecycleBin(): Promise<RecycleBinItem[]> {
  return requestJson<RecycleBinItem[]>("/api/recycle-bin");
}

export async function adminRestoreRecycleBinItem(
  id: string
): Promise<{ ok: boolean; restoredType: string; title: string }> {
  return requestJson<{ ok: boolean; restoredType: string; title: string }>(
    `/api/recycle-bin/${encodeURIComponent(id)}/restore`,
    { method: "POST" }
  );
}

export async function adminPermanentDeleteRecycleBinItem(
  id: string
): Promise<void> {
  await requestJson<{ ok: boolean }>(
    `/api/recycle-bin/${encodeURIComponent(id)}`,
    { method: "DELETE" }
  );
}

export async function adminEmptyRecycleBin(): Promise<void> {
  await requestJson<{ ok: boolean }>("/api/recycle-bin", {
    method: "DELETE",
  });
}

// --- Admin CRUD ---

export async function adminFetchMembers(): Promise<Member[]> {
  return requestJson<Member[]>("/api/members");
}

export async function adminUpdateMember(
  id: string,
  patch: Partial<Member>
): Promise<Member> {
  return requestJson<Member>(`/api/members/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(patch),
  });
}

export async function adminDeleteMember(id: string): Promise<void> {
  await requestJson<{ ok: boolean }>(`/api/members/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function adminCreateCommittee(
  name: string,
  description: string
): Promise<Committee> {
  return requestJson<Committee>("/api/committees", {
    method: "POST",
    body: JSON.stringify({ name, description }),
  });
}

export async function adminUpdateCommittee(
  id: string,
  patch: { name?: string; description?: string }
): Promise<Omit<Committee, "members">> {
  return requestJson<Omit<Committee, "members">>(
    `/api/committees/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      body: JSON.stringify(patch),
    }
  );
}

export async function adminDeleteCommittee(id: string): Promise<void> {
  await requestJson<{ ok: boolean }>(`/api/committees/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function adminAddCommitteeMember(
  committeeId: string,
  payload: { memberId?: string; name?: string; position: string; photo?: string }
): Promise<CommitteeMember> {
  return requestJson<CommitteeMember>(
    `/api/committees/${encodeURIComponent(committeeId)}/members`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function adminBulkAddCommitteeMembers(
  committeeId: string,
  items: { memberId: string; position: string }[],
  defaultPosition = "সদস্য"
): Promise<{ added: number; skipped: number }> {
  return requestJson<{ added: number; skipped: number }>(
    `/api/committees/${encodeURIComponent(committeeId)}/members/bulk`,
    {
      method: "POST",
      body: JSON.stringify({ items, defaultPosition }),
    }
  );
}

export async function adminUpdateCommitteeMember(
  id: string,
  patch: { position?: string; name?: string }
): Promise<CommitteeMember> {
  return requestJson<CommitteeMember>(
    `/api/committee-members/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      body: JSON.stringify(patch),
    }
  );
}

export async function adminDeleteCommitteeMember(id: string): Promise<void> {
  await requestJson<{ ok: boolean }>(
    `/api/committee-members/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
    }
  );
}

export async function adminCreateEvent(
  input: Omit<ClubEvent, "id" | "createdAt">
): Promise<ClubEvent> {
  return requestJson<ClubEvent>("/api/events", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function adminDeleteEvent(id: string): Promise<void> {
  await requestJson<{ ok: boolean }>(`/api/events/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function adminCreateNotice(
  input: Omit<Notice, "id" | "createdAt">
): Promise<Notice> {
  return requestJson<Notice>("/api/notices", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function adminDeleteNotice(id: string): Promise<void> {
  await requestJson<{ ok: boolean }>(`/api/notices/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function adminCreateNotification(input: {
  title: string;
  message: string;
  type: NotificationType;
}): Promise<AppNotification> {
  return requestJson<AppNotification>("/api/notifications", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function adminDeleteNotification(id: string): Promise<void> {
  await requestJson<{ ok: boolean }>(
    `/api/notifications/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
    }
  );
}

export async function adminFetchDonations(): Promise<Donation[]> {
  return requestJson<Donation[]>("/api/donations");
}

export async function adminVerifyDonation(id: string): Promise<Donation> {
  return requestJson<Donation>(
    `/api/donations/${encodeURIComponent(id)}/verify`,
    {
      method: "PUT",
    }
  );
}

export async function adminDeleteDonation(id: string): Promise<void> {
  await requestJson<{ ok: boolean }>(`/api/donations/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function adminFetchMessages(): Promise<ContactMessage[]> {
  return requestJson<ContactMessage[]>("/api/messages");
}

export async function adminDeleteMessage(id: string): Promise<void> {
  await requestJson<{ ok: boolean }>(`/api/messages/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function adminUpdateSettings(
  patch: Partial<SiteSettings>
): Promise<SiteSettings> {
  return requestJson<SiteSettings>("/api/settings", {
    method: "PUT",
    body: JSON.stringify(patch),
  });
}
