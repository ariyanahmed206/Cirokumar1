import React, { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Eye, EyeOff, Lock, ShieldCheck } from "lucide-react";
import { bootstrapAdmin, fetchAdminStatus, loginAdmin } from "../lib/api";
import { useRouter } from "../lib/router";
import { useToast } from "../lib/toast";
import type { AdminRole } from "../types";

interface AdminLoginProps {
  onSuccess: (username: string, role: AdminRole) => void;
}

export function AdminLogin({ onSuccess }: AdminLoginProps) {
  const { navigate } = useRouter();
  const { showToast } = useToast();
  const [checking, setChecking] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [hasEnvAdmin, setHasEnvAdmin] = useState(false);
  const [ephemeral, setEphemeral] = useState(false);
  const [sheetsAuthError, setSheetsAuthError] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showResetHelp, setShowResetHelp] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    fetchAdminStatus()
      .then((status) => {
        if (!active) return;
        if (status.authenticated && status.username) {
          onSuccess(status.username, status.role || "admin");
          navigate("/admin", true);
          return;
        }
        setNeedsSetup(status.needsSetup);
        setHasEnvAdmin(Boolean(status.hasEnvAdmin));
        setEphemeral(Boolean(status.ephemeral));
        setSheetsAuthError(Boolean(status.sheetsAuthError));
      })
      .catch(() => {
        if (active) setNeedsSetup(false);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [navigate, onSuccess]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      showToast("ইউজারনেম এবং পাসওয়ার্ড দিন।", "error");
      return;
    }
    if (needsSetup) {
      if (password.length < 6) {
        showToast("পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।", "error");
        return;
      }
      if (password !== confirmPassword) {
        showToast("পাসওয়ার্ড দুটি মেলেনি।", "error");
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = needsSetup
        ? await bootstrapAdmin(username.trim(), password)
        : await loginAdmin(username.trim(), password);
      onSuccess(res.username, res.role || "admin");
      showToast(
        needsSetup
          ? "প্রথম অ্যাডমিন অ্যাকাউন্ট তৈরি ও লগইন সম্পন্ন হয়েছে।"
          : res.role === "moderator"
          ? "মডারেটর লগইন সফল হয়েছে।"
          : "অ্যাডমিন লগইন সফল হয়েছে।",
        "success"
      );
      navigate("/admin", true);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "লগইন ব্যর্থ হয়েছে।",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (checking) {
    return (
      <div className="max-w-md mx-auto bg-white border border-stone-200 p-8 text-center text-sm text-stone-500">
        যাচাই করা হচ্ছে...
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto space-y-5">
      {sheetsAuthError && (
        <div className="bg-red-50 border border-red-300 p-4 text-xs text-red-950 space-y-1.5 leading-relaxed">
          <p className="font-semibold">Google Sheet সিক্রেট কী মেলেনি (Unauthorized)</p>
          <p>
            আপনার Apps Script-এ{" "}
            <code className="px-1 bg-white border border-red-200">API_SECRET</code> সেট করা আছে, কিন্তু সার্ভারে{" "}
            <code className="px-1 bg-white border border-red-200">GOOGLE_SHEET_SECRET</code> দেওয়া নেই বা মিলছে না।{" "}
            Environment Variables-এ সঠিক{" "}
            <code className="px-1 bg-white border border-red-200">GOOGLE_SHEET_SECRET</code> বসিয়ে Redeploy করুন (অথবা Apps Script থেকে{" "}
            <code className="px-1 bg-white border border-red-200">API_SECRET</code> মুছে Save করুন)।
          </p>
        </div>
      )}

      {ephemeral && (
        <div className="bg-amber-50 border border-amber-300 p-4 text-xs text-amber-950 space-y-1.5 leading-relaxed">
          <p className="font-semibold">স্থায়ী ডাটাবেইজ এখনো যুক্ত করা হয়নি</p>
          <p>
            Vercel-এ ডাটাবেইজ ছাড়া অ্যাডমিন অ্যাকাউন্ট ও সেশন রিসেট হয়ে যায়। স্থায়ীভাবে লগইন ও ডাটা সেভ রাখতে Vercel-এর{" "}
            <span className="font-medium">Environment Variables</span>-এ{" "}
            <code className="px-1 bg-white border border-amber-200">GOOGLE_SHEET_URL</code> অথবা{" "}
            <code className="px-1 bg-white border border-amber-200">DATABASE_URL</code> (Neon) যুক্ত করে{" "}
            <span className="font-medium">Redeploy</span> করুন।
            {!hasEnvAdmin && (
              <>
                {" "}ডাটাবেইজের আগে টেস্ট করতে{" "}
                <code className="px-1 bg-white border border-amber-200">ADMIN_USERNAME</code> ও{" "}
                <code className="px-1 bg-white border border-amber-200">ADMIN_PASSWORD</code> যোগ করে Redeploy করুন।
              </>
            )}
          </p>
        </div>
      )}

      <div className="bg-white border border-stone-200 p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5 text-center border-b border-stone-200 pb-5">
          <div className="w-11 h-11 mx-auto bg-[#EEF4F0] text-[#0B5335] flex items-center justify-center mb-2">
            {needsSetup ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <h2 className="text-2xl font-bold text-stone-900">
            {needsSetup ? "অ্যাডমিন অ্যাকাউন্ট সেটআপ" : "অ্যাডমিন লগইন"}
          </h2>
          <p className="text-xs text-stone-500 leading-relaxed">
            {needsSetup
              ? "এখনো কোনো অ্যাডমিন অ্যাকাউন্ট তৈরি হয়নি। আপনার পছন্দের ইউজারনেম ও শক্তিশালী পাসওয়ার্ড দিয়ে প্রথম অ্যাকাউন্ট তৈরি করুন।"
              : hasEnvAdmin
              ? "এই সার্ভারে আগে থেকেই Environment Variables (ADMIN_USERNAME ও ADMIN_PASSWORD) সেট করা আছে। সেই তথ্য দিয়ে লগইন করুন।"
              : "চিরকুমার সংঘ বাংলাদেশ পরিচালনা প্যানেলে প্রবেশ করুন।"}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-stone-800 mb-1">
              ইউজারনেম
            </label>
            <input
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="যেমন: Nazmul"
              className="w-full px-3 py-2.5 border border-stone-300 text-sm focus:outline-none focus:border-[#0B5335]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-800 mb-1">
              পাসওয়ার্ড
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                autoComplete={needsSetup ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-3 pr-10 py-2.5 border border-stone-300 text-sm focus:outline-none focus:border-[#0B5335]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                aria-label={showPassword ? "পাসওয়ার্ড লুকান" : "পাসওয়ার্ড দেখুন"}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {needsSetup && (
            <div>
              <label className="block text-sm font-medium text-stone-800 mb-1">
                পাসওয়ার্ড নিশ্চিত করুন
              </label>
              <input
                type={showPassword ? "text" : "password"}
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2.5 border border-stone-300 text-sm focus:outline-none focus:border-[#0B5335]"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 bg-[#0B5335] text-white text-sm font-semibold hover:bg-[#083F28] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting
              ? "অপেক্ষা করুন..."
              : needsSetup
              ? "অ্যাডমিন তৈরি করুন"
              : "লগইন করুন"}
          </button>
        </form>

        {!needsSetup && (
          <div className="pt-4 border-t border-stone-200">
            <button
              type="button"
              onClick={() => setShowResetHelp((prev) => !prev)}
              className="w-full flex items-center justify-between text-xs font-medium text-stone-600 hover:text-[#0B5335] cursor-pointer"
            >
              <span>পাসওয়ার্ড ভুলে গেছেন?</span>
              {showResetHelp ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
            {showResetHelp && (
              <div className="mt-3 p-3.5 bg-[#FBF9F5] border border-stone-200 text-xs text-stone-700 space-y-1.5 leading-relaxed">
                <p className="font-semibold text-stone-900">
                  Vercel থেকে পাসওয়ার্ড রিসেট করার নিয়ম:
                </p>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>Vercel Dashboard → আপনার প্রোজেক্ট → Settings → Environment Variables এ যান।</li>
                  <li>
                    <code className="px-1 bg-white border border-stone-200">ADMIN_USERNAME</code>{" "}
                    (ঐচ্ছিক, ডিফল্ট Nazmul) এবং{" "}
                    <code className="px-1 bg-white border border-stone-200">ADMIN_PASSWORD</code>{" "}
                    (কমপক্ষে ৬ অক্ষর) সেট করুন।
                  </li>
                  <li>প্রোজেক্টটি Redeploy করে নতুন পাসওয়ার্ড দিয়ে লগইন করুন।</li>
                </ol>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
