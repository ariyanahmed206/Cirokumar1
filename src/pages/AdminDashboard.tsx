import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  CalendarDays,
  CheckCircle2,
  Edit3,
  FileText,
  HeartHandshake,
  LogOut,
  Mail,
  Plus,
  Search,
  Settings,
  Shield,
  Trash2,
  Upload,
  UserCog,
  Users,
  X,
} from "lucide-react";
import {
  adminAddCommitteeMember,
  adminCreateCommittee,
  adminCreateEvent,
  adminCreateNotice,
  adminCreateNotification,
  adminDeleteCommittee,
  adminDeleteCommitteeMember,
  adminDeleteDonation,
  adminDeleteEvent,
  adminDeleteMember,
  adminDeleteMessage,
  adminDeleteNotice,
  adminDeleteNotification,
  adminBulkAddCommitteeMembers,
  adminUpdateCommittee,
  adminDeleteAccount,
  updateAdminRole,
  fetchRecycleBin,
  restoreRecycleBinItem,
  permanentlyDeleteRecycleBinItem,
  adminFetchDonations,
  adminFetchMembers,
  adminFetchMessages,
  adminUpdateCommitteeMember,
  adminUpdateMember,
  adminUpdateSettings,
  adminVerifyDonation,
  changeAdminPassword,
  compressImageDataUrl,
  createAdminAccount,
  fetchAdminUsers,
  formatBnDate,
  isSafeHttpUrl,
  logoutAdmin,
  submitMember,
  toBnNumber,
  uploadImage,
} from "../lib/api";
import { useRouter } from "../lib/router";
import { useToast } from "../lib/toast";
import { MemberAvatar } from "../components/MemberAvatar";
import { DEFAULT_LOGO_URL } from "../data/seedData";
import type {
  AdminUserSummary,
  AppNotification,
  ClubEvent,
  Committee,
  ContactMessage,
  Donation,
  Member,
  Notice,
  NotificationType,
  PhotoVisibility,
  SiteSettings,
  RecycleBinItem,
} from "../types";

type AdminTab =
  | "members"
  | "notices"
  | "events"
  | "committees"
  | "donations"
  | "notifications"
  | "messages"
  | "admin"
  | "recycle"
  | "settings";

interface AdminDashboardProps {
  username: string;
  role: "admin" | "moderator";
  committees: Committee[];
  events: ClubEvent[];
  notices: Notice[];
  notifications: AppNotification[];
  settings: SiteSettings;
  onRefreshPublic: () => Promise<void>;
  onLogout: () => void;
}

const TABS: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "members", label: "সদস্য", icon: Users },
  { id: "notices", label: "নোটিশ", icon: FileText },
  { id: "events", label: "ইভেন্ট", icon: CalendarDays },
  { id: "committees", label: "কমিটি", icon: Shield },
  { id: "donations", label: "অনুদান", icon: HeartHandshake },
  { id: "notifications", label: "বার্তা", icon: Bell },
  { id: "messages", label: "ইনবক্স", icon: Mail },
  { id: "admin", label: "অ্যাডমিন", icon: UserCog },
  { id: "recycle", label: "রিসাইকেল বিন", icon: Trash2 },
  { id: "settings", label: "সেটিংস", icon: Settings },
];

export function AdminDashboard({
  username,
  role,
  committees,
  events,
  notices,
  notifications,
  settings,
  onRefreshPublic,
  onLogout,
}: AdminDashboardProps) {
  const { navigate } = useRouter();
  const { showToast } = useToast();
  const [tab, setTab] = useState<AdminTab>("members");

  // Private admin datasets
  const [members, setMembers] = useState<Member[]>([]);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUserSummary[]>([]);
  const [loadingPrivate, setLoadingPrivate] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Members tab state
  const [memberQuery, setMemberQuery] = useState("");
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [showAddMember, setShowAddMember] = useState(false);
  const [mForm, setMForm] = useState({
    name: "",
    age: "22",
    profession: "",
    area: "",
    education: "",
    phone: "",
    email: "",
    hobbies: "",
    about: "",
    photo: "",
    photoVisibility: "show" as PhotoVisibility,
  });

  // Notice form
  const [nTitle, setNTitle] = useState("");
  const [nDate, setNDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [nContent, setNContent] = useState("");

  // Event form
  const [eTitle, setETitle] = useState("");
  const [eDate, setEDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [eTime, setETime] = useState("");
  const [eLocation, setELocation] = useState("");
  const [eDescription, setEDescription] = useState("");

  // Committee forms
  const [cName, setCName] = useState("");
  const [cDesc, setCDesc] = useState("");
  const [activeCommitteeId, setActiveCommitteeId] = useState("");
  const [cmMode, setCmMode] = useState<"existing" | "custom">("existing");
  const [cmMemberId, setCmMemberId] = useState("");
  const [cmCustomName, setCmCustomName] = useState("");
  const [cmPosition, setCmPosition] = useState("");
  const [cmCustomPhoto, setCmCustomPhoto] = useState("");
  const [editingCmId, setEditingCmId] = useState<string | null>(null);
  const [editingCmPos, setEditingCmPos] = useState("");

  // Notification form
  const [ntTitle, setNtTitle] = useState("");
  const [ntMsg, setNtMsg] = useState("");
  const [ntType, setNtType] = useState<NotificationType>("announcement");

  // Admin account forms
  const [curPass, setCurPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [newAdminUser, setNewAdminUser] = useState("");
  const [newAdminPass, setNewAdminPass] = useState("");
  const [newAdminRole, setNewAdminRole] = useState<"admin" | "moderator">("admin");
  const [recycleBin, setRecycleBin] = useState<RecycleBinItem[]>([]);
  const [bulkCommitteeText, setBulkCommitteeText] = useState("");
  const [editCommitteeName, setEditCommitteeName] = useState("");
  const [editCommitteeDescription, setEditCommitteeDescription] = useState("");

  // Settings form
  const [logoUrl, setLogoUrl] = useState(settings.logoUrl);
  const [appDownloadUrl, setAppDownloadUrl] = useState(settings.appDownloadUrl);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLogoUrl(settings.logoUrl);
    setAppDownloadUrl(settings.appDownloadUrl);
  }, [settings]);

  useEffect(() => {
    if (!activeCommitteeId && committees.length > 0) {
      setActiveCommitteeId(committees[0].id);
    }
  }, [committees, activeCommitteeId]);

  const loadPrivateData = useCallback(async () => {
    setLoadingPrivate(true);
    try {
      const [m, d, msg, admins] = await Promise.all([
        adminFetchMembers(),
        adminFetchDonations(),
        adminFetchMessages(),
        fetchAdminUsers(),
      ]);
      setMembers(m);
      setDonations(d);
      setMessages(msg);
      setAdminUsers(admins);
    } catch (err) {
      const m = err instanceof Error ? err.message : "তথ্য লোড করা যায়নি।";
      showToast(m, "error");
    } finally {
      setLoadingPrivate(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadPrivateData();
  }, [loadPrivateData]);

  const handleLogout = async () => {
    await logoutAdmin();
    onLogout();
    showToast("সফলভাবে লগআউট হয়েছে।", "info");
    navigate("/", true);
  };

  const filteredMembers = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.memberNumber.toLowerCase().includes(q) ||
        (m.phone || "").toLowerCase().includes(q) ||
        (m.email || "").toLowerCase().includes(q) ||
        m.area.toLowerCase().includes(q) ||
        m.profession.toLowerCase().includes(q)
    );
  }, [members, memberQuery]);

  const openAddMember = () => {
    setEditingMember(null);
    setMForm({
      name: "",
      age: "22",
      profession: "",
      area: "",
      education: "",
      phone: "",
      email: "",
      hobbies: "",
      about: "",
      photo: "",
      photoVisibility: "show",
    });
    setShowAddMember(true);
  };

  const openEditMember = (m: Member) => {
    setShowAddMember(false);
    setEditingMember(m);
    setMForm({
      name: m.name,
      age: String(m.age),
      profession: m.profession,
      area: m.area,
      education: m.education,
      phone: m.phone || "",
      email: m.email || "",
      hobbies: m.hobbies,
      about: m.about,
      photo: m.photo,
      photoVisibility: m.photoVisibility,
    });
  };

  const handleUploadCompressed = async (
    file: File,
    onDone: (url: string) => void
  ) => {
    setBusy(true);
    try {
      const compressed = await compressImageDataUrl(file, 44_000);
      const url = await uploadImage(compressed);
      onDone(url);
      showToast("ছবি প্রস্তুত হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "ছবি আপলোড ব্যর্থ।", "error");
    } finally {
      setBusy(false);
    }
  };

  const saveMemberForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        name: mForm.name.trim(),
        age: Number(mForm.age),
        profession: mForm.profession.trim(),
        area: mForm.area.trim(),
        education: mForm.education.trim(),
        phone: mForm.phone.trim(),
        email: mForm.email.trim(),
        hobbies: mForm.hobbies.trim(),
        about: mForm.about.trim(),
        photo: mForm.photo,
        photoVisibility: mForm.photoVisibility,
      };
      if (editingMember) {
        const updated = await adminUpdateMember(editingMember.id, payload);
        setMembers((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
        setEditingMember(null);
        showToast("সদস্যের তথ্য হালনাগাদ হয়েছে।", "success");
      } else {
        const created = await submitMember(payload);
        setMembers((prev) => [...prev, created]);
        setShowAddMember(false);
        showToast("নতুন সদস্য যুক্ত হয়েছে।", "success");
      }
      await onRefreshPublic();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "সংরক্ষণ ব্যর্থ হয়েছে।", "error");
    } finally {
      setBusy(false);
    }
  };

  const removeMember = async (id: string) => {
    setBusy(true);
    try {
      await adminDeleteMember(id);
      setMembers((prev) => prev.filter((m) => m.id !== id));
      setConfirmDeleteId(null);
      await onRefreshPublic();
      showToast("সদস্য মুছে ফেলা হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "মুছে ফেলা যায়নি।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleAddNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await adminCreateNotice({
        title: nTitle.trim(),
        date: nDate,
        content: nContent.trim(),
      });
      setNTitle("");
      setNContent("");
      await onRefreshPublic();
      showToast("নোটিশ প্রকাশিত হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "নোটিশ যোগ করা যায়নি।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteNotice = async (id: string) => {
    setBusy(true);
    try {
      await adminDeleteNotice(id);
      setConfirmDeleteId(null);
      await onRefreshPublic();
      showToast("নোটিশ মুছে ফেলা হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "মুছে ফেলা যায়নি।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await adminCreateEvent({
        title: eTitle.trim(),
        date: eDate,
        time: eTime.trim(),
        location: eLocation.trim(),
        description: eDescription.trim(),
      });
      setETitle("");
      setETime("");
      setELocation("");
      setEDescription("");
      await onRefreshPublic();
      showToast("ইভেন্ট যুক্ত হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "ইভেন্ট যোগ করা যায়নি।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteEvent = async (id: string) => {
    setBusy(true);
    try {
      await adminDeleteEvent(id);
      setConfirmDeleteId(null);
      await onRefreshPublic();
      showToast("ইভেন্ট মুছে ফেলা হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "মুছে ফেলা যায়নি।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCommittee = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await adminCreateCommittee(cName.trim(), cDesc.trim());
      setCName("");
      setCDesc("");
      setActiveCommitteeId(created.id);
      await onRefreshPublic();
      showToast("নতুন কমিটি তৈরি হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "কমিটি তৈরি ব্যর্থ।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCommittee = async (id: string) => {
    setBusy(true);
    try {
      await adminDeleteCommittee(id);
      setConfirmDeleteId(null);
      if (activeCommitteeId === id) setActiveCommitteeId("");
      await onRefreshPublic();
      showToast("কমিটি মুছে ফেলা হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "মুছে ফেলা যায়নি।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCommittee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCommittee || !editCommitteeName.trim()) return;
    setBusy(true);
    try {
      await adminUpdateCommittee(selectedCommittee.id, { name: editCommitteeName.trim(), description: editCommitteeDescription.trim() });
      await onRefreshPublic();
      showToast("কমিটির তথ্য আপডেট হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "কমিটি আপডেট হয়নি।", "error");
    } finally { setBusy(false); }
  };

  const handleBulkAddCommitteeMembers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCommittee) return;
    const entries = bulkCommitteeText.split("\n").map((line) => {
      const [name, position] = line.split("|").map((part) => part.trim());
      return { name, position };
    }).filter((entry): entry is { name: string; position: string } => Boolean(entry.name && entry.position));
    if (!entries.length) {
      showToast("প্রতি লাইনে নাম | পদবী লিখুন।", "error");
      return;
    }
    setBusy(true);
    try {
      await adminBulkAddCommitteeMembers(selectedCommittee.id, entries);
      setBulkCommitteeText("");
      await onRefreshPublic();
      showToast(`${entries.length} জন সদস্য কমিটিতে যুক্ত হয়েছে।`, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Bulk Add ব্যর্থ হয়েছে।", "error");
    } finally { setBusy(false); }
  };

  const handleDeleteAdmin = async (id: string) => {
    if (!window.confirm("এই অ্যাকাউন্টটি মুছে ফেলবেন?")) return;
    setBusy(true);
    try {
      await adminDeleteAccount(id);
      setAdminUsers((prev) => prev.filter((user) => user.id !== id));
      showToast("অ্যাকাউন্ট মুছে ফেলা হয়েছে।", "success");
    } catch (err) { showToast(err instanceof Error ? err.message : "অ্যাকাউন্ট মুছতে পারেনি।", "error"); }
    finally { setBusy(false); }
  };

  const handleChangeAdminRole = async (id: string, role: "admin" | "moderator") => {
    setBusy(true);
    try {
      const updated = await updateAdminRole(id, role);
      setAdminUsers((prev) => prev.map((user) => user.id === id ? updated : user));
      showToast("অ্যাকাউন্টের Role পরিবর্তন হয়েছে।", "success");
    } catch (err) { showToast(err instanceof Error ? err.message : "Role পরিবর্তন হয়নি।", "error"); }
    finally { setBusy(false); }
  };

  const handleRestoreItem = async (id: string) => {
    setBusy(true);
    try {
      await restoreRecycleBinItem(id);
      setRecycleBin((prev) => prev.filter((item) => item.id !== id));
      await onRefreshPublic();
      showToast("তথ্য Restore হয়েছে।", "success");
    } catch (err) { showToast(err instanceof Error ? err.message : "Restore করা যায়নি।", "error"); }
    finally { setBusy(false); }
  };

  const handlePermanentDelete = async (id: string) => {
    if (!window.confirm("এই তথ্য স্থায়ীভাবে মুছে ফেলবেন? এটি আর ফেরত আনা যাবে না।")) return;
    setBusy(true);
    try {
      await permanentlyDeleteRecycleBinItem(id);
      setRecycleBin((prev) => prev.filter((item) => item.id !== id));
      showToast("তথ্য স্থায়ীভাবে মুছে ফেলা হয়েছে।", "success");
    } catch (err) { showToast(err instanceof Error ? err.message : "মুছে ফেলা যায়নি।", "error"); }
    finally { setBusy(false); }
  };

  const handleAddCommitteeMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCommitteeId) return;
    setBusy(true);
    try {
      if (cmMode === "existing") {
        if (!cmMemberId) {
          showToast("একজন সদস্য নির্বাচন করুন।", "error");
          setBusy(false);
          return;
        }
        await adminAddCommitteeMember(activeCommitteeId, {
          memberId: cmMemberId,
          position: cmPosition.trim(),
        });
      } else {
        await adminAddCommitteeMember(activeCommitteeId, {
          name: cmCustomName.trim(),
          position: cmPosition.trim(),
          photo: cmCustomPhoto,
        });
      }
      setCmMemberId("");
      setCmCustomName("");
      setCmPosition("");
      setCmCustomPhoto("");
      await onRefreshPublic();
      showToast("কমিটিতে সদস্য যুক্ত হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "যুক্ত করা যায়নি।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCmPosition = async (id: string) => {
    if (!editingCmPos.trim()) return;
    setBusy(true);
    try {
      await adminUpdateCommitteeMember(id, { position: editingCmPos.trim() });
      setEditingCmId(null);
      setEditingCmPos("");
      await onRefreshPublic();
      showToast("পদবী হালনাগাদ হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "আপডেট ব্যর্থ।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveCm = async (id: string) => {
    setBusy(true);
    try {
      await adminDeleteCommitteeMember(id);
      setConfirmDeleteId(null);
      await onRefreshPublic();
      showToast("কমিটি থেকে সরানো হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "সরানো যায়নি।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyDonation = async (id: string) => {
    setBusy(true);
    try {
      const updated = await adminVerifyDonation(id);
      setDonations((prev) => prev.map((d) => (d.id === id ? updated : d)));
      showToast("অনুদান যাচাইকৃত হিসেবে চিহ্নিত হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "যাচাই করা যায়নি।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDonation = async (id: string) => {
    setBusy(true);
    try {
      await adminDeleteDonation(id);
      setDonations((prev) => prev.filter((d) => d.id !== id));
      setConfirmDeleteId(null);
      showToast("অনুদানের রেকর্ড মুছে ফেলা হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "মুছে ফেলা যায়নি।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await adminCreateNotification({
        title: ntTitle.trim(),
        message: ntMsg.trim(),
        type: ntType,
      });
      setNtTitle("");
      setNtMsg("");
      await onRefreshPublic();
      showToast("নোটিফিকেশন পাঠানো হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "পাঠানো যায়নি।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteNotification = async (id: string) => {
    setBusy(true);
    try {
      await adminDeleteNotification(id);
      setConfirmDeleteId(null);
      await onRefreshPublic();
      showToast("নোটিফিকেশন মুছে ফেলা হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "মুছে ফেলা যায়নি।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteMessage = async (id: string) => {
    setBusy(true);
    try {
      await adminDeleteMessage(id);
      setMessages((prev) => prev.filter((m) => m.id !== id));
      setConfirmDeleteId(null);
      showToast("বার্তা মুছে ফেলা হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "মুছে ফেলা যায়নি।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPass.length < 6) {
      showToast("নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।", "error");
      return;
    }
    setBusy(true);
    try {
      await changeAdminPassword(curPass, newPass);
      setCurPass("");
      setNewPass("");
      showToast("পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "পরিবর্তন ব্যর্থ।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await createAdminAccount(newAdminUser.trim(), newAdminPass, newAdminRole);
      setAdminUsers((prev) => [...prev, created]);
      setNewAdminUser("");
      setNewAdminPass("");
      setNewAdminRole("admin");
      showToast("নতুন অ্যাকাউন্ট তৈরি হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "তৈরি করা যায়নি।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedLink = appDownloadUrl.trim();
    if (trimmedLink && !isSafeHttpUrl(trimmedLink)) {
      showToast("অ্যাপ লিংক অবশ্যই http:// বা https:// দিয়ে শুরু হতে হবে।", "error");
      return;
    }
    setBusy(true);
    try {
      await adminUpdateSettings({
        logoUrl: logoUrl || DEFAULT_LOGO_URL,
        appDownloadUrl: trimmedLink,
      });
      await onRefreshPublic();
      showToast("সেটিংস সংরক্ষিত হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "সেটিংস সংরক্ষণ ব্যর্থ।", "error");
    } finally {
      setBusy(false);
    }
  };

  const selectedCommittee = committees.find((c) => c.id === activeCommitteeId);

  useEffect(() => {
    if (tab !== "recycle") return;
    fetchRecycleBin().then(setRecycleBin).catch((err) =>
      showToast(err instanceof Error ? err.message : "রিসাইকেল বিন লোড হয়নি।", "error")
    );
  }, [tab, showToast]);

  useEffect(() => {
    if (selectedCommittee) {
      setEditCommitteeName(selectedCommittee.name);
      setEditCommitteeDescription(selectedCommittee.description);
    }
  }, [selectedCommittee?.id, selectedCommittee?.name, selectedCommittee?.description]);

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="bg-white border border-stone-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs tracking-[0.14em] uppercase text-[#8A6D2F] font-medium">
            পরিচালনা প্যানেল
          </p>
          <h2 className="text-2xl font-bold text-stone-900">অ্যাডমিন ড্যাশবোর্ড</h2>
          <p className="text-xs text-stone-500 mt-0.5">
            লগইন করা অ্যাকাউন্ট: <span className="font-semibold text-stone-800">{username}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-1.5 px-4 py-2 border border-stone-300 text-sm font-medium text-stone-800 hover:border-red-700 hover:text-red-700 transition-colors self-start sm:self-auto cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>লগআউট</span>
        </button>
      </div>

      {/* Admin dashboard navigation */}
      <div className="bg-white border border-stone-200 px-3 overflow-x-auto scrollbar-hide">
        <div className="flex items-center gap-1 -mb-px">
          {TABS.filter(({ id }) => role === "admin" || !["admin", "recycle", "settings"].includes(id)).map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            const count =
              id === "members"
                ? members.length
                : id === "donations"
                ? donations.length
                : id === "messages"
                ? messages.length
                : null;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  setConfirmDeleteId(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                  active
                    ? "border-[#0B5335] text-[#0B5335]"
                    : "border-transparent text-stone-600 hover:text-stone-900"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
                {count !== null && (
                  <span className="text-xs text-stone-400 tabular-nums">
                    ({toBnNumber(count)})
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: MEMBERS */}
      {tab === "members" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={memberQuery}
                onChange={(e) => setMemberQuery(e.target.value)}
                placeholder="নাম, নম্বর, ফোন, ইমেইল বা এলাকা খুঁজুন..."
                className="w-full pl-9 pr-3 py-2 bg-white border border-stone-300 text-sm focus:outline-none focus:border-[#0B5335]"
              />
            </div>
            <button
              type="button"
              onClick={openAddMember}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#0B5335] text-white text-sm font-medium hover:bg-[#083F28] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>নতুন সদস্য</span>
            </button>
          </div>

          {(showAddMember || editingMember) && (
            <form
              onSubmit={saveMemberForm}
              className="bg-white border border-[#0B5335]/40 p-5 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                <h3 className="text-base font-bold text-stone-900">
                  {editingMember
                    ? `সদস্য সম্পাদনা (#${toBnNumber(editingMember.memberNumber)})`
                    : "নতুন সদস্য যোগ করুন"}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddMember(false);
                    setEditingMember(null);
                  }}
                  className="text-stone-400 hover:text-stone-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  placeholder="পূর্ণ নাম *"
                  value={mForm.name}
                  onChange={(e) => setMForm({ ...mForm, name: e.target.value })}
                  className="px-3 py-2 border border-stone-300 text-sm"
                />
                <input
                  type="number"
                  required
                  min={14}
                  max={100}
                  placeholder="বয়স *"
                  value={mForm.age}
                  onChange={(e) => setMForm({ ...mForm, age: e.target.value })}
                  className="px-3 py-2 border border-stone-300 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="পেশা *"
                  value={mForm.profession}
                  onChange={(e) => setMForm({ ...mForm, profession: e.target.value })}
                  className="px-3 py-2 border border-stone-300 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="এলাকা *"
                  value={mForm.area}
                  onChange={(e) => setMForm({ ...mForm, area: e.target.value })}
                  className="px-3 py-2 border border-stone-300 text-sm"
                />
                <input
                  type="text"
                  placeholder="শিক্ষাগত যোগ্যতা"
                  value={mForm.education}
                  onChange={(e) => setMForm({ ...mForm, education: e.target.value })}
                  className="px-3 py-2 border border-stone-300 text-sm"
                />
                <input
                  type="tel"
                  placeholder="মোবাইল নম্বর"
                  value={mForm.phone}
                  onChange={(e) => setMForm({ ...mForm, phone: e.target.value })}
                  className="px-3 py-2 border border-stone-300 text-sm"
                />
                <input
                  type="email"
                  placeholder="ইমেইল"
                  value={mForm.email}
                  onChange={(e) => setMForm({ ...mForm, email: e.target.value })}
                  className="px-3 py-2 border border-stone-300 text-sm"
                />
                <input
                  type="text"
                  placeholder="শখ"
                  value={mForm.hobbies}
                  onChange={(e) => setMForm({ ...mForm, hobbies: e.target.value })}
                  className="px-3 py-2 border border-stone-300 text-sm"
                />
                <select
                  value={mForm.photoVisibility}
                  onChange={(e) =>
                    setMForm({
                      ...mForm,
                      photoVisibility: e.target.value === "hide" ? "hide" : "show",
                    })
                  }
                  className="px-3 py-2 border border-stone-300 text-sm bg-white"
                >
                  <option value="show">ছবি: দেখান</option>
                  <option value="hide">ছবি: গোপন</option>
                </select>
              </div>
              <textarea
                rows={2}
                placeholder="নিজের সম্পর্কে"
                value={mForm.about}
                onChange={(e) => setMForm({ ...mForm, about: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 text-sm"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 px-3 py-1.5 border border-stone-300 text-xs font-medium cursor-pointer hover:border-[#0B5335]">
                  <Upload className="w-3.5 h-3.5" />
                  <span>ছবি পরিবর্তন / আপলোড</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadCompressed(f, (url) => setMForm((p) => ({ ...p, photo: url })));
                      e.target.value = "";
                    }}
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 bg-[#0B5335] text-white text-sm font-medium hover:bg-[#083F28] disabled:opacity-60 cursor-pointer"
                >
                  {busy ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-stone-200 overflow-x-auto">
            {loadingPrivate && members.length === 0 ? (
              <p className="p-6 text-sm text-stone-500">সদস্য তালিকা লোড হচ্ছে...</p>
            ) : (
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 bg-[#FBF9F5] text-xs text-stone-600 uppercase">
                    <th className="py-3 px-4">নং</th>
                    <th className="py-3 px-4">সদস্য</th>
                    <th className="py-3 px-4">পেশা ও এলাকা</th>
                    <th className="py-3 px-4">ব্যক্তিগত যোগাযোগ</th>
                    <th className="py-3 px-4 text-right">কার্যক্রম</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {filteredMembers.map((m) => (
                    <tr key={m.id} className="hover:bg-stone-50">
                      <td className="py-3 px-4 tabular-nums text-stone-600 whitespace-nowrap">
                        #{toBnNumber(m.memberNumber)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-[180px]">
                          <MemberAvatar
                            name={m.name}
                            photo={m.photo}
                            photoVisibility={m.photoVisibility}
                            forceShow
                            size="sm"
                          />
                          <div>
                            <p className="font-semibold text-stone-900">{m.name}</p>
                            <p className="text-xs text-stone-500">
                              বয়স {toBnNumber(m.age)} ·{" "}
                              {m.photoVisibility === "hide" ? "ছবি গোপন" : "ছবি দৃশ্যমান"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 min-w-[160px]">
                        <p className="text-stone-800">{m.profession}</p>
                        <p className="text-xs text-stone-500">{m.area}</p>
                      </td>
                      <td className="py-3 px-4 min-w-[180px] text-xs text-stone-700">
                        <p>{m.phone || "—"}</p>
                        <p className="text-stone-500 break-all">{m.email || "—"}</p>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditMember(m)}
                            className="p-1.5 border border-stone-300 text-stone-700 hover:border-[#0B5335] hover:text-[#0B5335] cursor-pointer"
                            title="সম্পাদনা"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {confirmDeleteId === m.id ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => removeMember(m.id)}
                              className="px-2 py-1 text-xs bg-red-700 text-white cursor-pointer"
                            >
                              নিশ্চিত?
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(m.id)}
                              className="p-1.5 border border-stone-300 text-stone-700 hover:border-red-700 hover:text-red-700 cursor-pointer"
                              title="মুছে ফেলুন"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: NOTICES */}
      {tab === "notices" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddNotice}
            className="lg:col-span-5 bg-white border border-stone-200 p-5 space-y-4 self-start"
          >
            <h3 className="text-base font-bold text-stone-900">নতুন নোটিশ প্রকাশ</h3>
            <input
              type="text"
              required
              placeholder="নোটিশের শিরোনাম"
              value={nTitle}
              onChange={(e) => setNTitle(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 text-sm"
            />
            <input
              type="date"
              required
              value={nDate}
              onChange={(e) => setNDate(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 text-sm"
            />
            <textarea
              rows={5}
              required
              placeholder="নোটিশের বিস্তারিত বিবরণ"
              value={nContent}
              onChange={(e) => setNContent(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 bg-[#0B5335] text-white text-sm font-medium hover:bg-[#083F28] cursor-pointer"
            >
              প্রকাশ করুন
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-stone-200 divide-y divide-stone-200">
            {notices.length === 0 ? (
              <p className="p-6 text-sm text-stone-500">কোনো নোটিশ নেই।</p>
            ) : (
              notices.map((n) => (
                <div key={n.id} className="p-4 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs text-stone-500">{formatBnDate(n.date)}</p>
                    <h4 className="font-semibold text-stone-900">{n.title}</h4>
                    <p className="text-sm text-stone-600 whitespace-pre-line">{n.content}</p>
                  </div>
                  {confirmDeleteId === n.id ? (
                    <button
                      type="button"
                      onClick={() => handleDeleteNotice(n.id)}
                      className="px-2.5 py-1 text-xs bg-red-700 text-white shrink-0 cursor-pointer"
                    >
                      নিশ্চিত?
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(n.id)}
                      className="p-1.5 border border-stone-300 text-stone-600 hover:text-red-700 hover:border-red-700 shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: EVENTS */}
      {tab === "events" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddEvent}
            className="lg:col-span-5 bg-white border border-stone-200 p-5 space-y-3.5 self-start"
          >
            <h3 className="text-base font-bold text-stone-900">নতুন ইভেন্ট যোগ করুন</h3>
            <input
              type="text"
              required
              placeholder="ইভেন্টের শিরোনাম"
              value={eTitle}
              onChange={(e) => setETitle(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                required
                value={eDate}
                onChange={(e) => setEDate(e.target.value)}
                className="px-3 py-2 border border-stone-300 text-sm"
              />
              <input
                type="text"
                placeholder="সময় (যেমন: বিকাল ৪টা)"
                value={eTime}
                onChange={(e) => setETime(e.target.value)}
                className="px-3 py-2 border border-stone-300 text-sm"
              />
            </div>
            <input
              type="text"
              placeholder="স্থান"
              value={eLocation}
              onChange={(e) => setELocation(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 text-sm"
            />
            <textarea
              rows={4}
              placeholder="বিবরণ"
              value={eDescription}
              onChange={(e) => setEDescription(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 bg-[#0B5335] text-white text-sm font-medium hover:bg-[#083F28] cursor-pointer"
            >
              ইভেন্ট যুক্ত করুন
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-stone-200 divide-y divide-stone-200">
            {events.length === 0 ? (
              <p className="p-6 text-sm text-stone-500">কোনো ইভেন্ট নেই।</p>
            ) : (
              events.map((ev) => (
                <div key={ev.id} className="p-4 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs text-[#0B5335] font-medium">
                      {formatBnDate(ev.date)} {ev.time ? `· ${ev.time}` : ""}
                    </p>
                    <h4 className="font-semibold text-stone-900">{ev.title}</h4>
                    {ev.location && <p className="text-xs text-stone-500">{ev.location}</p>}
                    <p className="text-sm text-stone-600">{ev.description}</p>
                  </div>
                  {confirmDeleteId === ev.id ? (
                    <button
                      type="button"
                      onClick={() => handleDeleteEvent(ev.id)}
                      className="px-2.5 py-1 text-xs bg-red-700 text-white shrink-0 cursor-pointer"
                    >
                      নিশ্চিত?
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(ev.id)}
                      className="p-1.5 border border-stone-300 text-stone-600 hover:text-red-700 hover:border-red-700 shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: COMMITTEES */}
      {tab === "committees" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-4">
            <form
              onSubmit={handleCreateCommittee}
              className="bg-white border border-stone-200 p-4 space-y-3"
            >
              <h3 className="text-sm font-bold text-stone-900">নতুন কমিটি তৈরি</h3>
              <input
                type="text"
                required
                placeholder="কমিটির নাম"
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                className="w-full px-3 py-2 border border-stone-300 text-sm"
              />
              <textarea
                rows={2}
                placeholder="সংক্ষিপ্ত বিবরণ"
                value={cDesc}
                onChange={(e) => setCDesc(e.target.value)}
                className="w-full px-3 py-2 border border-stone-300 text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2 bg-[#0B5335] text-white text-sm font-medium hover:bg-[#083F28] cursor-pointer"
              >
                তৈরি করুন
              </button>
            </form>

            <div className="bg-white border border-stone-200 divide-y divide-stone-200">
              {committees.map((c) => (
                <div
                  key={c.id}
                  className={`p-3.5 flex items-center justify-between gap-2 ${
                    activeCommitteeId === c.id ? "bg-[#F5FAF7]" : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveCommitteeId(c.id)}
                    className="text-left flex-1 min-w-0 cursor-pointer"
                  >
                    <p className="text-sm font-semibold text-stone-900 truncate">{c.name}</p>
                    <p className="text-xs text-stone-500 tabular-nums">
                      {toBnNumber(c.members.length)} জন সদস্য
                    </p>
                  </button>
                  {confirmDeleteId === c.id ? (
                    <button
                      type="button"
                      onClick={() => handleDeleteCommittee(c.id)}
                      className="px-2 py-1 text-xs bg-red-700 text-white cursor-pointer"
                    >
                      মুছুন?
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(c.id)}
                      className="p-1 text-stone-400 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-8 space-y-4">
            {selectedCommittee ? (
              <>
                <form onSubmit={handleSaveCommittee} className="bg-white border border-stone-200 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <h3 className="sm:col-span-2 text-sm font-bold text-stone-900">কমিটির তথ্য সম্পাদনা</h3>
                  <input value={editCommitteeName} onChange={(e) => setEditCommitteeName(e.target.value)} required className="px-3 py-2 border border-stone-300 text-sm" placeholder="কমিটির নাম" />
                  <input value={editCommitteeDescription} onChange={(e) => setEditCommitteeDescription(e.target.value)} className="px-3 py-2 border border-stone-300 text-sm" placeholder="বিবরণ" />
                  <button disabled={busy} className="sm:col-span-2 justify-self-start px-4 py-2 bg-stone-800 text-white text-sm">কমিটি আপডেট করুন</button>
                </form>
                <form onSubmit={handleBulkAddCommitteeMembers} className="bg-white border border-stone-200 p-4 space-y-2">
                  <h3 className="text-sm font-bold text-stone-900">একসাথে অনেক সদস্য যুক্ত করুন</h3>
                  <p className="text-xs text-stone-500">প্রতি লাইনে একজন: নাম | পদবী</p>
                  <textarea value={bulkCommitteeText} onChange={(e) => setBulkCommitteeText(e.target.value)} rows={4} placeholder={"রহিম | সভাপতি\nকরিম | সাধারণ সম্পাদক"} className="w-full px-3 py-2 border border-stone-300 text-sm" />
                  <button disabled={busy} className="px-4 py-2 bg-[#0B5335] text-white text-sm">Bulk Add করুন</button>
                </form>
                <form
                  onSubmit={handleAddCommitteeMember}
                  className="bg-white border border-stone-200 p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-stone-900">
                      {selectedCommittee.name} — সদস্য যুক্ত করুন
                    </h3>
                    <div className="flex border border-stone-300 text-xs">
                      <button
                        type="button"
                        onClick={() => setCmMode("existing")}
                        className={`px-3 py-1 cursor-pointer ${
                          cmMode === "existing"
                            ? "bg-[#0B5335] text-white"
                            : "bg-white text-stone-700"
                        }`}
                      >
                        বিদ্যমান সদস্য
                      </button>
                      <button
                        type="button"
                        onClick={() => setCmMode("custom")}
                        className={`px-3 py-1 cursor-pointer ${
                          cmMode === "custom"
                            ? "bg-[#0B5335] text-white"
                            : "bg-white text-stone-700"
                        }`}
                      >
                        কাস্টম নাম
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {cmMode === "existing" ? (
                      <select
                        required
                        value={cmMemberId}
                        onChange={(e) => setCmMemberId(e.target.value)}
                        className="px-3 py-2 border border-stone-300 text-sm bg-white"
                      >
                        <option value="">সদস্য নির্বাচন করুন...</option>
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>
                            #{toBnNumber(m.memberNumber)} — {m.name} ({m.area})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        required
                        placeholder="নাম লিখুন"
                        value={cmCustomName}
                        onChange={(e) => setCmCustomName(e.target.value)}
                        className="px-3 py-2 border border-stone-300 text-sm"
                      />
                    )}
                    <input
                      type="text"
                      required
                      placeholder="পদবী (যেমন: সভাপতি)"
                      value={cmPosition}
                      onChange={(e) => setCmPosition(e.target.value)}
                      className="px-3 py-2 border border-stone-300 text-sm"
                    />
                  </div>

                  {cmMode === "custom" && (
                    <label className="inline-flex items-center gap-2 px-3 py-1.5 border border-stone-300 text-xs cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{cmCustomPhoto ? "ছবি যুক্ত হয়েছে" : "ছবি আপলোড (ঐচ্ছিক)"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadCompressed(f, setCmCustomPhoto);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  )}

                  <div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-2 bg-[#0B5335] text-white text-sm font-medium hover:bg-[#083F28] cursor-pointer"
                    >
                      যুক্ত করুন
                    </button>
                  </div>
                </form>

                <div className="bg-white border border-stone-200 divide-y divide-stone-200">
                  {selectedCommittee.members.length === 0 ? (
                    <p className="p-6 text-sm text-stone-500">কোনো সদস্য নেই।</p>
                  ) : (
                    selectedCommittee.members.map((cm) => (
                      <div
                        key={cm.id}
                        className="p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <MemberAvatar
                            name={cm.name}
                            photo={cm.photo}
                            photoVisibility={cm.photoVisibility}
                            forceShow
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-stone-900 truncate">
                              {cm.name}
                            </p>
                            {editingCmId === cm.id ? (
                              <div className="flex items-center gap-2 mt-1">
                                <input
                                  type="text"
                                  value={editingCmPos}
                                  onChange={(e) => setEditingCmPos(e.target.value)}
                                  className="px-2 py-1 border border-stone-300 text-xs flex-1 max-w-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveCmPosition(cm.id)}
                                  className="px-2.5 py-1 bg-[#0B5335] text-white text-xs cursor-pointer"
                                >
                                  সেভ
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingCmId(null)}
                                  className="text-xs text-stone-500 cursor-pointer"
                                >
                                  বাতিল
                                </button>
                              </div>
                            ) : (
                              <p className="text-xs text-stone-600">{cm.position}</p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCmId(cm.id);
                              setEditingCmPos(cm.position);
                            }}
                            className="p-1.5 border border-stone-300 text-stone-600 hover:text-[#0B5335] hover:border-[#0B5335] cursor-pointer"
                            title="পদবী সম্পাদনা"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {confirmDeleteId === cm.id ? (
                            <button
                              type="button"
                              onClick={() => handleRemoveCm(cm.id)}
                              className="px-2 py-1 text-xs bg-red-700 text-white cursor-pointer"
                            >
                              নিশ্চিত?
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(cm.id)}
                              className="p-1.5 border border-stone-300 text-stone-600 hover:text-red-700 hover:border-red-700 cursor-pointer"
                              title="সরান"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              <div className="bg-white border border-stone-200 p-8 text-center text-sm text-stone-500">
                বাম পাশ থেকে একটি কমিটি নির্বাচন করুন বা নতুন তৈরি করুন।
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: DONATIONS */}
      {tab === "donations" && (
        <div className="bg-white border border-stone-200 overflow-x-auto">
          {donations.length === 0 ? (
            <p className="p-6 text-sm text-stone-500">এখনো কোনো অনুদান জমা হয়নি।</p>
          ) : (
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 bg-[#FBF9F5] text-xs text-stone-600 uppercase">
                  <th className="py-3 px-4">দাতা</th>
                  <th className="py-3 px-4">মাধ্যম ও পরিমাণ</th>
                  <th className="py-3 px-4">TrxID</th>
                  <th className="py-3 px-4">অবস্থা</th>
                  <th className="py-3 px-4 text-right">কার্যক্রম</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {donations.map((d) => (
                  <tr key={d.id}>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-stone-900">{d.donorName}</p>
                      <p className="text-xs text-stone-500">{d.phone}</p>
                      {d.note && <p className="text-xs text-stone-600 mt-0.5">{d.note}</p>}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-semibold text-stone-900 tabular-nums">
                        ৳ {toBnNumber(d.amount)}
                      </p>
                      <p className="text-xs text-stone-500">{d.method}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-stone-800">
                      {d.transactionId}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium">
                      {d.status === "verified" ? (
                        <span className="text-[#0B5335]">যাচাইকৃত</span>
                      ) : (
                        <span className="text-amber-700">অপেক্ষমাণ</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      {d.status !== "verified" && (
                        <button
                          type="button"
                          onClick={() => handleVerifyDonation(d.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0B5335] text-white text-xs cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>যাচাই</span>
                        </button>
                      )}
                      {confirmDeleteId === d.id ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteDonation(d.id)}
                          className="px-2 py-1 text-xs bg-red-700 text-white cursor-pointer"
                        >
                          নিশ্চিত?
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(d.id)}
                          className="p-1.5 border border-stone-300 text-stone-600 hover:text-red-700 cursor-pointer align-middle"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* TAB 6: NOTIFICATIONS */}
      {tab === "notifications" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSendNotification}
            className="lg:col-span-5 bg-white border border-stone-200 p-5 space-y-3.5 self-start"
          >
            <h3 className="text-base font-bold text-stone-900">নতুন নোটিফিকেশন পাঠান</h3>
            <input
              type="text"
              required
              placeholder="শিরোনাম"
              value={ntTitle}
              onChange={(e) => setNtTitle(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 text-sm"
            />
            <select
              value={ntType}
              onChange={(e) => setNtType(e.target.value as NotificationType)}
              className="w-full px-3 py-2 border border-stone-300 text-sm bg-white"
            >
              <option value="announcement">ঘোষণা</option>
              <option value="info">সাধারণ তথ্য</option>
              <option value="alert">জরুরি সতর্কতা</option>
            </select>
            <textarea
              rows={4}
              required
              placeholder="বার্তা লিখুন..."
              value={ntMsg}
              onChange={(e) => setNtMsg(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 bg-[#0B5335] text-white text-sm font-medium hover:bg-[#083F28] cursor-pointer"
            >
              পাঠান
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-stone-200 divide-y divide-stone-200">
            {notifications.length === 0 ? (
              <p className="p-6 text-sm text-stone-500">কোনো নোটিফিকেশন নেই।</p>
            ) : (
              notifications.map((nt) => (
                <div key={nt.id} className="p-4 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs text-stone-500">
                      {formatBnDate(nt.createdAt)} · {nt.type}
                    </p>
                    <h4 className="font-semibold text-stone-900">{nt.title}</h4>
                    <p className="text-sm text-stone-600">{nt.message}</p>
                  </div>
                  {confirmDeleteId === nt.id ? (
                    <button
                      type="button"
                      onClick={() => handleDeleteNotification(nt.id)}
                      className="px-2.5 py-1 text-xs bg-red-700 text-white shrink-0 cursor-pointer"
                    >
                      নিশ্চিত?
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(nt.id)}
                      className="p-1.5 border border-stone-300 text-stone-600 hover:text-red-700 shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 7: CONTACT MESSAGES */}
      {tab === "messages" && (
        <div className="bg-white border border-stone-200 divide-y divide-stone-200">
          {messages.length === 0 ? (
            <p className="p-6 text-sm text-stone-500">কোনো যোগাযোগ বার্তা নেই।</p>
          ) : (
            messages.map((msg) => (
              <div key={msg.id} className="p-5 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                    <span className="font-semibold text-stone-900 text-sm">{msg.name}</span>
                    {msg.email && <span>({msg.email})</span>}
                    <span>· {formatBnDate(msg.createdAt)}</span>
                  </div>
                  <p className="text-sm text-stone-700 whitespace-pre-line">{msg.message}</p>
                </div>
                {confirmDeleteId === msg.id ? (
                  <button
                    type="button"
                    onClick={() => handleDeleteMessage(msg.id)}
                    className="px-2.5 py-1 text-xs bg-red-700 text-white shrink-0 cursor-pointer"
                  >
                    নিশ্চিত?
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(msg.id)}
                    className="p-1.5 border border-stone-300 text-stone-600 hover:text-red-700 shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 8: ADMIN ACCOUNTS */}
      {tab === "admin" && role === "admin" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleChangePassword}
            className="bg-white border border-stone-200 p-5 space-y-3.5"
          >
            <h3 className="text-base font-bold text-stone-900">পাসওয়ার্ড পরিবর্তন</h3>
            <input
              type="password"
              required
              placeholder="বর্তমান পাসওয়ার্ড"
              value={curPass}
              onChange={(e) => setCurPass(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 text-sm"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)"
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 bg-[#0B5335] text-white text-sm font-medium hover:bg-[#083F28] cursor-pointer"
            >
              পাসওয়ার্ড আপডেট করুন
            </button>
          </form>

          <form
            onSubmit={handleCreateAdmin}
            className="bg-white border border-stone-200 p-5 space-y-3.5"
          >
            <h3 className="text-base font-bold text-stone-900">নতুন Admin / Moderator তৈরি</h3>
            <input
              type="text"
              required
              minLength={3}
              placeholder="ইউজারনেম (ইংরেজি অক্ষর/সংখ্যা)"
              value={newAdminUser}
              onChange={(e) => setNewAdminUser(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 text-sm"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)"
              value={newAdminPass}
              onChange={(e) => setNewAdminPass(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 text-sm"
            />
            <select value={newAdminRole} onChange={(e) => setNewAdminRole(e.target.value as "admin" | "moderator")} className="w-full px-3 py-2 border border-stone-300 text-sm bg-white">
              <option value="admin">Admin</option>
              <option value="moderator">Moderator</option>
            </select>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 bg-[#0B5335] text-white text-sm font-medium hover:bg-[#083F28] cursor-pointer"
            >
              অ্যাকাউন্ট তৈরি করুন
            </button>
          </form>

          <div className="lg:col-span-2 bg-white border border-stone-200 p-5 space-y-3">
            <h3 className="text-base font-bold text-stone-900">সক্রিয় অ্যাডমিন তালিকা</h3>
            <div className="divide-y divide-stone-200">
              {adminUsers.map((u) => (
                <div key={u.id} className="py-2.5 flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-stone-900">{u.username}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-stone-100 text-stone-600">{u.role === "moderator" ? "Moderator" : "Admin"}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-stone-500">তৈরি: {formatBnDate(u.createdAt)}</span>
                    {u.username !== username && (
                      <>
                        <button type="button" disabled={busy} onClick={() => handleChangeAdminRole(u.id, u.role === "moderator" ? "admin" : "moderator")} className="text-xs px-2 py-1 border border-stone-300 hover:border-[#0B5335]">{u.role === "moderator" ? "Admin করুন" : "Moderator করুন"}</button>
                        <button type="button" disabled={busy} onClick={() => handleDeleteAdmin(u.id)} className="text-xs px-2 py-1 border border-red-200 text-red-700">মুছুন</button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "recycle" && role === "admin" && (
        <div className="bg-white border border-stone-200 divide-y divide-stone-200">
          <div className="p-4">
            <h3 className="font-bold text-stone-900">রিসাইকেল বিন</h3>
            <p className="text-xs text-stone-500">মুছে ফেলা তথ্য এখান থেকে Restore অথবা স্থায়ীভাবে Delete করতে পারবেন।</p>
          </div>
          {recycleBin.length === 0 ? <p className="p-6 text-sm text-stone-500">রিসাইকেল বিন খালি।</p> : recycleBin.map((item) => (
            <div key={item.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-stone-900">{item.label}</p>
                <p className="text-xs text-stone-500">{item.tableName} · {formatBnDate(item.deletedAt)} · {item.deletedBy}</p>
              </div>
              <div className="flex gap-2">
                <button type="button" disabled={busy} onClick={() => handleRestoreItem(item.id)} className="px-3 py-1.5 bg-[#0B5335] text-white text-xs">Restore</button>
                <button type="button" disabled={busy} onClick={() => handlePermanentDelete(item.id)} className="px-3 py-1.5 border border-red-300 text-red-700 text-xs">স্থায়ীভাবে মুছুন</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 9: SETTINGS */}
      {tab === "settings" && role === "admin" && (
        <form
          onSubmit={handleSaveSettings}
          className="max-w-2xl bg-white border border-stone-200 p-6 space-y-6"
        >
          <h3 className="text-lg font-bold text-stone-900 border-b border-stone-200 pb-3">
            সাইট সেটিংস
          </h3>

          <div className="flex items-center gap-5">
            <div className="w-20 h-20 bg-[#FBF9F5] border border-stone-200 overflow-hidden shrink-0">
              <img
                src={logoUrl || DEFAULT_LOGO_URL}
                alt="লোগো প্রিভিউ"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-2">
              <label className="inline-flex items-center gap-2 px-4 py-2 border border-stone-300 text-sm font-medium cursor-pointer hover:border-[#0B5335]">
                <Upload className="w-4 h-4" />
                <span>নতুন লোগো আপলোড করুন</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadCompressed(f, setLogoUrl);
                    e.target.value = "";
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => setLogoUrl(DEFAULT_LOGO_URL)}
                className="block text-xs text-stone-500 hover:underline cursor-pointer"
              >
                ডিফল্ট প্রতীক ফিরিয়ে আনুন
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-800 mb-1">
              অ্যান্ড্রয়েড অ্যাপ ডাউনলোড লিংক (ঐচ্ছিক)
            </label>
            <input
              type="url"
              value={appDownloadUrl}
              onChange={(e) => setAppDownloadUrl(e.target.value)}
              placeholder="https://example.com/chirakumar-app.apk"
              className="w-full px-3 py-2.5 border border-stone-300 text-sm focus:outline-none focus:border-[#0B5335]"
            />
            <p className="text-xs text-stone-500 mt-1">
              শুধুমাত্র http:// বা https:// লিংক অনুমোদিত। লিংক দিলে হেডারে ডাউনলোড বাটন দেখাবে।
            </p>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="px-6 py-2.5 bg-[#0B5335] text-white text-sm font-medium hover:bg-[#083F28] cursor-pointer"
          >
            {busy ? "সংরক্ষণ হচ্ছে..." : "সেটিংস সংরক্ষণ করুন"}
          </button>
        </form>
      )}
    </div>
  );
}
