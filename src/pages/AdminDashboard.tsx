import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArchiveRestore,
  Ban,
  Bell,
  CalendarDays,
  CheckCircle2,
  Edit3,
  FileText,
  HeartHandshake,
  LogOut,
  Mail,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Shield,
  Trash2,
  Upload,
  UserCheck,
  UserCog,
  Users,
  X,
} from "lucide-react";
import {
  adminAddCommitteeMember,
  adminBulkAddCommitteeMembers,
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
  adminEmptyRecycleBin,
  adminFetchDonations,
  adminFetchMembers,
  adminFetchMessages,
  adminFetchRecycleBin,
  adminPermanentDeleteRecycleBinItem,
  adminRestoreRecycleBinItem,
  adminUpdateCommittee,
  adminUpdateCommitteeMember,
  adminUpdateMember,
  adminUpdateSettings,
  adminVerifyDonation,
  changeAdminPassword,
  compressImageDataUrl,
  createAdminAccount,
  deleteAdminAccount,
  fetchAdminUsers,
  formatBnDate,
  isSafeHttpUrl,
  logoutAdmin,
  submitMember,
  toBnNumber,
  updateAdminAccount,
  uploadImage,
} from "../lib/api";
import { useRouter } from "../lib/router";
import { useToast } from "../lib/toast";
import { MemberAvatar } from "../components/MemberAvatar";
import { DEFAULT_LOGO_URL } from "../data/seedData";
import type {
  AdminRole,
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
  RecycleBinEntityType,
  RecycleBinItem,
  SiteSettings,
} from "../types";

type AdminTab =
  | "members"
  | "notices"
  | "events"
  | "committees"
  | "donations"
  | "notifications"
  | "messages"
  | "recycle_bin"
  | "admin"
  | "settings";

interface AdminDashboardProps {
  username: string;
  role: AdminRole;
  committees: Committee[];
  events: ClubEvent[];
  notices: Notice[];
  notifications: AppNotification[];
  settings: SiteSettings;
  onRefreshPublic: () => Promise<void>;
  onLogout: () => void;
}

const ALL_TABS: {
  id: AdminTab;
  label: string;
  modLabel?: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}[] = [
  { id: "members", label: "সদস্য", icon: Users },
  { id: "notices", label: "নোটিশ", icon: FileText },
  { id: "events", label: "ইভেন্ট", icon: CalendarDays },
  { id: "committees", label: "কমিটি", icon: Shield },
  { id: "donations", label: "অনুদান", icon: HeartHandshake, adminOnly: true },
  { id: "notifications", label: "বার্তা", icon: Bell },
  { id: "messages", label: "ইনবক্স", icon: Mail, adminOnly: true },
  { id: "recycle_bin", label: "রিসাইকেল বিন", icon: ArchiveRestore, adminOnly: true },
  { id: "admin", label: "অ্যাডমিন", modLabel: "পাসওয়ার্ড", icon: UserCog },
  { id: "settings", label: "সেটিংস", icon: Settings, adminOnly: true },
];

const ENTITY_LABELS: Record<RecycleBinEntityType, string> = {
  member: "সদস্য",
  committee: "কমিটি",
  committee_member: "কমিটি সদস্য",
  event: "ইভেন্ট",
  notice: "নোটিশ",
  notification: "বার্তা",
  donation: "অনুদান",
  message: "ইনবক্স",
};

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
  const isAdmin = role === "admin";
  const visibleTabs = useMemo(
    () => ALL_TABS.filter((t) => !t.adminOnly || isAdmin),
    [isAdmin]
  );
  const [tab, setTab] = useState<AdminTab>("members");

  // Private admin datasets
  const [members, setMembers] = useState<Member[]>([]);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUserSummary[]>([]);
  const [recycleBin, setRecycleBin] = useState<RecycleBinItem[]>([]);
  const [binFilter, setBinFilter] = useState<"all" | RecycleBinEntityType>("all");
  const [confirmEmptyBin, setConfirmEmptyBin] = useState(false);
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
  const [editingCommitteeId, setEditingCommitteeId] = useState<string | null>(null);
  const [editCommitteeName, setEditCommitteeName] = useState("");
  const [editCommitteeDesc, setEditCommitteeDesc] = useState("");
  const [cmMode, setCmMode] = useState<"existing" | "bulk" | "custom">("existing");
  const [cmMemberId, setCmMemberId] = useState("");
  const [cmCustomName, setCmCustomName] = useState("");
  const [cmPosition, setCmPosition] = useState("");
  const [cmCustomPhoto, setCmCustomPhoto] = useState("");
  const [editingCmId, setEditingCmId] = useState<string | null>(null);
  const [editingCmPos, setEditingCmPos] = useState("");

  // Bulk add committee members state
  const [bulkSearch, setBulkSearch] = useState("");
  const [bulkDefaultPos, setBulkDefaultPos] = useState("সদস্য");
  const [bulkSelected, setBulkSelected] = useState<Record<string, string>>({});

  // Notification form
  const [ntTitle, setNtTitle] = useState("");
  const [ntMsg, setNtMsg] = useState("");
  const [ntType, setNtType] = useState<NotificationType>("announcement");

  // Admin account forms
  const [curPass, setCurPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [newAdminUser, setNewAdminUser] = useState("");
  const [newAdminPass, setNewAdminPass] = useState("");
  const [newAdminRole, setNewAdminRole] = useState<AdminRole>("moderator");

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

  useEffect(() => {
    if (!isAdmin && ALL_TABS.find((t) => t.id === tab)?.adminOnly) {
      setTab("members");
    }
  }, [isAdmin, tab]);

  const refreshRecycleBin = useCallback(async () => {
    if (!isAdmin) return;
    try {
      setRecycleBin(await adminFetchRecycleBin());
    } catch {
      // Older Apps Script or temporary network issue handled on explicit action
    }
  }, [isAdmin]);

  const loadPrivateData = useCallback(async () => {
    setLoadingPrivate(true);
    try {
      if (isAdmin) {
        const [m, d, msg, admins, bin] = await Promise.all([
          adminFetchMembers(),
          adminFetchDonations(),
          adminFetchMessages(),
          fetchAdminUsers(),
          adminFetchRecycleBin(),
        ]);
        setMembers(m);
        setDonations(d);
        setMessages(msg);
        setAdminUsers(admins);
        setRecycleBin(bin);
      } else {
        const m = await adminFetchMembers();
        setMembers(m);
        setDonations([]);
        setMessages([]);
        setAdminUsers([]);
        setRecycleBin([]);
      }
    } catch (err) {
      const m = err instanceof Error ? err.message : "তথ্য লোড করা যায়নি।";
      showToast(m, "error");
    } finally {
      setLoadingPrivate(false);
    }
  }, [isAdmin, showToast]);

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
        (isAdmin && (m.phone || "").toLowerCase().includes(q)) ||
        (isAdmin && (m.email || "").toLowerCase().includes(q)) ||
        m.area.toLowerCase().includes(q) ||
        m.profession.toLowerCase().includes(q)
    );
  }, [members, memberQuery, isAdmin]);

  const selectedCommittee = committees.find((c) => c.id === activeCommitteeId);

  const bulkEligibleMembers = useMemo(() => {
    const existingIds = new Set(
      (selectedCommittee?.members || []).map((cm) => cm.memberId).filter(Boolean)
    );
    const q = bulkSearch.trim().toLowerCase();
    return members.filter((m) => {
      if (existingIds.has(m.id)) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.memberNumber.toLowerCase().includes(q) ||
        toBnNumber(m.memberNumber).includes(q) ||
        m.area.toLowerCase().includes(q) ||
        m.profession.toLowerCase().includes(q)
      );
    });
  }, [members, selectedCommittee, bulkSearch]);

  const bulkSelectedCount = Object.keys(bulkSelected).length;

  const filteredBin = useMemo(() => {
    if (binFilter === "all") return recycleBin;
    return recycleBin.filter((item) => item.entityType === binFilter);
  }, [recycleBin, binFilter]);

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
      const basePayload = {
        name: mForm.name.trim(),
        age: Number(mForm.age),
        profession: mForm.profession.trim(),
        area: mForm.area.trim(),
        education: mForm.education.trim(),
        hobbies: mForm.hobbies.trim(),
        about: mForm.about.trim(),
        photo: mForm.photo,
        photoVisibility: mForm.photoVisibility,
      };
      if (editingMember) {
        const patch = isAdmin
          ? { ...basePayload, phone: mForm.phone.trim(), email: mForm.email.trim() }
          : basePayload;
        const updated = await adminUpdateMember(editingMember.id, patch);
        setMembers((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
        setEditingMember(null);
        showToast("সদস্যের তথ্য হালনাগাদ হয়েছে।", "success");
      } else {
        const created = await submitMember({
          ...basePayload,
          phone: mForm.phone.trim(),
          email: mForm.email.trim(),
        });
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
      await Promise.all([onRefreshPublic(), refreshRecycleBin()]);
      showToast("সদস্য রিসাইকেল বিনে পাঠানো হয়েছে।", "success");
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
      await Promise.all([onRefreshPublic(), refreshRecycleBin()]);
      showToast("নোটিশ রিসাইকেল বিনে পাঠানো হয়েছে।", "success");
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
      await Promise.all([onRefreshPublic(), refreshRecycleBin()]);
      showToast("ইভেন্ট রিসাইকেল বিনে পাঠানো হয়েছে।", "success");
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

  const handleSaveCommitteeEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCommitteeId || !editCommitteeName.trim()) return;
    setBusy(true);
    try {
      await adminUpdateCommittee(editingCommitteeId, {
        name: editCommitteeName.trim(),
        description: editCommitteeDesc.trim(),
      });
      setEditingCommitteeId(null);
      await onRefreshPublic();
      showToast("কমিটির তথ্য হালনাগাদ হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "হালনাগাদ ব্যর্থ।", "error");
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
      if (editingCommitteeId === id) setEditingCommitteeId(null);
      await Promise.all([onRefreshPublic(), refreshRecycleBin()]);
      showToast("কমিটি রিসাইকেল বিনে পাঠানো হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "মুছে ফেলা যায়নি।", "error");
    } finally {
      setBusy(false);
    }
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

  const handleBulkAddSubmit = async () => {
    if (!activeCommitteeId || bulkSelectedCount === 0) {
      showToast("অন্তত একজন সদস্য নির্বাচন করুন।", "error");
      return;
    }
    const fallbackPos = bulkDefaultPos.trim() || "সদস্য";
    const items = Object.entries(bulkSelected).map(([memberId, customPos]) => ({
      memberId,
      position: customPos.trim() || fallbackPos,
    }));
    setBusy(true);
    try {
      const res = await adminBulkAddCommitteeMembers(
        activeCommitteeId,
        items,
        fallbackPos
      );
      setBulkSelected({});
      setBulkSearch("");
      await onRefreshPublic();
      showToast(
        `${toBnNumber(res.added)} জন সদস্য কমিটিতে যুক্ত হয়েছে${
          res.skipped > 0 ? ` (${toBnNumber(res.skipped)} জন ইতিমধ্যে যুক্ত ছিলেন)` : ""
        }।`,
        "success"
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "বাল্ক অ্যাড ব্যর্থ হয়েছে।", "error");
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
      await Promise.all([onRefreshPublic(), refreshRecycleBin()]);
      showToast("কমিটি সদস্য রিসাইকেল বিনে পাঠানো হয়েছে।", "success");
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
      await refreshRecycleBin();
      showToast("অনুদান রিসাইকেল বিনে পাঠানো হয়েছে।", "success");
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
      await Promise.all([onRefreshPublic(), refreshRecycleBin()]);
      showToast("নোটিফিকেশন রিসাইকেল বিনে পাঠানো হয়েছে।", "success");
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
      await refreshRecycleBin();
      showToast("বার্তা রিসাইকেল বিনে পাঠানো হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "মুছে ফেলা যায়নি।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreBinItem = async (id: string) => {
    setBusy(true);
    try {
      const res = await adminRestoreRecycleBinItem(id);
      setRecycleBin((prev) => prev.filter((item) => item.id !== id));
      await Promise.all([onRefreshPublic(), loadPrivateData()]);
      showToast(`"${res.title}" সফলভাবে পুনরুদ্ধার হয়েছে।`, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "পুনরুদ্ধার ব্যর্থ।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handlePermanentDeleteBinItem = async (id: string) => {
    setBusy(true);
    try {
      await adminPermanentDeleteRecycleBinItem(id);
      setRecycleBin((prev) => prev.filter((item) => item.id !== id));
      setConfirmDeleteId(null);
      showToast("স্থায়ীভাবে মুছে ফেলা হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "মুছে ফেলা যায়নি।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleEmptyBin = async () => {
    setBusy(true);
    try {
      await adminEmptyRecycleBin();
      setRecycleBin([]);
      setConfirmEmptyBin(false);
      showToast("রিসাইকেল বিন খালি করা হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "খালি করা যায়নি।", "error");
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
      const created = await createAdminAccount(
        newAdminUser.trim(),
        newAdminPass,
        newAdminRole
      );
      setAdminUsers((prev) => [...prev, created]);
      setNewAdminUser("");
      setNewAdminPass("");
      setNewAdminRole("moderator");
      showToast(
        created.role === "admin"
          ? "নতুন অ্যাডমিন তৈরি হয়েছে।"
          : "নতুন মডারেটর তৈরি হয়েছে।",
        "success"
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "তৈরি করা যায়নি।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleUserStatus = async (u: AdminUserSummary) => {
    const nextStatus = u.status === "active" ? "revoked" : "active";
    setBusy(true);
    try {
      const updated = await updateAdminAccount(u.id, { status: nextStatus });
      setAdminUsers((prev) => prev.map((x) => (x.id === u.id ? updated : x)));
      showToast(
        nextStatus === "revoked"
          ? `${u.username}-এর অনুমতি বাতিল করা হয়েছে।`
          : `${u.username}-এর অনুমতি পুনরায় চালু হয়েছে।`,
        "success"
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "আপডেট ব্যর্থ।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleUserRole = async (u: AdminUserSummary) => {
    const nextRole: AdminRole = u.role === "admin" ? "moderator" : "admin";
    setBusy(true);
    try {
      const updated = await updateAdminAccount(u.id, { role: nextRole });
      setAdminUsers((prev) => prev.map((x) => (x.id === u.id ? updated : x)));
      showToast(
        `${u.username}-এর রোল ${nextRole === "admin" ? "অ্যাডমিন" : "মডারেটর"} করা হয়েছে।`,
        "success"
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "রোল পরিবর্তন ব্যর্থ।", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAdminUser = async (id: string) => {
    setBusy(true);
    try {
      await deleteAdminAccount(id);
      setAdminUsers((prev) => prev.filter((x) => x.id !== id));
      setConfirmDeleteId(null);
      showToast("অ্যাকাউন্ট মুছে ফেলা হয়েছে।", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "মুছে ফেলা যায়নি।", "error");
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

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="bg-white border border-stone-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs tracking-[0.14em] uppercase text-[#8A6D2F] font-medium">
            {isAdmin ? "অ্যাডমিন পরিচালনা প্যানেল" : "মডারেটর পরিচালনা প্যানেল"}
          </p>
          <h2 className="text-2xl font-bold text-stone-900">
            {isAdmin ? "অ্যাডমিন ড্যাশবোর্ড" : "মডারেটর ড্যাশবোর্ড"}
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            লগইন করা অ্যাকাউন্ট:{" "}
            <span className="font-semibold text-stone-800">{username}</span> · রোল:{" "}
            <span className="font-semibold text-[#0B5335]">
              {isAdmin ? "অ্যাডমিন (পূর্ণ নিয়ন্ত্রণ)" : "মডারেটর"}
            </span>
          </p>
          {!isAdmin && (
            <p className="text-xs text-stone-500 mt-1">
              নোট: আপনার মুছে ফেলা যেকোনো তথ্য স্থায়ীভাবে মুছবে না; অ্যাডমিনের রিসাইকেল বিনে সংরক্ষিত থাকবে।
            </p>
          )}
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

      {/* Tab Navigation */}
      <div className="bg-white border border-stone-200 px-3 overflow-x-auto scrollbar-hide">
        <div className="flex items-center gap-1 -mb-px">
          {visibleTabs.map(({ id, label, modLabel, icon: Icon }) => {
            const active = tab === id;
            const displayLabel = !isAdmin && modLabel ? modLabel : label;
            const count =
              id === "members"
                ? members.length
                : id === "donations"
                ? donations.length
                : id === "messages"
                ? messages.length
                : id === "recycle_bin"
                ? recycleBin.length
                : null;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  setConfirmDeleteId(null);
                  setConfirmEmptyBin(false);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                  active
                    ? "border-[#0B5335] text-[#0B5335]"
                    : "border-transparent text-stone-600 hover:text-stone-900"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{displayLabel}</span>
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
                placeholder={
                  isAdmin
                    ? "নাম, নম্বর, ফোন, ইমেইল বা এলাকা খুঁজুন..."
                    : "নাম, নম্বর, পেশা বা এলাকা খুঁজুন..."
                }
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
                {(isAdmin || !editingMember) && (
                  <>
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
                  </>
                )}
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
                    {isAdmin && <th className="py-3 px-4">ব্যক্তিগত যোগাযোগ</th>}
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
                            forceShow={isAdmin}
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
                      {isAdmin && (
                        <td className="py-3 px-4 min-w-[180px] text-xs text-stone-700">
                          <p>{m.phone || "—"}</p>
                          <p className="text-stone-500 break-all">{m.email || "—"}</p>
                        </td>
                      )}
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
                              রিসাইকেল বিনে?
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

      {/* TAB 4: COMMITTEES (with Edit + Bulk Add) */}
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
                  className={`p-3.5 space-y-2 ${
                    activeCommitteeId === c.id ? "bg-[#F5FAF7]" : ""
                  }`}
                >
                  {editingCommitteeId === c.id ? (
                    <form onSubmit={handleSaveCommitteeEdit} className="space-y-2">
                      <input
                        type="text"
                        required
                        value={editCommitteeName}
                        onChange={(e) => setEditCommitteeName(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-stone-300 text-sm bg-white"
                        placeholder="কমিটির নাম"
                      />
                      <textarea
                        rows={2}
                        value={editCommitteeDesc}
                        onChange={(e) => setEditCommitteeDesc(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-stone-300 text-xs bg-white"
                        placeholder="বিবরণ"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={busy}
                          className="px-3 py-1 bg-[#0B5335] text-white text-xs cursor-pointer"
                        >
                          সেভ করুন
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCommitteeId(null)}
                          className="px-2.5 py-1 border border-stone-300 text-xs text-stone-600 bg-white cursor-pointer"
                        >
                          বাতিল
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveCommitteeId(c.id);
                          setBulkSelected({});
                        }}
                        className="text-left flex-1 min-w-0 cursor-pointer"
                      >
                        <p className="text-sm font-semibold text-stone-900 truncate">
                          {c.name}
                        </p>
                        <p className="text-xs text-stone-500 tabular-nums">
                          {toBnNumber(c.members.length)} জন সদস্য
                        </p>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCommitteeId(c.id);
                            setEditCommitteeName(c.name);
                            setEditCommitteeDesc(c.description || "");
                          }}
                          className="p-1 text-stone-400 hover:text-[#0B5335] cursor-pointer"
                          title="কমিটি সম্পাদনা"
                        >
                          <Edit3 className="w-4 h-4" />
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
                            title="কমিটি মুছে ফেলুন"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-8 space-y-4">
            {selectedCommittee ? (
              <>
                <div className="bg-white border border-stone-200 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-stone-900">
                        {selectedCommittee.name} — সদস্য যুক্ত করুন
                      </h3>
                      {selectedCommittee.description && (
                        <p className="text-xs text-stone-500 mt-0.5">
                          {selectedCommittee.description}
                        </p>
                      )}
                    </div>
                    <div className="flex border border-stone-300 text-xs">
                      <button
                        type="button"
                        onClick={() => setCmMode("existing")}
                        className={`px-3 py-1.5 cursor-pointer ${
                          cmMode === "existing"
                            ? "bg-[#0B5335] text-white"
                            : "bg-white text-stone-700"
                        }`}
                      >
                        একক সদস্য
                      </button>
                      <button
                        type="button"
                        onClick={() => setCmMode("bulk")}
                        className={`px-3 py-1.5 border-l border-stone-300 cursor-pointer ${
                          cmMode === "bulk"
                            ? "bg-[#0B5335] text-white"
                            : "bg-white text-stone-700"
                        }`}
                      >
                        একাধিক যোগ (Bulk)
                      </button>
                      <button
                        type="button"
                        onClick={() => setCmMode("custom")}
                        className={`px-3 py-1.5 border-l border-stone-300 cursor-pointer ${
                          cmMode === "custom"
                            ? "bg-[#0B5335] text-white"
                            : "bg-white text-stone-700"
                        }`}
                      >
                        কাস্টম নাম
                      </button>
                    </div>
                  </div>

                  {cmMode === "bulk" ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="relative">
                          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={bulkSearch}
                            onChange={(e) => setBulkSearch(e.target.value)}
                            placeholder="সদস্যের নাম, নম্বর বা এলাকা খুঁজুন..."
                            className="w-full pl-9 pr-3 py-2 border border-stone-300 text-sm"
                          />
                        </div>
                        <input
                          type="text"
                          value={bulkDefaultPos}
                          onChange={(e) => setBulkDefaultPos(e.target.value)}
                          placeholder="ডিফল্ট পদবী (যেমন: কার্যনির্বাহী সদস্য)"
                          className="px-3 py-2 border border-stone-300 text-sm"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600">
                        <span className="tabular-nums">
                          নির্বাচিত: <strong className="text-[#0B5335]">{toBnNumber(bulkSelectedCount)}</strong> জন · যোগযোগ্য: {toBnNumber(bulkEligibleMembers.length)} জন
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              const next = { ...bulkSelected };
                              bulkEligibleMembers.slice(0, 50).forEach((m) => {
                                if (!(m.id in next)) next[m.id] = "";
                              });
                              setBulkSelected(next);
                            }}
                            className="text-[#0B5335] hover:underline cursor-pointer"
                          >
                            দৃশ্যমান সব নির্বাচন
                          </button>
                          {bulkSelectedCount > 0 && (
                            <button
                              type="button"
                              onClick={() => setBulkSelected({})}
                              className="text-red-700 hover:underline cursor-pointer"
                            >
                              নির্বাচন মুছুন
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="max-h-64 overflow-y-auto border border-stone-200 divide-y divide-stone-200">
                        {bulkEligibleMembers.length === 0 ? (
                          <p className="p-4 text-xs text-stone-500 text-center">
                            যোগ করার মতো কোনো নতুন সদস্য পাওয়া যায়নি।
                          </p>
                        ) : (
                          bulkEligibleMembers.map((m) => {
                            const checked = m.id in bulkSelected;
                            return (
                              <div
                                key={m.id}
                                className={`px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                                  checked ? "bg-[#F5FAF7]" : "bg-white"
                                }`}
                              >
                                <label className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) => {
                                      setBulkSelected((prev) => {
                                        const copy = { ...prev };
                                        if (e.target.checked) copy[m.id] = "";
                                        else delete copy[m.id];
                                        return copy;
                                      });
                                    }}
                                    className="accent-[#0B5335] w-4 h-4 shrink-0"
                                  />
                                  <span className="text-xs text-stone-500 tabular-nums shrink-0">
                                    #{toBnNumber(m.memberNumber)}
                                  </span>
                                  <span className="text-sm font-medium text-stone-900 truncate">
                                    {m.name}
                                  </span>
                                  <span className="text-xs text-stone-500 truncate">
                                    ({m.area})
                                  </span>
                                </label>
                                {checked && (
                                  <input
                                    type="text"
                                    value={bulkSelected[m.id]}
                                    onChange={(e) =>
                                      setBulkSelected((prev) => ({
                                        ...prev,
                                        [m.id]: e.target.value,
                                      }))
                                    }
                                    placeholder={bulkDefaultPos || "সদস্য"}
                                    className="px-2 py-1 border border-stone-300 text-xs bg-white sm:w-44"
                                  />
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={busy || bulkSelectedCount === 0}
                          onClick={handleBulkAddSubmit}
                          className="px-5 py-2 bg-[#0B5335] text-white text-sm font-medium hover:bg-[#083F28] disabled:opacity-50 cursor-pointer"
                        >
                          {busy
                            ? "যুক্ত করা হচ্ছে..."
                            : `${toBnNumber(bulkSelectedCount)} জন সদস্য একসাথে যুক্ত করুন`}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleAddCommitteeMember} className="space-y-3">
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
                  )}
                </div>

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
                            forceShow={isAdmin}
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

      {/* TAB 5: DONATIONS (Admin only) */}
      {isAdmin && tab === "donations" && (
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

      {/* TAB 7: CONTACT MESSAGES (Admin only) */}
      {isAdmin && tab === "messages" && (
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

      {/* TAB 8: RECYCLE BIN (Admin only) */}
      {isAdmin && tab === "recycle_bin" && (
        <div className="space-y-4">
          <div className="bg-white border border-stone-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-stone-500 mr-1">ফিল্টার:</span>
              <select
                value={binFilter}
                onChange={(e) =>
                  setBinFilter(e.target.value as "all" | RecycleBinEntityType)
                }
                className="px-3 py-1.5 border border-stone-300 text-sm bg-white"
              >
                <option value="all">সব ({toBnNumber(recycleBin.length)})</option>
                {(Object.keys(ENTITY_LABELS) as RecycleBinEntityType[]).map((key) => {
                  const cnt = recycleBin.filter((r) => r.entityType === key).length;
                  if (cnt === 0) return null;
                  return (
                    <option key={key} value={key}>
                      {ENTITY_LABELS[key]} ({toBnNumber(cnt)})
                    </option>
                  );
                })}
              </select>
            </div>
            {recycleBin.length > 0 && (
              <div>
                {confirmEmptyBin ? (
                  <div className="inline-flex items-center gap-2">
                    <span className="text-xs text-red-700">সব স্থায়ীভাবে মুছবেন?</span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleEmptyBin}
                      className="px-3 py-1.5 bg-red-700 text-white text-xs font-medium cursor-pointer"
                    >
                      হ্যাঁ, খালি করুন
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmEmptyBin(false)}
                      className="px-2.5 py-1.5 border border-stone-300 text-xs cursor-pointer"
                    >
                      বাতিল
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmEmptyBin(true)}
                    className="px-3.5 py-1.5 border border-red-300 text-red-700 text-xs font-medium hover:bg-red-50 cursor-pointer"
                  >
                    রিসাইকেল বিন খালি করুন
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="bg-white border border-stone-200 divide-y divide-stone-200">
            {filteredBin.length === 0 ? (
              <p className="p-8 text-center text-sm text-stone-500">
                রিসাইকেল বিন খালি আছে। অ্যাডমিন বা মডারেটর কোনো তথ্য মুছে ফেললে এখানে সংরক্ষিত হবে।
              </p>
            ) : (
              filteredBin.map((item) => (
                <div
                  key={item.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs text-stone-500">
                      <span className="font-semibold text-[#8A6D2F]">
                        {ENTITY_LABELS[item.entityType] || item.entityType}
                      </span>{" "}
                      · মুছেছেন:{" "}
                      <span className="font-medium text-stone-800">{item.deletedBy}</span> (
                      {item.deletedByRole === "moderator" ? "মডারেটর" : "অ্যাডমিন"}) ·{" "}
                      {formatBnDate(item.deletedAt)}
                    </p>
                    <h4 className="text-sm font-semibold text-stone-900 truncate">
                      {item.title}
                    </h4>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRestoreBinItem(item.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B5335] text-white text-xs font-medium hover:bg-[#083F28] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>পুনরুদ্ধার</span>
                    </button>
                    {confirmDeleteId === item.id ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handlePermanentDeleteBinItem(item.id)}
                        className="px-3 py-1.5 bg-red-700 text-white text-xs font-medium cursor-pointer"
                      >
                        স্থায়ীভাবে মুছুন?
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-stone-300 text-xs text-stone-700 hover:border-red-700 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>স্থায়ী মুছুন</span>
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 9: ADMIN & MODERATOR ACCOUNTS */}
      {tab === "admin" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleChangePassword}
            className="bg-white border border-stone-200 p-5 space-y-3.5 self-start"
          >
            <h3 className="text-base font-bold text-stone-900">নিজের পাসওয়ার্ড পরিবর্তন</h3>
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

          {isAdmin && (
            <>
              <form
                onSubmit={handleCreateAdmin}
                className="bg-white border border-stone-200 p-5 space-y-3.5 self-start"
              >
                <h3 className="text-base font-bold text-stone-900">
                  নতুন অ্যাডমিন বা মডারেটর তৈরি
                </h3>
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
                <select
                  value={newAdminRole}
                  onChange={(e) =>
                    setNewAdminRole(e.target.value === "admin" ? "admin" : "moderator")
                  }
                  className="w-full px-3 py-2 border border-stone-300 text-sm bg-white"
                >
                  <option value="moderator">মডারেটর (সদস্য, কমিটি, নোটিশ, ইভেন্ট, বার্তা)</option>
                  <option value="admin">অ্যাডমিন (পূর্ণ নিয়ন্ত্রণ)</option>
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
                <h3 className="text-base font-bold text-stone-900">
                  অ্যাডমিন ও মডারেটর তালিকা ({toBnNumber(adminUsers.length)})
                </h3>
                <div className="divide-y divide-stone-200">
                  {adminUsers.map((u) => {
                    const isSelf = u.username.toLowerCase() === username.toLowerCase();
                    return (
                      <div
                        key={u.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-stone-900">
                              {u.username}
                            </span>
                            {isSelf && (
                              <span className="text-[11px] text-stone-500">(আপনি)</span>
                            )}
                            <span className="text-xs font-medium text-[#0B5335]">
                              · {u.role === "admin" ? "অ্যাডমিন" : "মডারেটর"}
                            </span>
                            <span
                              className={`text-xs font-medium ${
                                u.status === "active" ? "text-emerald-800" : "text-red-700"
                              }`}
                            >
                              · {u.status === "active" ? "সক্রিয়" : "অনুমতি বাতিল"}
                            </span>
                          </div>
                          <p className="text-xs text-stone-500">
                            তৈরি: {formatBnDate(u.createdAt)}
                          </p>
                        </div>

                        {!isSelf && (
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleToggleUserRole(u)}
                              className="px-2.5 py-1 border border-stone-300 text-xs text-stone-700 hover:border-[#0B5335] hover:text-[#0B5335] cursor-pointer"
                            >
                              {u.role === "admin" ? "মডারেটর করুন" : "অ্যাডমিন করুন"}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleToggleUserStatus(u)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 border text-xs cursor-pointer ${
                                u.status === "active"
                                  ? "border-amber-400 text-amber-800 hover:bg-amber-50"
                                  : "border-emerald-600 text-emerald-800 hover:bg-emerald-50"
                              }`}
                            >
                              {u.status === "active" ? (
                                <>
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>অনুমতি বাতিল</span>
                                </>
                              ) : (
                                <>
                                  <UserCheck className="w-3.5 h-3.5" />
                                  <span>পুনরায় চালু</span>
                                </>
                              )}
                            </button>
                            {confirmDeleteId === u.id ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleDeleteAdminUser(u.id)}
                                className="px-2.5 py-1 bg-red-700 text-white text-xs cursor-pointer"
                              >
                                নিশ্চিত মুছুন?
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(u.id)}
                                className="p-1.5 border border-stone-300 text-stone-600 hover:border-red-700 hover:text-red-700 cursor-pointer"
                                title="অ্যাকাউন্ট মুছে ফেলুন"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 10: SETTINGS (Admin only) */}
      {isAdmin && tab === "settings" && (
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
