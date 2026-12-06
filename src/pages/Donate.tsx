import React, { useState } from "react";
import { CheckCircle2, HeartHandshake } from "lucide-react";
import { submitDonation } from "../lib/api";
import { useToast } from "../lib/toast";
import type { DonationMethod } from "../types";

const METHODS: DonationMethod[] = ["বিকাশ", "নগদ", "রকেট"];

export function Donate() {
  const { showToast } = useToast();
  const [donorName, setDonorName] = useState("");
  const [phone, setPhone] = useState("");
  const [method, setMethod] = useState<DonationMethod>("বিকাশ");
  const [amount, setAmount] = useState("");
  const [transactionId, setTransactionId] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!donorName.trim() || !phone.trim() || !transactionId.trim()) {
      showToast("নাম, ফোন নম্বর এবং ট্রানজেকশন আইডি আবশ্যক।", "error");
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount < 10) {
      showToast("সঠিক অনুদানের পরিমাণ (সর্বনিম্ন ১০ টাকা) লিখুন।", "error");
      return;
    }
    setSubmitting(true);
    try {
      await submitDonation({
        donorName: donorName.trim(),
        phone: phone.trim(),
        method,
        amount: Math.round(numericAmount),
        transactionId: transactionId.trim(),
        note: note.trim(),
      });
      setDone(true);
      setDonorName("");
      setPhone("");
      setAmount("");
      setTransactionId("");
      setNote("");
      showToast("অনুদানের তথ্য সফলভাবে জমা হয়েছে।", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "জমা দেওয়া যায়নি।",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="border-b border-stone-200 pb-4">
        <p className="text-xs tracking-[0.14em] uppercase text-[#8A6D2F] font-medium">
          সামাজিক কল্যাণ তহবিল
        </p>
        <h2 className="text-2xl sm:text-3xl font-bold text-stone-900">অনুদান</h2>
        <p className="text-sm text-stone-600 mt-1">
          বিকাশ, নগদ বা রকেটের মাধ্যমে অনুদান পাঠিয়ে নিচের ফর্মে ট্রানজেকশন তথ্য জমা দিন। অ্যাডমিন যাচাই করে নিশ্চিত করবেন।
        </p>
      </div>

      {done ? (
        <div className="bg-white border border-stone-200 p-8 text-center space-y-4">
          <CheckCircle2 className="w-10 h-10 text-[#0B5335] mx-auto" />
          <h3 className="text-xl font-bold text-stone-900">আন্তরিক ধন্যবাদ!</h3>
          <p className="text-sm text-stone-600">
            আপনার অনুদানের তথ্য জমা হয়েছে এবং যাচাইয়ের জন্য অপেক্ষমাণ রয়েছে।
          </p>
          <button
            type="button"
            onClick={() => setDone(false)}
            className="px-5 py-2.5 border border-stone-300 text-sm font-medium text-stone-800 hover:border-[#0B5335] cursor-pointer"
          >
            আরেকটি অনুদান জমা দিন
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-stone-200 p-6 sm:p-8 space-y-5"
        >
          <div>
            <span className="block text-sm font-medium text-stone-800 mb-2">
              মাধ্যম নির্বাচন করুন <span className="text-red-700">*</span>
            </span>
            <div className="grid grid-cols-3 gap-3">
              {METHODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethod(m)}
                  className={`py-2.5 text-sm font-semibold border transition-colors cursor-pointer ${
                    method === m
                      ? "bg-[#0B5335] border-[#0B5335] text-white"
                      : "bg-white border-stone-300 text-stone-800 hover:border-[#0B5335]"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-stone-800 mb-1">
                দাতার নাম <span className="text-red-700">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={donorName}
                onChange={(e) => setDonorName(e.target.value)}
                placeholder="আপনার নাম"
                className="w-full px-3 py-2.5 border border-stone-300 text-sm focus:outline-none focus:border-[#0B5335]"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-800 mb-1">
                প্রেরক মোবাইল নম্বর <span className="text-red-700">*</span>
              </label>
              <input
                type="tel"
                required
                maxLength={40}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full px-3 py-2.5 border border-stone-300 text-sm focus:outline-none focus:border-[#0B5335]"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-800 mb-1">
                পরিমাণ (টাকা) <span className="text-red-700">*</span>
              </label>
              <input
                type="number"
                required
                min={10}
                max={10000000}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="৫০০"
                className="w-full px-3 py-2.5 border border-stone-300 text-sm focus:outline-none focus:border-[#0B5335]"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-800 mb-1">
                ট্রানজেকশন আইডি (TrxID) <span className="text-red-700">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={transactionId}
                onChange={(e) => setTransactionId(e.target.value)}
                placeholder="যেমন: 9K7A2BCD12"
                className="w-full px-3 py-2.5 border border-stone-300 text-sm focus:outline-none focus:border-[#0B5335]"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-800 mb-1">
              মন্তব্য (ঐচ্ছিক)
            </label>
            <textarea
              rows={3}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="কোনো বিশেষ উদ্দেশ্য বা মন্তব্য থাকলে লিখুন..."
              className="w-full px-3 py-2.5 border border-stone-300 text-sm focus:outline-none focus:border-[#0B5335]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-6 py-3 bg-[#0B5335] text-white text-sm font-medium hover:bg-[#083F28] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <HeartHandshake className="w-4 h-4" />
            <span>{submitting ? "জমা দেওয়া হচ্ছে..." : "অনুদানের তথ্য জমা দিন"}</span>
          </button>
        </form>
      )}
    </div>
  );
}
