import { useCallback, useEffect, useMemo, useState } from "react";
import {
  fetchCommittees,
  fetchEvents,
  fetchMembers,
  fetchNotices,
  fetchNotifications,
  fetchSettings,
  getAdminToken,
  subscribeAdminAuth,
} from "./lib/api";
import { matchParamRoute, RouterProvider, useRouter } from "./lib/router";
import { ToastProvider } from "./lib/toast";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Header } from "./components/Header";
import { NavigationBar } from "./components/NavigationBar";
import { Footer } from "./components/Footer";
import { Home } from "./pages/Home";
import { Members } from "./pages/Members";
import { MemberDetail } from "./pages/MemberDetail";
import { Biodata } from "./pages/Biodata";
import { Committees } from "./pages/Committees";
import { CommitteeDetail } from "./pages/CommitteeDetail";
import { Events } from "./pages/Events";
import { Notices } from "./pages/Notices";
import { Notifications } from "./pages/Notifications";
import { Contact } from "./pages/Contact";
import { Donate } from "./pages/Donate";
import { AdminLogin } from "./pages/AdminLogin";
import { AdminDashboard } from "./pages/AdminDashboard";
import {
  SEED_COMMITTEES,
  SEED_EVENTS,
  SEED_MEMBERS,
  SEED_NOTICES,
  SEED_NOTIFICATIONS,
  SEED_SETTINGS,
} from "./data/seedData";
import type {
  AdminRole,
  AppNotification,
  ClubEvent,
  Committee,
  Member,
  Notice,
  SiteSettings,
} from "./types";

const READ_NOTIF_KEY = "chirakumar_read_notifications_v1";

function loadReadIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(READ_NOTIF_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function saveReadIds(ids: Set<string>): void {
  try {
    window.localStorage.setItem(READ_NOTIF_KEY, JSON.stringify([...ids].slice(-200)));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function AppShell() {
  const { path, navigate } = useRouter();
  const [members, setMembers] = useState<Member[]>(SEED_MEMBERS);
  const [committees, setCommittees] = useState<Committee[]>(SEED_COMMITTEES);
  const [events, setEvents] = useState<ClubEvent[]>(SEED_EVENTS);
  const [notices, setNotices] = useState<Notice[]>(SEED_NOTICES);
  const [notifications, setNotifications] = useState<AppNotification[]>(SEED_NOTIFICATIONS);
  const [settings, setSettings] = useState<SiteSettings>(SEED_SETTINGS);
  const [loading, setLoading] = useState(true);

  // Admin / Moderator auth state strictly in JS memory
  const [adminUsername, setAdminUsername] = useState<string | null>(null);
  const [adminRole, setAdminRole] = useState<AdminRole>("admin");
  const isStaff = Boolean(adminUsername && getAdminToken());
  const isFullAdmin = isStaff && adminRole === "admin";

  // Non-sensitive UI preference: which notifications this browser already read
  const [readIds, setReadIds] = useState<Set<string>>(loadReadIds);

  const refreshPublic = useCallback(async () => {
    try {
      const [m, c, e, n, nt, s] = await Promise.all([
        fetchMembers(),
        fetchCommittees(),
        fetchEvents(),
        fetchNotices(),
        fetchNotifications(),
        fetchSettings(),
      ]);
      setMembers(m);
      setCommittees(c);
      setEvents(e);
      setNotices(n);
      setNotifications(nt);
      setSettings(s);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshPublic();
  }, [refreshPublic]);

  useEffect(() => {
    return subscribeAdminAuth((authed) => {
      if (!authed) {
        setAdminUsername(null);
        setAdminRole("admin");
      }
    });
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !readIds.has(n.id)).length,
    [notifications, readIds]
  );

  const handleMarkRead = useCallback((id: string) => {
    setReadIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      saveReadIds(next);
      return next;
    });
  }, []);

  const handleMarkAllRead = useCallback(() => {
    setReadIds((prev) => {
      const next = new Set(prev);
      notifications.forEach((n) => next.add(n.id));
      saveReadIds(next);
      return next;
    });
  }, [notifications]);

  const memberId = matchParamRoute("/member/:id", path);
  const committeeId = matchParamRoute("/committee/:id", path);

  let content = (
    <Home
      members={members}
      committees={committees}
      events={events}
      notices={notices}
      settings={settings}
    />
  );

  if (path === "/members") {
    content = <Members members={members} loading={loading} />;
  } else if (memberId) {
    content = (
      <MemberDetail memberId={memberId} cachedMembers={members} isAdmin={isFullAdmin} />
    );
  } else if (path === "/biodata") {
    content = (
      <Biodata
        onMemberCreated={(created) => {
          setMembers((prev) => [...prev, created]);
          refreshPublic();
        }}
      />
    );
  } else if (path === "/committees") {
    content = <Committees committees={committees} />;
  } else if (committeeId) {
    content = <CommitteeDetail committeeId={committeeId} committees={committees} />;
  } else if (path === "/events") {
    content = <Events events={events} />;
  } else if (path === "/notices") {
    content = <Notices notices={notices} />;
  } else if (path === "/notifications") {
    content = (
      <Notifications
        notifications={notifications}
        readIds={readIds}
        onMarkRead={handleMarkRead}
        onMarkAllRead={handleMarkAllRead}
      />
    );
  } else if (path === "/contact") {
    content = <Contact />;
  } else if (path === "/donate") {
    content = <Donate />;
  } else if (path === "/admin/login") {
    content = (
      <AdminLogin
        onSuccess={(user, role) => {
          setAdminUsername(user);
          setAdminRole(role);
        }}
      />
    );
  } else if (path === "/admin") {
    if (isStaff && adminUsername) {
      content = (
        <AdminDashboard
          username={adminUsername}
          role={adminRole}
          committees={committees}
          events={events}
          notices={notices}
          notifications={notifications}
          settings={settings}
          onRefreshPublic={refreshPublic}
          onLogout={() => {
            setAdminUsername(null);
            setAdminRole("admin");
            refreshPublic();
          }}
        />
      );
    } else {
      content = (
        <AdminLogin
          onSuccess={(user, role) => {
            setAdminUsername(user);
            setAdminRole(role);
            navigate("/admin", true);
          }}
        />
      );
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-stone-900">
      <Header settings={settings} isAdmin={isStaff} />
      <NavigationBar unreadCount={unreadCount} />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {content}
      </main>
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <RouterProvider>
          <AppShell />
        </RouterProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
