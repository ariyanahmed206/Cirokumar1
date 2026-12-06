import {
  Bell,
  CalendarDays,
  FileText,
  HeartHandshake,
  Home,
  Mail,
  Shield,
  UserPlus,
  Users,
} from "lucide-react";
import { Link, useRouter } from "../lib/router";
import { toBnNumber } from "../lib/api";

interface NavigationBarProps {
  unreadCount: number;
}

const NAV_ITEMS = [
  { to: "/", label: "হোম", icon: Home },
  { to: "/members", label: "সদস্য", icon: Users },
  { to: "/committees", label: "কমিটি", icon: Shield },
  { to: "/biodata", label: "বায়োডাটা", icon: UserPlus },
  { to: "/events", label: "ইভেন্ট", icon: CalendarDays },
  { to: "/notices", label: "নোটিশ", icon: FileText },
  { to: "/notifications", label: "বার্তা", icon: Bell },
  { to: "/donate", label: "অনুদান", icon: HeartHandshake },
  { to: "/contact", label: "যোগাযোগ", icon: Mail },
];

export function NavigationBar({ unreadCount }: NavigationBarProps) {
  const { path } = useRouter();

  const isActive = (to: string) => {
    if (to === "/") return path === "/";
    if (to === "/members") return path === "/members" || path.startsWith("/member/");
    if (to === "/committees") return path === "/committees" || path.startsWith("/committee/");
    return path === to;
  };

  return (
    <nav
      aria-label="মূল নেভিগেশন"
      className="sticky top-0 z-30 bg-[#FBF9F5]/95 backdrop-blur-sm border-b border-stone-200"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-hide -mb-px">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
            const active = isActive(to);
            const showBadge = to === "/notifications" && unreadCount > 0;
            return (
              <Link
                key={to}
                to={to}
                className={`relative inline-flex items-center gap-1.5 px-3 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                  active
                    ? "border-[#0B5335] text-[#0B5335]"
                    : "border-transparent text-stone-600 hover:text-stone-900 hover:border-stone-300"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
                {showBadge && (
                  <span className="ml-0.5 px-1.5 py-0.5 text-[11px] leading-none font-semibold bg-[#0B5335] text-white tabular-nums">
                    {toBnNumber(unreadCount > 99 ? "99+" : unreadCount)}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
