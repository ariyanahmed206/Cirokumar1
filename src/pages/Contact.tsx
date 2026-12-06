import React, { useState } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { submitContactMessage } from "../lib/api";
import { useToast } from "../lib/toast";

export function Contact() {
  const { showToast } = useToast();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !message.trim()) {
      showToast("অনুগ্রহ করে আপনার নাম ও বার্তা লিখুন।", "error");
      return;
    }
    setSubmitting(true);
    try {
      await submitContactMessage({
        name: name.trim(),
        email: email.trim(),
        message: message.trim(),
      });
      setSent(true);
      setName("");
      setEmail("");
      setMessage("");
      showToast("আপনার বার্তা সফলভাবে পাঠানো হয়েছে।", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "বার্তা পাঠানো যায়নি।",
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
          সরাসরি বার্তা
        </p>
        <h2 className="text-2xl sm:text-3xl font-bold text-stone-900">যোগাযোগ</h2>
        <p className="text-sm text-stone-600 mt-1">
          তথ্য সংশোধন, অভিযোগ বা যেকোনো পরামর্শ সরাসরি অ্যাডমিনের কাছে পাঠান।
        </p>
      </div>

      {sent ? (
        <div className="bg-white border border-stone-200 p-8 text-center space-y-4">
          <CheckCircle2 className="w-10 h-10 text-[#0B5335] mx-auto" />
          <h3 className="text-xl font-bold text-stone-900">ধন্যবাদ!</h3>
          <p className="text-sm text-stone-600">
            আপনার বার্তাটি সংরক্ষিত হয়েছে। অ্যাডমিন টিম শীঘ্রই তা পর্যালোচনা করবেন।
          </p>
          <button
            type="button"
            onClick={() => setSent(false)}
            className="px-5 py-2.5 border border-stone-300 text-sm font-medium text-stone-800 hover:border-[#0B5335] cursor-pointer"
          >
            আরেকটি বার্তা পাঠান
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-stone-200 p-6 sm:p-8 space-y-5"
        >
          <div>
            <label className="block text-sm font-medium text-stone-800 mb-1">
              আপনার নাম <span className="text-red-700">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="আপনার পূর্ণ নাম"
              className="w-full px-3 py-2.5 border border-stone-300 text-sm focus:outline-none focus:border-[#0B5335]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-800 mb-1">
              ইমেইল (ঐচ্ছিক)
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

          <div>
            <label className="block text-sm font-medium text-stone-800 mb-1">
              বার্তা <span className="text-red-700">*</span>
            </label>
            <textarea
              rows={5}
              required
              maxLength={2500}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="আপনার বিস্তারিত বার্তা লিখুন..."
              className="w-full px-3 py-2.5 border border-stone-300 text-sm focus:outline-none focus:border-[#0B5335]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-6 py-3 bg-[#0B5335] text-white text-sm font-medium hover:bg-[#083F28] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? "পাঠানো হচ্ছে..." : "বার্তা পাঠান"}</span>
          </button>
        </form>
      )}
    </div>
  );
}
