import { ArrowRight } from "lucide-react";
import { Link } from "../lib/router";
import { toBnNumber } from "../lib/api";
import { MemberAvatar } from "../components/MemberAvatar";
import type { Committee } from "../types";

interface CommitteesProps {
  committees: Committee[];
}

export function Committees({ committees }: CommitteesProps) {
  return (
    <div className="space-y-6">
      <div className="border-b border-stone-200 pb-4">
        <p className="text-xs tracking-[0.14em] uppercase text-[#8A6D2F] font-medium">
          সাংগঠনিক কাঠামো
        </p>
        <h2 className="text-2xl sm:text-3xl font-bold text-stone-900">
          কমিটিসমূহ
        </h2>
        <p className="text-sm text-stone-600 mt-1">
          সংগঠনের আদর্শ নেতা, উপদেষ্টা ও কেন্দ্রীয় কমিটির পূর্ণাঙ্গ তালিকা।
        </p>
      </div>

      {committees.length === 0 ? (
        <div className="bg-white border border-stone-200 p-10 text-center text-sm text-stone-500">
          এখনো কোনো কমিটি তৈরি করা হয়নি।
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5">
          {committees.map((committee) => (
            <Link
              key={committee.id}
              to={`/committee/${encodeURIComponent(committee.id)}`}
              className="bg-white border border-stone-200 p-6 hover:border-[#0B5335] transition-colors group block"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs text-[#8A6D2F] font-medium tabular-nums">
                    মোট সদস্য: {toBnNumber(committee.members.length)} জন
                  </p>
                  <h3 className="text-xl font-bold text-stone-900 group-hover:text-[#0B5335] transition-colors">
                    {committee.name}
                  </h3>
                  {committee.description && (
                    <p className="text-sm text-stone-600 max-w-2xl">
                      {committee.description}
                    </p>
                  )}
                </div>
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0B5335] shrink-0">
                  <span>পূর্ণ তালিকা দেখুন</span>
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>

              {committee.members.length > 0 && (
                <div className="mt-5 pt-5 border-t border-stone-200 flex items-center gap-3 overflow-x-auto scrollbar-hide">
                  {committee.members.slice(0, 6).map((cm) => (
                    <div
                      key={cm.id}
                      className="flex items-center gap-2.5 pr-4 border-r border-stone-200 last:border-r-0 shrink-0"
                    >
                      <MemberAvatar
                        name={cm.name}
                        photo={cm.photo}
                        photoVisibility={cm.photoVisibility}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-stone-900 truncate max-w-[130px]">
                          {cm.name}
                        </p>
                        <p className="text-[11px] text-stone-500 truncate max-w-[130px]">
                          {cm.position}
                        </p>
                      </div>
                    </div>
                  ))}
                  {committee.members.length > 6 && (
                    <span className="text-xs text-stone-500 shrink-0 pl-1 tabular-nums">
                      +{toBnNumber(committee.members.length - 6)} জন
                    </span>
                  )}
                </div>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
