import { CalendarDays } from "lucide-react";
import { formatBnDate } from "../lib/api";
import type { Notice } from "../types";

interface NoticesProps {
  notices: Notice[];
}

export function Notices({ notices }: NoticesProps) {
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="border-b border-stone-200 pb-4">
        <p className="text-xs tracking-[0.14em] uppercase text-[#8A6D2F] font-medium">
          অফিসিয়াল ঘোষণা
        </p>
        <h2 className="text-2xl sm:text-3xl font-bold text-stone-900">
          নোটিশ বোর্ড
        </h2>
      </div>

      {notices.length === 0 ? (
        <div className="bg-white border border-stone-200 p-10 text-center text-sm text-stone-500">
          এখনো কোনো নোটিশ প্রকাশ করা হয়নি।
        </div>
      ) : (
        <div className="bg-white border border-stone-200 divide-y divide-stone-200">
          {notices.map((notice) => (
            <article key={notice.id} className="p-6 sm:p-8 space-y-2.5">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8A6D2F]">
                <CalendarDays className="w-3.5 h-3.5" />
                <span>{formatBnDate(notice.date)}</span>
              </p>
              <h3 className="text-xl font-bold text-stone-900">{notice.title}</h3>
              <p className="text-sm sm:text-base text-stone-700 leading-relaxed whitespace-pre-line max-w-prose">
                {notice.content}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
