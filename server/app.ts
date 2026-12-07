import express, { type NextFunction, type Request, type Response } from "express";
import type { AdminAccountStatus, AdminRole } from "../src/types";
import {
  addCommitteeMember,
  bulkAddCommitteeMembers,
  createAdminSession,
  createAdminUser,
  createCommittee,
  createDonation,
  createEvent,
  createMember,
  createMessage,
  createNotice,
  createNotification,
  deleteAdminSession,
  deleteAdminUser,
  deleteCommittee,
  deleteCommitteeMember,
  deleteDonation,
  deleteEvent,
  deleteMember,
  deleteMessage,
  deleteNotice,
  deleteNotification,
  emptyRecycleBin,
  findAdminByUsername,
  getActiveBackend,
  getCommitteeById,
  getMemberById,
  getSettings,
  hasAnyAdminUser,
  hasSheetsAuthError,
  listAdminUsers,
  listCommittees,
  listDonations,
  listEvents,
  listMembers,
  listMessages,
  listNotices,
  listNotifications,
  listRecycleBin,
  permanentDeleteRecycleBinItem,
  restoreRecycleBinItem,
  type SessionActor,
  SheetsAuthError,
  SheetsTimeoutError,
  stripPrivateMemberFields,
  timingSafeStringEqual,
  updateAdminUser,
  updateCommittee,
  updateCommitteeMember,
  updateMember,
  updateSettings,
  upsertAdminUserPassword,
  validateAdminSession,
  verifyDonation,
  verifyPassword,
} from "./db.js";

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "2mb" }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  next();
});

// Simple in-memory rate limiter for auth & public submissions
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimit(keyPrefix: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip =
      String(req.headers["x-forwarded-for"] || "")
        .split(",")[0]
        .trim() ||
      req.socket.remoteAddress ||
      "unknown";
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      return res.status(429).json({
        error: "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।",
      });
    }
    bucket.count += 1;
    return next();
  };
}

function extractBearerToken(req: Request): string | undefined {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) return undefined;
  return auth.slice(7).trim();
}

interface AuthedRequest extends Request {
  adminUser?: SessionActor;
}

async function getOptionalStaff(req: Request): Promise<SessionActor | null> {
  const token = extractBearerToken(req);
  return validateAdminSession(token);
}

/** Allows active Admin OR active Moderator */
async function requireStaff(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const session = await getOptionalStaff(req);
    if (!session) {
      return res.status(401).json({ error: "লগইন অনুমোদন প্রয়োজন বা সেশন বাতিল হয়েছে।" });
    }
    req.adminUser = session;
    return next();
  } catch (err) {
    return next(err);
  }
}

/** Allows ONLY active Admin (blocks Moderator with 403 Forbidden) */
async function requireAdminOnly(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const session = await getOptionalStaff(req);
    if (!session) {
      return res.status(401).json({ error: "অ্যাডমিন অনুমোদন প্রয়োজন।" });
    }
    if (session.role !== "admin") {
      return res.status(403).json({
        error: "এই কাজটির জন্য শুধুমাত্র অ্যাডমিন অনুমতি প্রয়োজন।",
      });
    }
    req.adminUser = session;
    return next();
  } catch (err) {
    return next(err);
  }
}

function cleanText(val: unknown, maxLen: number): string {
  return String(val ?? "")
    .replace(/\u0000/g, "")
    .trim()
    .slice(0, maxLen);
}

function validateSafeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function validateSafeImageValue(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.length > 48_000) return null;
  if (trimmed.startsWith("/src/assets/") || trimmed.startsWith("/assets/")) {
    if (trimmed.includes("..")) return null;
    return trimmed;
  }
  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  return validateSafeExternalUrl(trimmed);
}

function getEnvAdminConfig(): { username: string; password: string } | null {
  const password = (process.env.ADMIN_PASSWORD || "").trim();
  if (password.length < 6) return null;
  const username = (process.env.ADMIN_USERNAME || "Nazmul").trim() || "Nazmul";
  return { username, password };
}

// --- Health ---
app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

// --- Admin / Moderator Auth ---
app.get("/api/admin/status", async (req, res, next) => {
  try {
    const session = await getOptionalStaff(req);
    const envAdmin = getEnvAdminConfig();
    const hasAdmin = await hasAnyAdminUser();
    const ephemeral =
      Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) &&
      getActiveBackend() === "json";
    res.json({
      authenticated: Boolean(session),
      needsSetup: !hasAdmin && !envAdmin,
      hasEnvAdmin: Boolean(envAdmin),
      ephemeral,
      sheetsAuthError: hasSheetsAuthError(),
      username: session?.username,
      role: session?.role,
    });
  } catch (err) {
    next(err);
  }
});

app.post(
  "/api/admin/bootstrap",
  rateLimit("bootstrap", 10, 15 * 60 * 1000),
  async (req, res, next) => {
    try {
      const envAdmin = getEnvAdminConfig();
      const hasAdmin = await hasAnyAdminUser();
      if (hasAdmin || envAdmin) {
        return res.status(403).json({
          error: "অ্যাডমিন অ্যাকাউন্ট ইতিমধ্যে কনফিগার করা আছে। লগইন করুন।",
        });
      }
      const username = cleanText(req.body?.username, 50);
      const password = String(req.body?.password || "");
      if (username.length < 3 || !/^[a-zA-Z0-9._-]+$/.test(username)) {
        return res.status(400).json({
          error: "ইউজারনেমে কমপক্ষে ৩টি ইংরেজি অক্ষর বা সংখ্যা দিন।",
        });
      }
      if (password.length < 6 || password.length > 128) {
        return res.status(400).json({
          error: "পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।",
        });
      }
      const created = await createAdminUser(username, password, "admin");
      const token = await createAdminSession(created.id, created.username, "admin");
      res.status(201).json({ token, username: created.username, role: "admin" });
    } catch (err) {
      next(err);
    }
  }
);

app.post(
  "/api/admin/login",
  rateLimit("login", 15, 15 * 60 * 1000),
  async (req, res, next) => {
    try {
      const username = cleanText(req.body?.username, 80);
      const password = String(req.body?.password || "");
      if (!username || !password) {
        return res.status(400).json({ error: "ইউজারনেম এবং পাসওয়ার্ড দিন।" });
      }

      // 1. Server-side environment variable override (always active admin)
      const envAdmin = getEnvAdminConfig();
      if (
        envAdmin &&
        username.toLowerCase() === envAdmin.username.toLowerCase() &&
        timingSafeStringEqual(password, envAdmin.password)
      ) {
        const synced = await upsertAdminUserPassword(
          envAdmin.username,
          envAdmin.password,
          "admin"
        );
        const token = await createAdminSession(synced.id, synced.username, "admin");
        return res.json({ token, username: synced.username, role: "admin" });
      }

      // 2. Stored scrypt admin/moderator user lookup (case-insensitive)
      const user = await findAdminByUsername(username);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        return res.status(401).json({ error: "ভুল ইউজারনেম বা পাসওয়ার্ড।" });
      }
      if (user.status === "revoked") {
        return res.status(403).json({
          error: "আপনার অ্যাকাউন্টের অনুমতি বাতিল করা হয়েছে। অ্যাডমিনের সাথে যোগাযোগ করুন।",
        });
      }

      const token = await createAdminSession(user.id, user.username, user.role);
      return res.json({ token, username: user.username, role: user.role });
    } catch (err) {
      return next(err);
    }
  }
);

app.post("/api/admin/logout", async (req, res, next) => {
  try {
    await deleteAdminSession(extractBearerToken(req));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Admin user management (Admin only)
app.get("/api/admin/users", requireAdminOnly, async (_req, res, next) => {
  try {
    res.json(await listAdminUsers());
  } catch (err) {
    next(err);
  }
});

app.post("/api/admin/users", requireAdminOnly, async (req, res, next) => {
  try {
    const username = cleanText(req.body?.username, 50);
    const password = String(req.body?.password || "");
    const rawRole = String(req.body?.role || "moderator").trim();
    const role: AdminRole = rawRole === "admin" ? "admin" : "moderator";

    if (username.length < 3 || !/^[a-zA-Z0-9._-]+$/.test(username)) {
      return res.status(400).json({
        error: "ইউজারনেমে কমপক্ষে ৩টি ইংরেজি অক্ষর বা সংখ্যা দিন।",
      });
    }
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({
        error: "পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।",
      });
    }
    const created = await createAdminUser(username, password, role);
    res.status(201).json(created);
  } catch (err) {
    const message = err instanceof Error ? err.message : "তৈরি করা যায়নি";
    if (message.includes("ইতিমধ্যে")) {
      return res.status(409).json({ error: message });
    }
    next(err);
  }
});

app.patch(
  "/api/admin/users/:id",
  requireAdminOnly,
  async (req: AuthedRequest, res, next) => {
    try {
      const id = String(req.params.id || "");
      const patch: { role?: AdminRole; status?: AdminAccountStatus } = {};
      if (req.body?.role !== undefined) {
        if (req.body.role !== "admin" && req.body.role !== "moderator") {
          return res.status(400).json({ error: "অবৈধ রোল নির্বাচন করা হয়েছে।" });
        }
        patch.role = req.body.role;
      }
      if (req.body?.status !== undefined) {
        if (req.body.status !== "active" && req.body.status !== "revoked") {
          return res.status(400).json({ error: "অবৈধ স্ট্যাটাস নির্বাচন করা হয়েছে।" });
        }
        patch.status = req.body.status;
      }
      if (!patch.role && !patch.status) {
        return res.status(400).json({ error: "হালনাগাদ করার মতো কোনো তথ্য নেই।" });
      }
      const updated = await updateAdminUser(id, patch, req.adminUser!.userId);
      res.json(updated);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("পাওয়া যায়নি")) return res.status(404).json({ error: msg });
      if (msg.includes("নিজের") || msg.includes("অন্তত একজন")) {
        return res.status(400).json({ error: msg });
      }
      next(err);
    }
  }
);

app.delete(
  "/api/admin/users/:id",
  requireAdminOnly,
  async (req: AuthedRequest, res, next) => {
    try {
      const ok = await deleteAdminUser(
        String(req.params.id || ""),
        req.adminUser!.userId
      );
      if (!ok) return res.status(404).json({ error: "ব্যবহারকারী পাওয়া যায়নি।" });
      res.json({ ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("নিজের") || msg.includes("সর্বশেষ")) {
        return res.status(400).json({ error: msg });
      }
      next(err);
    }
  }
);

// Change own password (Admin & Moderator)
app.post(
  "/api/admin/change-password",
  requireStaff,
  async (req: AuthedRequest, res, next) => {
    try {
      const currentPassword = String(req.body?.currentPassword || "");
      const newPassword = String(req.body?.newPassword || "");
      if (newPassword.length < 6 || newPassword.length > 128) {
        return res.status(400).json({
          error: "নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।",
        });
      }
      const username = req.adminUser!.username;
      const user = await findAdminByUsername(username);
      const envAdmin = getEnvAdminConfig();
      const matchesEnv =
        Boolean(envAdmin) &&
        req.adminUser!.role === "admin" &&
        username.toLowerCase() === envAdmin!.username.toLowerCase() &&
        timingSafeStringEqual(currentPassword, envAdmin!.password);
      const matchesDb = Boolean(user) && verifyPassword(currentPassword, user!.passwordHash);

      if (!matchesDb && !matchesEnv) {
        return res.status(400).json({ error: "বর্তমান পাসওয়ার্ড সঠিক নয়।" });
      }
      await upsertAdminUserPassword(username, newPassword);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

// --- Recycle Bin (Admin only) ---
app.get("/api/recycle-bin", requireAdminOnly, async (_req, res, next) => {
  try {
    res.json(await listRecycleBin());
  } catch (err) {
    next(err);
  }
});

app.post("/api/recycle-bin/:id/restore", requireAdminOnly, async (req, res, next) => {
  try {
    const result = await restoreRecycleBinItem(String(req.params.id || ""));
    if (!result) return res.status(404).json({ error: "রিসাইকেল বিনে আইটেমটি পাওয়া যায়নি।" });
    res.json({ ok: true, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("আগে কমিটিটি") || msg.includes("ক্ষতিগ্রস্ত") || msg.includes("পূর্ণ ডেটা")) {
      return res.status(400).json({ error: msg });
    }
    next(err);
  }
});

app.delete("/api/recycle-bin/:id", requireAdminOnly, async (req, res, next) => {
  try {
    const ok = await permanentDeleteRecycleBinItem(String(req.params.id || ""));
    if (!ok) return res.status(404).json({ error: "আইটেমটি পাওয়া যায়নি।" });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

app.delete("/api/recycle-bin", requireAdminOnly, async (_req, res, next) => {
  try {
    await emptyRecycleBin();
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// --- Upload (Serverless-safe validated data URL echo <= 48KB) ---
app.post(
  "/api/upload",
  rateLimit("upload", 30, 15 * 60 * 1000),
  (req, res) => {
    const dataUrl = String(req.body?.dataUrl || "").trim();
    if (!/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) {
      return res.status(400).json({ error: "বৈধ ছবির ফাইল নির্বাচন করুন।" });
    }
    if (dataUrl.length > 48_000) {
      return res.status(413).json({
        error: "ছবির সাইজ অনেক বড়। ছোট ছবি আপলোড করুন।",
      });
    }
    return res.json({ url: dataUrl });
  }
);

// --- Members ---
app.get("/api/members", async (req, res, next) => {
  try {
    const staff = await getOptionalStaff(req);
    const includePrivate = staff?.role === "admin";
    const members = await listMembers(includePrivate);
    res.json(members);
  } catch (err) {
    next(err);
  }
});

app.get("/api/members/:id", async (req, res, next) => {
  try {
    const staff = await getOptionalStaff(req);
    const includePrivate = staff?.role === "admin";
    const member = await getMemberById(req.params.id, includePrivate);
    if (!member) return res.status(404).json({ error: "সদস্য পাওয়া যায়নি।" });
    res.json(member);
  } catch (err) {
    next(err);
  }
});

app.post(
  "/api/members",
  rateLimit("member-create", 20, 15 * 60 * 1000),
  async (req, res, next) => {
    try {
      const name = cleanText(req.body?.name, 120);
      const age = Number(req.body?.age);
      const profession = cleanText(req.body?.profession, 120);
      const area = cleanText(req.body?.area, 120);
      const education = cleanText(req.body?.education, 160);
      const phone = cleanText(req.body?.phone, 40);
      const email = cleanText(req.body?.email, 120);
      const hobbies = cleanText(req.body?.hobbies, 300);
      const about = cleanText(req.body?.about, 1000);
      const photoVisibility = req.body?.photoVisibility === "hide" ? "hide" : "show";
      const safePhoto = validateSafeImageValue(String(req.body?.photo || ""));

      if (!name || name.length < 2) {
        return res.status(400).json({ error: "সঠিক নাম লিখুন।" });
      }
      if (!Number.isFinite(age) || age < 14 || age > 100) {
        return res.status(400).json({ error: "বয়স ১৪ থেকে ১০০ এর মধ্যে হতে হবে।" });
      }
      if (!profession || !area) {
        return res.status(400).json({ error: "পেশা ও এলাকা উল্লেখ করুন।" });
      }
      if (safePhoto === null) {
        return res.status(400).json({ error: "ছবির লিংক বা ফাইল বৈধ নয় (সর্বোচ্চ ৪৮KB)।" });
      }

      const created = await createMember({
        name,
        age: Math.round(age),
        profession,
        area,
        education,
        phone,
        email,
        hobbies,
        about,
        photo: safePhoto,
        photoVisibility,
      });

      const staff = await getOptionalStaff(req);
      res.status(201).json(staff?.role === "admin" ? created : stripPrivateMemberFields(created));
    } catch (err) {
      next(err);
    }
  }
);

app.put("/api/members/:id", requireStaff, async (req: AuthedRequest, res, next) => {
  try {
    const id = String(req.params.id || "");
    const isAdmin = req.adminUser!.role === "admin";
    const patch: Record<string, unknown> = {};
    if (req.body?.name !== undefined) {
      const name = cleanText(req.body.name, 120);
      if (name.length < 2) return res.status(400).json({ error: "সঠিক নাম লিখুন।" });
      patch.name = name;
    }
    if (isAdmin && req.body?.memberNumber !== undefined) {
      patch.memberNumber = cleanText(req.body.memberNumber, 30);
    }
    if (req.body?.age !== undefined) {
      const age = Number(req.body.age);
      if (!Number.isFinite(age) || age < 14 || age > 100) {
        return res.status(400).json({ error: "বয়স ১৪ থেকে ১০০ এর মধ্যে হতে হবে।" });
      }
      patch.age = Math.round(age);
    }
    if (req.body?.profession !== undefined) patch.profession = cleanText(req.body.profession, 120);
    if (req.body?.area !== undefined) patch.area = cleanText(req.body.area, 120);
    if (req.body?.education !== undefined) patch.education = cleanText(req.body.education, 160);
    // Preserve private phone/email when edited by a moderator
    if (isAdmin && req.body?.phone !== undefined) patch.phone = cleanText(req.body.phone, 40);
    if (isAdmin && req.body?.email !== undefined) patch.email = cleanText(req.body.email, 120);
    if (req.body?.hobbies !== undefined) patch.hobbies = cleanText(req.body.hobbies, 300);
    if (req.body?.about !== undefined) patch.about = cleanText(req.body.about, 1000);
    if (req.body?.photoVisibility !== undefined) {
      patch.photoVisibility = req.body.photoVisibility === "hide" ? "hide" : "show";
    }
    if (req.body?.photo !== undefined) {
      const safePhoto = validateSafeImageValue(String(req.body.photo || ""));
      if (safePhoto === null) {
        return res.status(400).json({ error: "ছবির লিংক বা ফাইল বৈধ নয়।" });
      }
      patch.photo = safePhoto;
    }
    const updated = await updateMember(id, patch);
    if (!updated) return res.status(404).json({ error: "সদস্য পাওয়া যায়নি।" });
    res.json(isAdmin ? updated : stripPrivateMemberFields(updated));
  } catch (err) {
    next(err);
  }
});

app.delete("/api/members/:id", requireStaff, async (req: AuthedRequest, res, next) => {
  try {
    const ok = await deleteMember(String(req.params.id || ""), req.adminUser!);
    if (!ok) return res.status(404).json({ error: "সদস্য পাওয়া যায়নি।" });
    res.json({ ok: true, movedToRecycleBin: true });
  } catch (err) {
    next(err);
  }
});

// --- Committees ---
app.get("/api/committees", async (_req, res, next) => {
  try {
    res.json(await listCommittees());
  } catch (err) {
    next(err);
  }
});

app.get("/api/committees/:id", async (req, res, next) => {
  try {
    const item = await getCommitteeById(req.params.id);
    if (!item) return res.status(404).json({ error: "কমিটি পাওয়া যায়নি।" });
    res.json(item);
  } catch (err) {
    next(err);
  }
});

app.post("/api/committees", requireStaff, async (req, res, next) => {
  try {
    const name = cleanText(req.body?.name, 120);
    const description = cleanText(req.body?.description, 500);
    if (!name) return res.status(400).json({ error: "কমিটির নাম দিন।" });
    res.status(201).json(await createCommittee(name, description));
  } catch (err) {
    next(err);
  }
});

app.put("/api/committees/:id", requireStaff, async (req, res, next) => {
  try {
    const id = String(req.params.id || "");
    const patch: { name?: string; description?: string } = {};
    if (req.body?.name !== undefined) {
      const name = cleanText(req.body.name, 120);
      if (!name) return res.status(400).json({ error: "কমিটির নাম খালি রাখা যাবে না।" });
      patch.name = name;
    }
    if (req.body?.description !== undefined) {
      patch.description = cleanText(req.body.description, 500);
    }
    const updated = await updateCommittee(id, patch);
    if (!updated) return res.status(404).json({ error: "কমিটি পাওয়া যায়নি।" });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

app.delete("/api/committees/:id", requireStaff, async (req: AuthedRequest, res, next) => {
  try {
    const ok = await deleteCommittee(String(req.params.id || ""), req.adminUser!);
    if (!ok) return res.status(404).json({ error: "কমিটি পাওয়া যায়নি।" });
    res.json({ ok: true, movedToRecycleBin: true });
  } catch (err) {
    next(err);
  }
});

app.post("/api/committees/:id/members", requireStaff, async (req, res, next) => {
  try {
    const committeeId = String(req.params.id || "");
    const memberId = cleanText(req.body?.memberId, 60);
    const position = cleanText(req.body?.position, 120);
    let name = cleanText(req.body?.name, 120);
    let photo = String(req.body?.photo || "");

    if (!position) return res.status(400).json({ error: "পদবী উল্লেখ করুন।" });

    if (memberId) {
      const linked = await getMemberById(memberId, false);
      if (!linked) return res.status(404).json({ error: "সদস্য পাওয়া যায়নি।" });
      if (!name) name = linked.name;
      if (!photo) photo = linked.photo;
    }

    if (!name) return res.status(400).json({ error: "সদস্যের নাম দিন।" });
    const safePhoto = validateSafeImageValue(photo);
    if (safePhoto === null) {
      return res.status(400).json({ error: "ছবির লিংক বা ফাইল বৈধ নয়।" });
    }

    const created = await addCommitteeMember({
      committeeId,
      memberId: memberId || undefined,
      name,
      position,
      photo: safePhoto,
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

app.post("/api/committees/:id/members/bulk", requireStaff, async (req, res, next) => {
  try {
    const committeeId = String(req.params.id || "");
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const defaultPosition = cleanText(req.body?.defaultPosition, 120) || "সদস্য";
    if (rawItems.length === 0) {
      return res.status(400).json({ error: "অন্তত একজন সদস্য নির্বাচন করুন।" });
    }
    if (rawItems.length > 100) {
      return res.status(400).json({ error: "একবারে সর্বোচ্চ ১০০ জন সদস্য যোগ করা যাবে।" });
    }
    const items: { memberId: string; position: string }[] = [];
    for (const raw of rawItems) {
      const memberId = cleanText(raw?.memberId ?? raw, 60);
      const position = cleanText(raw?.position, 120) || defaultPosition;
      if (memberId) items.push({ memberId, position });
    }
    if (items.length === 0) {
      return res.status(400).json({ error: "বৈধ সদস্য নির্বাচন করুন।" });
    }
    const result = await bulkAddCommitteeMembers(committeeId, items);
    res.status(201).json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("কমিটি পাওয়া যায়নি")) return res.status(404).json({ error: msg });
    next(err);
  }
});

app.put("/api/committee-members/:id", requireStaff, async (req, res, next) => {
  try {
    const position =
      req.body?.position !== undefined ? cleanText(req.body.position, 120) : undefined;
    const name = req.body?.name !== undefined ? cleanText(req.body.name, 120) : undefined;
    const updated = await updateCommitteeMember(String(req.params.id || ""), {
      position,
      name,
    });
    if (!updated) return res.status(404).json({ error: "তথ্য পাওয়া যায়নি।" });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

app.delete(
  "/api/committee-members/:id",
  requireStaff,
  async (req: AuthedRequest, res, next) => {
    try {
      const ok = await deleteCommitteeMember(String(req.params.id || ""), req.adminUser!);
      if (!ok) return res.status(404).json({ error: "তথ্য পাওয়া যায়নি।" });
      res.json({ ok: true, movedToRecycleBin: true });
    } catch (err) {
      next(err);
    }
  }
);

// --- Events ---
app.get("/api/events", async (_req, res, next) => {
  try {
    res.json(await listEvents());
  } catch (err) {
    next(err);
  }
});

app.post("/api/events", requireStaff, async (req, res, next) => {
  try {
    const title = cleanText(req.body?.title, 200);
    const date = cleanText(req.body?.date, 40);
    const time = cleanText(req.body?.time, 60);
    const location = cleanText(req.body?.location, 200);
    const description = cleanText(req.body?.description, 2000);
    if (!title || !date) {
      return res.status(400).json({ error: "ইভেন্টের শিরোনাম ও তারিখ দিন।" });
    }
    res.status(201).json(await createEvent({ title, date, time, location, description }));
  } catch (err) {
    next(err);
  }
});

app.delete("/api/events/:id", requireStaff, async (req: AuthedRequest, res, next) => {
  try {
    const ok = await deleteEvent(String(req.params.id || ""), req.adminUser!);
    if (!ok) return res.status(404).json({ error: "ইভেন্ট পাওয়া যায়নি।" });
    res.json({ ok: true, movedToRecycleBin: true });
  } catch (err) {
    next(err);
  }
});

// --- Notices ---
app.get("/api/notices", async (_req, res, next) => {
  try {
    res.json(await listNotices());
  } catch (err) {
    next(err);
  }
});

app.post("/api/notices", requireStaff, async (req, res, next) => {
  try {
    const title = cleanText(req.body?.title, 200);
    const date = cleanText(req.body?.date, 40) || new Date().toISOString().slice(0, 10);
    const content = cleanText(req.body?.content, 4000);
    if (!title || !content) {
      return res.status(400).json({ error: "নোটিশের শিরোনাম ও বিবরণ দিন।" });
    }
    res.status(201).json(await createNotice({ title, date, content }));
  } catch (err) {
    next(err);
  }
});

app.delete("/api/notices/:id", requireStaff, async (req: AuthedRequest, res, next) => {
  try {
    const ok = await deleteNotice(String(req.params.id || ""), req.adminUser!);
    if (!ok) return res.status(404).json({ error: "নোটিশ পাওয়া যায়নি।" });
    res.json({ ok: true, movedToRecycleBin: true });
  } catch (err) {
    next(err);
  }
});

// --- Notifications ---
app.get("/api/notifications", async (_req, res, next) => {
  try {
    res.json(await listNotifications());
  } catch (err) {
    next(err);
  }
});

app.post("/api/notifications", requireStaff, async (req, res, next) => {
  try {
    const title = cleanText(req.body?.title, 180);
    const message = cleanText(req.body?.message, 1500);
    const rawType = req.body?.type;
    const type =
      rawType === "alert" || rawType === "announcement" ? rawType : "info";
    if (!title || !message) {
      return res.status(400).json({ error: "শিরোনাম ও বার্তা লিখুন।" });
    }
    res.status(201).json(await createNotification({ title, message, type }));
  } catch (err) {
    next(err);
  }
});

app.delete(
  "/api/notifications/:id",
  requireStaff,
  async (req: AuthedRequest, res, next) => {
    try {
      const ok = await deleteNotification(String(req.params.id || ""), req.adminUser!);
      if (!ok) return res.status(404).json({ error: "নোটিফিকেশন পাওয়া যায়নি।" });
      res.json({ ok: true, movedToRecycleBin: true });
    } catch (err) {
      next(err);
    }
  }
);

// --- Donations (Admin only for read/verify/delete) ---
app.get("/api/donations", requireAdminOnly, async (_req, res, next) => {
  try {
    res.json(await listDonations());
  } catch (err) {
    next(err);
  }
});

app.post(
  "/api/donations",
  rateLimit("donation", 20, 15 * 60 * 1000),
  async (req, res, next) => {
    try {
      const donorName = cleanText(req.body?.donorName, 120);
      const phone = cleanText(req.body?.phone, 40);
      const rawMethod = cleanText(req.body?.method, 20);
      const method =
        rawMethod === "নগদ" || rawMethod === "রকেট" ? rawMethod : "বিকাশ";
      const amount = Number(req.body?.amount);
      const transactionId = cleanText(req.body?.transactionId, 80);
      const note = cleanText(req.body?.note, 500);

      if (!donorName || !phone || !transactionId) {
        return res.status(400).json({
          error: "নাম, মোবাইল নম্বর এবং ট্রানজেকশন আইডি আবশ্যক।",
        });
      }
      if (!Number.isFinite(amount) || amount < 10 || amount > 10_000_000) {
        return res.status(400).json({ error: "সঠিক অনুদানের পরিমাণ দিন।" });
      }
      const created = await createDonation({
        donorName,
        phone,
        method,
        amount: Math.round(amount),
        transactionId,
        note,
      });
      res.status(201).json({ id: created.id, status: created.status });
    } catch (err) {
      next(err);
    }
  }
);

app.put("/api/donations/:id/verify", requireAdminOnly, async (req, res, next) => {
  try {
    const updated = await verifyDonation(String(req.params.id || ""));
    if (!updated) return res.status(404).json({ error: "অনুদান পাওয়া যায়নি।" });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

app.delete(
  "/api/donations/:id",
  requireAdminOnly,
  async (req: AuthedRequest, res, next) => {
    try {
      const ok = await deleteDonation(String(req.params.id || ""), req.adminUser!);
      if (!ok) return res.status(404).json({ error: "অনুদান পাওয়া যায়নি।" });
      res.json({ ok: true, movedToRecycleBin: true });
    } catch (err) {
      next(err);
    }
  }
);

// --- Contact Messages (Admin only for read/delete) ---
app.get("/api/messages", requireAdminOnly, async (_req, res, next) => {
  try {
    res.json(await listMessages());
  } catch (err) {
    next(err);
  }
});

app.post(
  "/api/messages",
  rateLimit("contact", 15, 15 * 60 * 1000),
  async (req, res, next) => {
    try {
      const name = cleanText(req.body?.name, 120);
      const email = cleanText(req.body?.email, 120);
      const message = cleanText(req.body?.message, 2500);
      if (!name || !message) {
        return res.status(400).json({ error: "আপনার নাম ও বার্তা লিখুন।" });
      }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ error: "বৈধ ইমেইল ঠিকানা দিন।" });
      }
      const created = await createMessage({ name, email, message });
      res.status(201).json({ id: created.id });
    } catch (err) {
      next(err);
    }
  }
);

app.delete(
  "/api/messages/:id",
  requireAdminOnly,
  async (req: AuthedRequest, res, next) => {
    try {
      const ok = await deleteMessage(String(req.params.id || ""), req.adminUser!);
      if (!ok) return res.status(404).json({ error: "বার্তা পাওয়া যায়নি।" });
      res.json({ ok: true, movedToRecycleBin: true });
    } catch (err) {
      next(err);
    }
  }
);

// --- Settings (Admin only for update) ---
app.get("/api/settings", async (_req, res, next) => {
  try {
    res.json(await getSettings());
  } catch (err) {
    next(err);
  }
});

app.put("/api/settings", requireAdminOnly, async (req, res, next) => {
  try {
    const patch: { logoUrl?: string; appDownloadUrl?: string } = {};
    if (req.body?.logoUrl !== undefined) {
      const safeLogo = validateSafeImageValue(String(req.body.logoUrl || ""));
      if (safeLogo === null) {
        return res.status(400).json({ error: "লোগোর ছবি বৈধ নয় (সর্বোচ্চ ৪৮KB)।" });
      }
      patch.logoUrl = safeLogo;
    }
    if (req.body?.appDownloadUrl !== undefined) {
      const safeUrl = validateSafeExternalUrl(String(req.body.appDownloadUrl || ""));
      if (safeUrl === null) {
        return res.status(400).json({
          error: "অ্যাপ ডাউনলোড লিংকটি অবশ্যই http:// বা https:// দিয়ে শুরু হতে হবে।",
        });
      }
      patch.appDownloadUrl = safeUrl;
    }
    res.json(await updateSettings(patch));
  } catch (err) {
    next(err);
  }
});

// Unknown API routes return clean JSON 404
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API রুট পাওয়া যায়নি।" });
});

// Error handler (never leak raw stack/credentials)
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof SheetsAuthError) {
    return res.status(503).json({ error: err.message });
  }
  if (err instanceof SheetsTimeoutError) {
    return res.status(504).json({ error: err.message });
  }
  const msg = err instanceof Error ? err.message : "";
  if (msg.includes("Google Apps Script (Code.gs)")) {
    return res.status(503).json({ error: msg });
  }
  if (err instanceof Error && err.name === "AbortError") {
    return res.status(504).json({
      error: "Google Sheets থেকে সাড়া পেতে নির্ধারিত সময়ের চেয়ে বেশি সময় লাগছে। অনুগ্রহ করে কয়েক সেকেন্ড পর আবার চেষ্টা করুন।",
    });
  }
  console.error("[api error]", err);
  return res.status(500).json({
    error: "সার্ভারে একটি অস্থায়ী সমস্যা হয়েছে। অনুগ্রহ করে পরে আবার চেষ্টা করুন।",
  });
});

export default app;
