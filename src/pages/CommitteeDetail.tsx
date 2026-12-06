import { ArrowLeft } from "lucide-react";
import { Link } from "../lib/router";
import { toBnNumber } from "../lib/api";
import { MemberAvatar } from "../components/MemberAvatar";
import type { Committee } from "../types";

interface CommitteeDetailProps {
  committeeId: string;
  committees: Committee[];
}

export function CommitteeDetail({ committeeId, committees }: CommitteeDetailProps) {
  const committee = committees.find((c) => c.id === committeeId);

  if (!committee) {
    return (
      <div className="bg-white border border-stone-200 p-10 text-center space-y-4">
        <h2 className="text-xl font-bold text-stone-900">কমিটি পাওয়া যায়নি</h2>
        <Link
          to="/committees"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0B5335] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>কমিটি তালিকায় ফিরে যান</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        to="/committees"
        className="inline-flex items-center gap-1.5 text-sm text-stone-600 hover:text-[#0B5335]"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>সকল কমিটিতে ফিরুন</span>
      </Link>

      <div className="border-b border-stone-200 pb-4">
        <p className="text-xs tracking-[0.14em] uppercase text-[#8A6D2F] font-medium tabular-nums">
          কমিটি পরিষদ · মোট {toBnNumber(committee.members.length)} জন
        </p>
        <h2 className="text-2xl sm:text-3xl font-bold text-stone-900">
          {committee.name}
        </h2>
        {committee.description && (
          <p className="text-sm text-stone-600 mt-1">{committee.description}</p>
        )}
      </div>

      {committee.members.length === 0 ? (
        <div className="bg-white border border-stone-200 p-10 text-center text-sm text-stone-500">
          এই কমিটিতে এখনো কোনো সদস্য যুক্ত করা হয়নি।
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {committee.members.map((cm, idx) => {
            const cardContent = (
              <>
                <MemberAvatar
                  name={cm.name}
                  photo={cm.photo}
                  photoVisibility={cm.photoVisibility}
                  size="lg"
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-xs text-[#8A6D2F] font-medium tabular-nums">
                    ক্রম {toBnNumber(idx + 1)}
                    {cm.memberNumber ? ` · সদস্য #${toBnNumber(cm.memberNumber)}` : ""}
                  </p>
                  <h3 className="text-base font-bold text-stone-900 group-hover:text-[#0B5335] transition-colors truncate">
                    {cm.name}
                  </h3>
                  <p className="text-sm text-stone-700 truncate">{cm.position}</p>
                </div>
              </>
            );

            if (cm.memberId) {
              return (
                <Link
                  key={cm.id}
                  to={`/member/${encodeURIComponent(cm.memberId)}`}
                  className="bg-white border border-stone-200 p-4 flex items-center gap-4 hover:border-[#0B5335] transition-colors group"
                >
                  {cardContent}
                </Link>
              );
            }
            return (
              <div
                key={cm.id}
                className="bg-white border border-stone-200 p-4 flex items-center gap-4 group"
              >
                {cardContent}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
