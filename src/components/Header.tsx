import { useState } from "react";
import { Download, ShieldCheck } from "lucide-react";
import { Link } from "../lib/router";
import { isSafeHttpUrl } from "../lib/api";
import { DEFAULT_LOGO_URL } from "../data/seedData";
import type { SiteSettings } from "../types";

interface HeaderProps {
  settings: SiteSettings;
  isAdmin: boolean;
}

export function Header({ settings, isAdmin }: HeaderProps) {
  const [logoErr, setLogoErr] = useState(false);
  const logoSrc = !logoErr && settings.logoUrl ? settings.logoUrl : DEFAULT_LOGO_URL;
  const hasAppLink = isSafeHttpUrl(settings.appDownloadUrl);

  return (
    <header className="bg-white border-b border-stone-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-3.5 min-w-0 group">
          <div className="w-12 h-12 sm:w-14 sm:h-14 shrink-0 overflow-hidden bg-[#FBF9F5] border border-stone-200 flex items-center justify-center">
            <img
              src={logoSrc}
              alt="চিরকুমার সংঘ বাংলাদেশ প্রতীক"
              referrerPolicy="no-referrer"
              onError={() => setLogoErr(true)}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] tracking-[0.16em] uppercase text-[#8A6D2F] font-medium truncate">
              CHIRAKUMAR SANGHA · BANGLADESH
            </p>
            <h1 className="text-lg sm:text-2xl font-bold text-stone-900 leading-tight group-hover:text-[#0B5335] transition-colors truncate">
              চিরকুমার সংঘ বাংলাদেশ
            </h1>
          </div>
        </Link>

        <div className="flex items-center gap-2.5 shrink-0">
          {hasAppLink && (
            <a
              href={settings.appDownloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium border border-stone-300 text-stone-800 hover:border-[#0B5335] hover:text-[#0B5335] transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">অ্যান্ড্রয়েড অ্যাপ</span>
            </a>
          )}
          <Link
            to={isAdmin ? "/admin" : "/admin/login"}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap ${
              isAdmin
                ? "bg-[#0B5335] border-[#0B5335] text-white hover:bg-[#083F28]"
                : "border-stone-300 text-stone-800 hover:border-[#0B5335] hover:text-[#0B5335]"
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{isAdmin ? "ড্যাশবোর্ড" : "অ্যাডমিন"}</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
