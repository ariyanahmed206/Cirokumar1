import { useState } from "react";
import { EyeOff } from "lucide-react";
import type { PhotoVisibility } from "../types";

interface MemberAvatarProps {
  name: string;
  photo?: string;
  photoVisibility?: PhotoVisibility;
  size?: "sm" | "md" | "lg" | "xl";
  forceShow?: boolean;
  className?: string;
}

const SIZE_MAP: Record<NonNullable<MemberAvatarProps["size"]>, string> = {
  sm: "w-10 h-10 text-sm",
  md: "w-14 h-14 text-lg",
  lg: "w-20 h-20 text-2xl",
  xl: "w-32 h-32 text-4xl",
};

function getInitial(name: string): string {
  const clean = (name || "").replace(/^(মোঃ|মো\.|মোহাম্মদ|শ্রী|ড\.|Md\.?)\s*/i, "").trim();
  const ch = (clean || name || "স").trim().charAt(0);
  return ch.toUpperCase();
}

export function MemberAvatar({
  name,
  photo,
  photoVisibility = "show",
  size = "md",
  forceShow = false,
  className = "",
}: MemberAvatarProps) {
  const [failed, setFailed] = useState(false);
  const isHidden = photoVisibility === "hide" && !forceShow;
  const shouldRenderImg = Boolean(photo) && !failed && !isHidden;

  return (
    <div
      className={`relative shrink-0 overflow-hidden bg-stone-100 border border-stone-200 flex items-center justify-center select-none ${SIZE_MAP[size]} ${className}`}
    >
      {shouldRenderImg ? (
        <img
          src={photo}
          alt={name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center bg-[#EEF4F0] text-[#0B5335] font-semibold">
          {isHidden ? (
            <EyeOff className={size === "xl" ? "w-7 h-7 opacity-70" : "w-4 h-4 opacity-70"} />
          ) : (
            <span>{getInitial(name)}</span>
          )}
        </div>
      )}
    </div>
  );
}
