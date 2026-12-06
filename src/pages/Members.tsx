import { useMemo, useState } from "react";
import { Search, UserPlus, X } from "lucide-react";
import { Link } from "../lib/router";
import { toBnNumber } from "../lib/api";
import { MemberAvatar } from "../components/MemberAvatar";
import type { Member } from "../types";

interface MembersProps {
  members: Member[];
  loading: boolean;
}

const PAGE_SIZE = 30;

export function Members({ members, loading }: MembersProps) {
  const [query, setQuery] = useState("");
  const [selectedArea, setSelectedArea] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const areas = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of members) {
      const area = (m.area || "").trim();
      if (area) counts.set(area, (counts.get(area) || 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "bn"))
      .map(([name, count]) => ({ name, count }));
  }, [members]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter((m) => {
      if (selectedArea && (m.area || "").trim() !== selectedArea) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.memberNumber.toLowerCase().includes(q) ||
        toBnNumber(m.memberNumber).includes(q) ||
        m.profession.toLowerCase().includes(q) ||
        m.area.toLowerCase().includes(q) ||
        m.education.toLowerCase().includes(q)
      );
    });
  }, [members, query, selectedArea]);

  const shown = filtered.slice(0, visibleCount);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-200 pb-4">
        <div>
          <p className="text-xs tracking-[0.14em] uppercase text-[#8A6D2F] font-medium">
            সদস্য ডিরেক্টরি
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-stone-900">
            নিবন্ধিত সদস্য তালিকা
          </h2>
          <p className="text-sm text-stone-600 mt-1 tabular-nums">
            মোট {toBnNumber(filtered.length)} জন সদস্য প্রদর্শিত হচ্ছে
          </p>
        </div>
        <Link
          to="/biodata"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0B5335] text-white text-sm font-medium hover:bg-[#083F28] transition-colors self-start sm:self-auto"
        >
          <UserPlus className="w-4 h-4" />
          <span>নতুন নিবন্ধন</span>
        </Link>
      </div>

      {/* Search & Area Filter */}
      <div className="bg-white border border-stone-200 p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-8 relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            placeholder="নাম, সদস্য নম্বর, পেশা, শিক্ষা বা এলাকা দিয়ে খুঁজুন..."
            className="w-full pl-9 pr-9 py-2.5 border border-stone-300 text-sm text-stone-900 focus:outline-none focus:border-[#0B5335]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
              aria-label="অনুসন্ধান মুছুন"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="md:col-span-4">
          <select
            value={selectedArea}
            onChange={(e) => {
              setSelectedArea(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            className="w-full px-3 py-2.5 border border-stone-300 text-sm text-stone-900 bg-white focus:outline-none focus:border-[#0B5335]"
          >
            <option value="">সকল এলাকা ({toBnNumber(members.length)})</option>
            {areas.map((a) => (
              <option key={a.name} value={a.name}>
                {a.name} ({toBnNumber(a.count)})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Grid */}
      {loading && members.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-24 bg-white border border-stone-200 animate-pulse"
            />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <div className="bg-white border border-stone-200 p-10 text-center space-y-2">
          <p className="text-base font-medium text-stone-800">
            কোনো সদস্য খুঁজে পাওয়া যায়নি
          </p>
          <p className="text-sm text-stone-500">
            অনুসন্ধানের শব্দ বা এলাকার ফিল্টার পরিবর্তন করে চেষ্টা করুন।
          </p>
          {(query || selectedArea) && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setSelectedArea("");
              }}
              className="mt-2 px-4 py-2 text-sm border border-stone-300 text-stone-700 hover:border-[#0B5335] hover:text-[#0B5335] cursor-pointer"
            >
              ফিল্টার রিসেট করুন
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {shown.map((member) => (
              <Link
                key={member.id}
                to={`/member/${encodeURIComponent(member.id)}`}
                className="bg-white border border-stone-200 p-4 flex items-center gap-4 hover:border-[#0B5335] transition-colors group"
              >
                <MemberAvatar
                  name={member.name}
                  photo={member.photo}
                  photoVisibility={member.photoVisibility}
                  size="lg"
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-xs text-[#8A6D2F] font-medium tabular-nums">
                    নং #{toBnNumber(member.memberNumber)} · বয়স {toBnNumber(member.age)}
                  </p>
                  <h3 className="text-base font-bold text-stone-900 group-hover:text-[#0B5335] transition-colors truncate">
                    {member.name}
                  </h3>
                  <p className="text-sm text-stone-700 truncate">{member.profession}</p>
                  <p className="text-xs text-stone-500 truncate">{member.area}</p>
                </div>
              </Link>
            ))}
          </div>

          {visibleCount < filtered.length && (
            <div className="text-center pt-4">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="px-6 py-2.5 border border-stone-300 bg-white text-sm font-medium text-stone-800 hover:border-[#0B5335] hover:text-[#0B5335] transition-colors cursor-pointer"
              >
                আরো দেখুন ({toBnNumber(filtered.length - visibleCount)} জন বাকি)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
