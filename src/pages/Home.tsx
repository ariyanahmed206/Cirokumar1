import { ArrowRight, CalendarDays, FileText, MapPin, Shield, UserPlus, Users } from "lucide-react";
import { Link } from "../lib/router";
import { formatBnDate, toBnNumber } from "../lib/api";
import { MemberAvatar } from "../components/MemberAvatar";
import { DEFAULT_LOGO_URL } from "../data/seedData";
import type { ClubEvent, Committee, Member, Notice, SiteSettings } from "../types";

interface HomeProps {
  members: Member[];
  committees: Committee[];
  events: ClubEvent[];
  notices: Notice[];
  settings: SiteSettings;
}

export function Home({ members, committees, events, notices, settings }: HomeProps) {
  const recentMembers = [...members]
    .sort((a, b) => (parseInt(b.memberNumber, 10) || 0) - (parseInt(a.memberNumber, 10) || 0))
    .slice(0, 6);
  const latestNotices = notices.slice(0, 3);
  const latestEvents = events.slice(0, 2);

  return (
    <div className="space-y-12">
      {/* Editorial Institutional Hero */}
      <section className="bg-white border border-stone-200 p-6 sm:p-10 lg:p-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-8 space-y-5">
            <p className="text-xs tracking-[0.18em] uppercase text-[#8A6D2F] font-semibold">
              অফিসিয়াল কমিউনিটি পোর্টাল · বাংলাদেশ
            </p>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-stone-900 leading-[1.2]">
              ঐক্য, ভ্রাতৃত্ব ও আত্মমর্যাদার{" "}
              <span className="text-[#0B5335]">চিরকুমার সংঘ বাংলাদেশ</span>
            </h2>
            <p className="text-base sm:text-lg text-stone-600 leading-relaxed max-w-2xl">
              দেশের সকল নিবন্ধিত সদস্যের তথ্যভাণ্ডার, কেন্দ্রীয় ও উপদেষ্টা কমিটি, আসন্ন ইভেন্ট এবং অফিসিয়াল নোটিশ এক জায়গায়।
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Link
                to="/biodata"
                className="inline-flex items-center gap-2 px-5 py-3 bg-[#0B5335] text-white text-sm font-medium hover:bg-[#083F28] transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                <span>সদস্য হিসেবে নিবন্ধন করুন</span>
              </Link>
              <Link
                to="/members"
                className="inline-flex items-center gap-2 px-5 py-3 border border-stone-300 text-stone-800 text-sm font-medium hover:border-[#0B5335] hover:text-[#0B5335] transition-colors"
              >
                <span>সদস্য তালিকা দেখুন</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-4 flex justify-center lg:justify-end">
            <div className="w-44 h-44 sm:w-52 sm:h-52 bg-[#FBF9F5] border border-stone-200 p-3 flex items-center justify-center">
              <img
                src={settings.logoUrl || DEFAULT_LOGO_URL}
                alt="চিরকুমার সংঘ বাংলাদেশ"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Hairline Metric Strip */}
        <div className="mt-10 pt-8 border-t border-stone-200 grid grid-cols-2 lg:grid-cols-4 gap-6">
          <Link to="/members" className="group">
            <div className="flex items-center gap-2 text-xs text-stone-500 uppercase tracking-wider mb-1">
              <Users className="w-3.5 h-3.5 text-[#0B5335]" />
              <span>নিবন্ধিত সদস্য</span>
            </div>
            <p className="text-2xl sm:text-3xl font-bold text-stone-900 tabular-nums group-hover:text-[#0B5335] transition-colors">
              {toBnNumber(members.length)}
            </p>
          </Link>

          <Link to="/committees" className="group">
            <div className="flex items-center gap-2 text-xs text-stone-500 uppercase tracking-wider mb-1">
              <Shield className="w-3.5 h-3.5 text-[#0B5335]" />
              <span>সক্রিয় কমিটি</span>
            </div>
            <p className="text-2xl sm:text-3xl font-bold text-stone-900 tabular-nums group-hover:text-[#0B5335] transition-colors">
              {toBnNumber(committees.length)}
            </p>
          </Link>

          <Link to="/events" className="group">
            <div className="flex items-center gap-2 text-xs text-stone-500 uppercase tracking-wider mb-1">
              <CalendarDays className="w-3.5 h-3.5 text-[#0B5335]" />
              <span>ইভেন্ট</span>
            </div>
            <p className="text-2xl sm:text-3xl font-bold text-stone-900 tabular-nums group-hover:text-[#0B5335] transition-colors">
              {toBnNumber(events.length)}
            </p>
          </Link>

          <Link to="/notices" className="group">
            <div className="flex items-center gap-2 text-xs text-stone-500 uppercase tracking-wider mb-1">
              <FileText className="w-3.5 h-3.5 text-[#0B5335]" />
              <span>প্রকাশিত নোটিশ</span>
            </div>
            <p className="text-2xl sm:text-3xl font-bold text-stone-900 tabular-nums group-hover:text-[#0B5335] transition-colors">
              {toBnNumber(notices.length)}
            </p>
          </Link>
        </div>
      </section>

      {/* Recent Members */}
      <section className="space-y-5">
        <div className="flex items-end justify-between gap-4 border-b border-stone-200 pb-3">
          <div>
            <p className="text-xs tracking-[0.14em] uppercase text-[#8A6D2F] font-medium">
              সদস্য আর্কাইভ
            </p>
            <h3 className="text-xl sm:text-2xl font-bold text-stone-900">
              সর্বশেষ যুক্ত হওয়া সদস্যবৃন্দ
            </h3>
          </div>
          <Link
            to="/members"
            className="text-sm font-medium text-[#0B5335] hover:underline whitespace-nowrap"
          >
            সকল সদস্য ({toBnNumber(members.length)}) →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {recentMembers.map((member) => (
            <Link
              key={member.id}
              to={`/member/${encodeURIComponent(member.id)}`}
              className="bg-white border border-stone-200 p-4 flex items-center gap-4 hover:border-[#0B5335] transition-colors group"
            >
              <MemberAvatar
                name={member.name}
                photo={member.photo}
                photoVisibility={member.photoVisibility}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-stone-500 tabular-nums">
                  সদস্য নং #{toBnNumber(member.memberNumber)}
                </p>
                <h4 className="text-base font-semibold text-stone-900 group-hover:text-[#0B5335] transition-colors truncate">
                  {member.name}
                </h4>
                <p className="text-xs text-stone-600 truncate">
                  {member.profession} · {member.area}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Notices & Events Two-Column Editorial Section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-end justify-between border-b border-stone-200 pb-3">
            <h3 className="text-xl font-bold text-stone-900">সাম্প্রতিক নোটিশ</h3>
            <Link to="/notices" className="text-sm font-medium text-[#0B5335] hover:underline">
              সব দেখুন →
            </Link>
          </div>
          <div className="bg-white border border-stone-200 divide-y divide-stone-200">
            {latestNotices.length === 0 ? (
              <p className="p-6 text-sm text-stone-500">এখনো কোনো নোটিশ প্রকাশ করা হয়নি।</p>
            ) : (
              latestNotices.map((notice) => (
                <article key={notice.id} className="p-5 space-y-1.5">
                  <p className="text-xs text-stone-500">{formatBnDate(notice.date)}</p>
                  <h4 className="text-base font-semibold text-stone-900">{notice.title}</h4>
                  <p className="text-sm text-stone-600 leading-relaxed line-clamp-2">
                    {notice.content}
                  </p>
                </article>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-end justify-between border-b border-stone-200 pb-3">
            <h3 className="text-xl font-bold text-stone-900">আসন্ন ইভেন্ট</h3>
            <Link to="/events" className="text-sm font-medium text-[#0B5335] hover:underline">
              সব দেখুন →
            </Link>
          </div>
          <div className="space-y-4">
            {latestEvents.length === 0 ? (
              <div className="bg-white border border-stone-200 p-6 text-sm text-stone-500">
                বর্তমানে কোনো ইভেন্ট নির্ধারিত নেই।
              </div>
            ) : (
              latestEvents.map((event) => (
                <article key={event.id} className="bg-white border border-stone-200 p-5 space-y-2">
                  <p className="text-xs font-medium text-[#0B5335]">
                    {formatBnDate(event.date)}
                    {event.time ? ` · ${event.time}` : ""}
                  </p>
                  <h4 className="text-base font-semibold text-stone-900">{event.title}</h4>
                  {event.location && (
                    <p className="flex items-start gap-1.5 text-xs text-stone-600">
                      <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-stone-400" />
                      <span>{event.location}</span>
                    </p>
                  )}
                  <p className="text-sm text-stone-600 leading-relaxed line-clamp-2">
                    {event.description}
                  </p>
                </article>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Committees Strip */}
      {committees.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-end justify-between border-b border-stone-200 pb-3">
            <div>
              <p className="text-xs tracking-[0.14em] uppercase text-[#8A6D2F] font-medium">
                নেতৃত্ব ও পরামর্শ
              </p>
              <h3 className="text-xl sm:text-2xl font-bold text-stone-900">কমিটি পরিষদ</h3>
            </div>
            <Link to="/committees" className="text-sm font-medium text-[#0B5335] hover:underline">
              বিস্তারিত →
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {committees.map((c) => (
              <Link
                key={c.id}
                to={`/committee/${encodeURIComponent(c.id)}`}
                className="bg-white border border-stone-200 p-5 hover:border-[#0B5335] transition-colors flex flex-col justify-between gap-4 group"
              >
                <div>
                  <p className="text-xs text-stone-500 tabular-nums mb-1">
                    মোট সদস্য: {toBnNumber(c.members.length)} জন
                  </p>
                  <h4 className="text-lg font-bold text-stone-900 group-hover:text-[#0B5335] transition-colors">
                    {c.name}
                  </h4>
                  <p className="text-sm text-stone-600 mt-1 line-clamp-2">{c.description}</p>
                </div>
                <span className="text-xs font-medium text-[#0B5335]">তালিকা দেখুন →</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
