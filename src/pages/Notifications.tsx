import { AlertTriangle, Bell, CheckCheck, Info, Megaphone } from "lucide-react";
import { formatBnDate } from "../lib/api";
import type { AppNotification } from "../types";

interface NotificationsProps {
  notifications: AppNotification[];
  readIds: Set<string>;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
}

const TYPE_META = {
  announcement: { label: "ঘোষণা", icon: Megaphone, tone: "text-[#0B5335]" },
  alert: { label: "জরুরি", icon: AlertTriangle, tone: "text-amber-800" },
  info: { label: "তথ্য", icon: Info, tone: "text-stone-600" },
};

export function Notifications({
  notifications,
  readIds,
  onMarkRead,
  onMarkAllRead,
}: NotificationsProps) {
  const hasUnread = notifications.some((n) => !readIds.has(n.id));

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-200 pb-4">
        <div>
          <p className="text-xs tracking-[0.14em] uppercase text-[#8A6D2F] font-medium">
            সদস্য আপডেট
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-stone-900">
            নোটিফিকেশন ও বার্তা
          </h2>
        </div>
        {hasUnread && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-stone-300 bg-white text-xs sm:text-sm font-medium text-stone-800 hover:border-[#0B5335] hover:text-[#0B5335] transition-colors self-start sm:self-auto cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" />
            <span>সব পঠিত হিসেবে চিহ্নিত করুন</span>
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="bg-white border border-stone-200 p-10 text-center space-y-2">
          <Bell className="w-8 h-8 text-stone-300 mx-auto" />
          <p className="text-sm text-stone-500">কোনো নোটিফিকেশন নেই।</p>
        </div>
      ) : (
        <div className="bg-white border border-stone-200 divide-y divide-stone-200">
          {notifications.map((item) => {
            const isRead = readIds.has(item.id);
            const meta = TYPE_META[item.type] || TYPE_META.info;
            const Icon = meta.icon;
            return (
              <article
                key={item.id}
                className={`p-5 sm:p-6 transition-colors ${
                  isRead ? "bg-white" : "bg-[#F5FAF7]"
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`inline-flex items-center gap-1 font-semibold ${meta.tone}`}>
                        <Icon className="w-3.5 h-3.5" />
                        {meta.label}
                      </span>
                      <span className="text-stone-300">·</span>
                      <span className="text-stone-500">{formatBnDate(item.createdAt)}</span>
                      {!isRead && (
                        <>
                          <span className="text-stone-300">·</span>
                          <span className="text-[#0B5335] font-semibold">নতুন</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base sm:text-lg font-bold text-stone-900">
                      {item.title}
                    </h3>
                    <p className="text-sm text-stone-700 leading-relaxed whitespace-pre-line">
                      {item.message}
                    </p>
                  </div>
                  {!isRead && (
                    <button
                      type="button"
                      onClick={() => onMarkRead(item.id)}
                      className="text-xs font-medium text-[#0B5335] hover:underline shrink-0 cursor-pointer"
                    >
                      পঠিত
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
