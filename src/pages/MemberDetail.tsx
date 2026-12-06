import { useEffect, useState } from "react";
import { ArrowLeft, Lock } from "lucide-react";
import { Link } from "../lib/router";
import { fetchMember, formatBnDate, toBnNumber } from "../lib/api";
import { MemberAvatar } from "../components/MemberAvatar";
import type { Member } from "../types";

interface MemberDetailProps {
  memberId: string;
  cachedMembers: Member[];
  isAdmin: boolean;
}

export function MemberDetail({ memberId, cachedMembers, isAdmin }: MemberDetailProps) {
  const initial = cachedMembers.find((m) => m.id === memberId) || null;
  const [member, setMember] = useState<Member | null>(initial);
  const [loading, setLoading] = useState(!initial || isAdmin);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchMember(memberId)
      .then((res) => {
        if (active) setMember(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [memberId, isAdmin]);

  if (loading && !member) {
    return (
      <div className="bg-white border border-stone-200 p-10 text-center text-sm text-stone-500">
        সদস্যের তথ্য লোড হচ্ছে...
      </div>
    );
  }

  if (!member) {
    return (
      <div className="bg-white border border-stone-200 p-10 text-center space-y-4">
        <h2 className="text-xl font-bold text-stone-900">সদস্য খুঁজে পাওয়া যায়নি</h2>
        <Link
          to="/members"
          className="inline-flex items-center gap-2 text-sm font-medium text-[#0B5335] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>সদস্য তালিকায় ফিরে যান</span>
        </Link>
      </div>
    );
  }

  const rows: { label: string; value: string }[] = [
    { label: "সদস্য নম্বর", value: `#${toBnNumber(member.memberNumber)}` },
    { label: "বয়স", value: `${toBnNumber(member.age)} বছর` },
    { label: "পেশা", value: member.profession || "উল্লেখ নেই" },
    { label: "এলাকা / জেলা", value: member.area || "উল্লেখ নেই" },
    { label: "শিক্ষাগত যোগ্যতা", value: member.education || "উল্লেখ নেই" },
    { label: "শখ", value: member.hobbies || "উল্লেখ নেই" },
    { label: "যোগদানের তারিখ", value: formatBnDate(member.createdAt) },
  ];

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <Link
        to="/members"
        className="inline-flex items-center gap-1.5 text-sm text-stone-600 hover:text-[#0B5335]"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>সদস্য তালিকায় ফিরুন</span>
      </Link>

      <div className="bg-white border border-stone-200 p-6 sm:p-10 space-y-8">
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 pb-8 border-b border-stone-200">
          <MemberAvatar
            name={member.name}
            photo={member.photo}
            photoVisibility={member.photoVisibility}
            size="xl"
            forceShow={isAdmin}
          />
          <div className="text-center sm:text-left space-y-1.5 min-w-0">
            <p className="text-xs tracking-[0.14em] uppercase text-[#8A6D2F] font-semibold tabular-nums">
              সদস্য পরিচিতি · নং #{toBnNumber(member.memberNumber)}
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-stone-900">
              {member.name}
            </h2>
            <p className="text-base text-stone-700">
              {member.profession} · {member.area}
            </p>
            {member.photoVisibility === "hide" && (
              <p className="text-xs text-stone-500 pt-1">
                {isAdmin
                  ? "ছবি সাধারণ দর্শকদের জন্য গোপন রাখা আছে (অ্যাডমিন ভিউ)।"
                  : "সদস্যের অনুরোধে প্রোফাইল ছবি গোপন রাখা হয়েছে।"}
              </p>
            )}
          </div>
        </div>

        <dl className="divide-y divide-stone-200">
          {rows.map((row) => (
            <div
              key={row.label}
              className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4"
            >
              <dt className="text-sm font-medium text-stone-500">{row.label}</dt>
              <dd className="text-sm text-stone-900 sm:col-span-2">{row.value}</dd>
            </div>
          ))}
        </dl>

        {member.about && (
          <div className="pt-6 border-t border-stone-200 space-y-2">
            <h3 className="text-xs tracking-[0.12em] uppercase text-stone-500 font-semibold">
              নিজের সম্পর্কে
            </h3>
            <p className="text-sm sm:text-base text-stone-800 leading-relaxed whitespace-pre-line">
              {member.about}
            </p>
          </div>
        )}

        {/* Private fields strictly for authenticated admins */}
        {isAdmin ? (
          <div className="pt-6 border-t border-stone-200 bg-[#FBF9F5] p-4 space-y-2">
            <p className="text-xs font-semibold text-[#0B5335] flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              <span>ব্যক্তিগত যোগাযোগ (শুধুমাত্র অ্যাডমিন)</span>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <span className="text-stone-500">ফোন: </span>
                <span className="text-stone-900 font-medium">
                  {member.phone || "উল্লেখ নেই"}
                </span>
              </div>
              <div>
                <span className="text-stone-500">ইমেইল: </span>
                <span className="text-stone-900 font-medium break-all">
                  {member.email || "উল্লেখ নেই"}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="pt-4 border-t border-stone-200 flex items-center gap-2 text-xs text-stone-500">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>
              সদস্যের নিরাপত্তার জন্য মোবাইল নম্বর ও ইমেইল ঠিকানা সর্বসাধারণের কাছে গোপন রাখা হয়।
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
