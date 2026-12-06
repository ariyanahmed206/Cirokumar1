import React, { useState } from "react";
import { Upload, CheckCircle2 } from "lucide-react";
import { compressImageDataUrl, submitMember, toBnNumber, uploadImage } from "../lib/api";
import { useToast } from "../lib/toast";
import { Link } from "../lib/router";
import type { Member, PhotoVisibility } from "../types";

interface BiodataProps {
  onMemberCreated: (member: Member) => void;
}

export function Biodata({ onMemberCreated }: BiodataProps) {
  const { showToast } = useToast();
  const [name, setName] = useState("");
  const [age, setAge] = useState("22");
  const [profession, setProfession] = useState("");
  const [area, setArea] = useState("");
  const [education, setEducation] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [hobbies, setHobbies] = useState("");
  const [about, setAbout] = useState("");
  const [photo, setPhoto] = useState("");
  const [photoVisibility, setPhotoVisibility] = useState<PhotoVisibility>("show");
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [createdMember, setCreatedMember] = useState<Member | null>(null);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const compressed = await compressImageDataUrl(file, 44_000);
      const url = await uploadImage(compressed);
      setPhoto(url);
      showToast("ছবি সফলভাবে প্রস্তুত হয়েছে।", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "ছবি আপলোড করা যায়নি।",
        "error"
      );
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAge = Number(age);
    if (!name.trim() || name.trim().length < 2) {
      showToast("আপনার পূর্ণ নাম লিখুন।", "error");
      return;
    }
    if (!Number.isFinite(numericAge) || numericAge < 14 || numericAge > 100) {
      showToast("বয়স ১৪ থেকে ১০০ বছরের মধ্যে হতে হবে।", "error");
      return;
    }
    if (!profession.trim() || !area.trim()) {
      showToast("পেশা ও এলাকা অবশ্যই পূরণ করুন।", "error");
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitMember({
        name: name.trim(),
        age: Math.round(numericAge),
        profession: profession.trim(),
        area: area.trim(),
        education: education.trim(),
        phone: phone.trim(),
        email: email.trim(),
        hobbies: hobbies.trim(),
        about: about.trim(),
        photo,
        photoVisibility,
      });
      setCreatedMember(created);
      onMemberCreated(created);
      showToast("আপনার বায়োডাটা সফলভাবে নিবন্ধিত হয়েছে!", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "নিবন্ধন ব্যর্থ হয়েছে।",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (createdMember) {
    return (
      <div className="max-w-xl mx-auto bg-white border border-stone-200 p-8 sm:p-10 text-center space-y-5">
        <CheckCircle2 className="w-12 h-12 text-[#0B5335] mx-auto" />
        <h2 className="text-2xl font-bold text-stone-900">নিবন্ধন সম্পন্ন হয়েছে</h2>
        <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
          স্বাগতম, <span className="font-semibold text-stone-900">{createdMember.name}</span>! আপনার সদস্য নম্বর{" "}
          <span className="font-bold text-[#0B5335] tabular-nums">
            #{toBnNumber(createdMember.memberNumber)}
          </span>
          ।
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            to={`/member/${encodeURIComponent(createdMember.id)}`}
            className="px-5 py-2.5 bg-[#0B5335] text-white text-sm font-medium hover:bg-[#083F28]"
          >
            প্রোফাইল দেখুন
          </Link>
          <button
            type="button"
            onClick={() => {
              setCreatedMember(null);
              setName("");
              setAge("22");
              setProfession("");
              setArea("");
              setEducation("");
              setPhone("");
              setEmail("");
              setHobbies("");
              setAbout("");
              setPhoto("");
              setPhotoVisibility("show");
            }}
            className="px-5 py-2.5 border border-stone-300 text-stone-800 text-sm font-medium hover:border-[#0B5335] cursor-pointer"
          >
            আরেকটি বায়োডাটা দিন
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="border-b border-stone-200 pb-4">
        <p className="text-xs tracking-[0.14em] uppercase text-[#8A6D2F] font-medium">
          সদস্য নিবন্ধন ফর্ম
        </p>
        <h2 className="text-2xl sm:text-3xl font-bold text-stone-900">
          নতুন বায়োডাটা জমা দিন
        </h2>
        <p className="text-sm text-stone-600 mt-1">
          আপনার ফোন নম্বর ও ইমেইল সাধারণ দর্শকদের কাছে কখনোই প্রকাশ করা হবে না।
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-stone-200 p-6 sm:p-8 space-y-6"
      >
        {/* Photo upload */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 pb-6 border-b border-stone-200">
          <div className="w-24 h-24 bg-stone-100 border border-stone-200 flex items-center justify-center overflow-hidden shrink-0">
            {photo ? (
              <img
                src={photo}
                alt="প্রিভিউ"
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <span className="text-xs text-stone-400">ছবি নেই</span>
            )}
          </div>
          <div className="space-y-2 flex-1">
            <label className="inline-flex items-center gap-2 px-4 py-2 border border-stone-300 text-sm font-medium text-stone-800 hover:border-[#0B5335] hover:text-[#0B5335] cursor-pointer transition-colors">
              <Upload className="w-4 h-4" />
              <span>{uploading ? "প্রক্রিয়াকরণ হচ্ছে..." : "ছবি আপলোড করুন"}</span>
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                disabled={uploading}
                className="hidden"
              />
            </label>
            {photo && (
              <button
                type="button"
                onClick={() => setPhoto("")}
                className="ml-3 text-xs text-red-700 hover:underline cursor-pointer"
              >
                ছবি সরান
              </button>
            )}
            <p className="text-xs text-stone-500">
              যেকোনো ছবি আপলোড করলে স্বয়ংক্রিয়ভাবে কমপ্রেস হয়ে সংরক্ষিত হবে।
            </p>
            <div className="flex items-center gap-4 pt-1 text-sm">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="photoVisibility"
                  checked={photoVisibility === "show"}
                  onChange={() => setPhotoVisibility("show")}
                  className="accent-[#0B5335]"
                />
                <span>ছবি দেখান</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="photoVisibility"
                  checked={photoVisibility === "hide"}
                  onChange={() => setPhotoVisibility("hide")}
                  className="accent-[#0B5335]"
                />
                <span>ছবি গোপন রাখুন</span>
              </label>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-stone-800 mb-1">
              পূর্ণ নাম <span className="text-red-700">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="যেমন: মোঃ আরিয়ান আহমেদ"
              className="w-full px-3 py-2.5 border border-stone-300 text-sm focus:outline-none focus:border-[#0B5335]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-800 mb-1">
              বয়স (১৪–১০০) <span className="text-red-700">*</span>
            </label>
            <input
              type="number"
              required
              min={14}
              max={100}
              value={age}
              onChange={(e) => setAge(e.target.value)}
              className="w-full px-3 py-2.5 border border-stone-300 text-sm focus:outline-none focus:border-[#0B5335]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-800 mb-1">
              পেশা <span className="text-red-700">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={profession}
              onChange={(e) => setProfession(e.target.value)}
              placeholder="যেমন: ছাত্র / ব্যবসায়ী / চাকরিজীবী"
              className="w-full px-3 py-2.5 border border-stone-300 text-sm focus:outline-none focus:border-[#0B5335]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-800 mb-1">
              এলাকা / জেলা <span className="text-red-700">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="যেমন: সিরাজগঞ্জ / ঢাকা"
              className="w-full px-3 py-2.5 border border-stone-300 text-sm focus:outline-none focus:border-[#0B5335]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-800 mb-1">
              শিক্ষাগত যোগ্যতা
            </label>
            <input
              type="text"
              maxLength={160}
              value={education}
              onChange={(e) => setEducation(e.target.value)}
              placeholder="যেমন: উচ্চ মাধ্যমিক / স্নাতক"
              className="w-full px-3 py-2.5 border border-stone-300 text-sm focus:outline-none focus:border-[#0B5335]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-800 mb-1">
              শখ
            </label>
            <input
              type="text"
              maxLength={300}
              value={hobbies}
              onChange={(e) => setHobbies(e.target.value)}
              placeholder="যেমন: ভ্রমণ, বই পড়া, ক্রিকেট"
              className="w-full px-3 py-2.5 border border-stone-300 text-sm focus:outline-none focus:border-[#0B5335]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-800 mb-1">
              মোবাইল নম্বর (গোপন থাকবে)
            </label>
            <input
              type="tel"
              maxLength={40}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="01XXXXXXXXX"
              className="w-full px-3 py-2.5 border border-stone-300 text-sm focus:outline-none focus:border-[#0B5335]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-800 mb-1">
              ইমেইল (গোপন থাকবে)
            </label>
            <input
              type="email"
              maxLength={120}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full px-3 py-2.5 border border-stone-300 text-sm focus:outline-none focus:border-[#0B5335]"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-800 mb-1">
            নিজের সম্পর্কে কিছু লিখুন
          </label>
          <textarea
            rows={4}
            maxLength={1000}
            value={about}
            onChange={(e) => setAbout(e.target.value)}
            placeholder="সংগঠনে যুক্ত হওয়ার অনুভূতি বা নিজের সম্পর্কে সংক্ষেপে লিখুন..."
            className="w-full px-3 py-2.5 border border-stone-300 text-sm focus:outline-none focus:border-[#0B5335]"
          />
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={submitting || uploading}
            className="px-6 py-3 bg-[#0B5335] text-white text-sm font-medium hover:bg-[#083F28] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting ? "জমা দেওয়া হচ্ছে..." : "বায়োডাটা জমা দিন"}
          </button>
        </div>
      </form>
    </div>
  );
}
