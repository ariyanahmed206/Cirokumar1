import { Link } from "../lib/router";

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="bg-white border-t border-stone-200 mt-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pb-8 border-b border-stone-200">
          <div>
            <p className="text-xs tracking-[0.14em] uppercase text-[#8A6D2F] font-medium mb-1">
              CHIRAKUMAR SANGHA
            </p>
            <h2 className="text-base font-bold text-stone-900 mb-2">
              চিরকুমার সংঘ বাংলাদেশ
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed max-w-xs">
              ভ্রাতৃত্ব, শৃঙ্খলা, আত্মউন্নয়ন ও সামাজিক কল্যাণের লক্ষ্যে নিবেদিত বাংলাদেশের একটি ঐক্যবদ্ধ কমিউনিটি সংগঠন।
            </p>
          </div>
          <div>
            <h3 className="text-xs tracking-[0.12em] uppercase text-stone-500 font-semibold mb-3">
              গুরুত্বপূর্ণ পাতা
            </h3>
            <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-sm">
              <Link to="/members" className="text-stone-700 hover:text-[#0B5335]">
                সদস্য তালিকা
              </Link>
              <Link to="/committees" className="text-stone-700 hover:text-[#0B5335]">
                কমিটি পরিষদ
              </Link>
              <Link to="/biodata" className="text-stone-700 hover:text-[#0B5335]">
                নতুন বায়োডাটা
              </Link>
              <Link to="/events" className="text-stone-700 hover:text-[#0B5335]">
                ইভেন্টসমূহ
              </Link>
              <Link to="/notices" className="text-stone-700 hover:text-[#0B5335]">
                নোটিশ বোর্ড
              </Link>
              <Link to="/donate" className="text-stone-700 hover:text-[#0B5335]">
                অনুদান
              </Link>
            </div>
          </div>
          <div>
            <h3 className="text-xs tracking-[0.12em] uppercase text-stone-500 font-semibold mb-3">
              সহায়তা ও যোগাযোগ
            </h3>
            <p className="text-sm text-stone-600 leading-relaxed mb-3">
              সদস্য তথ্য হালনাগাদ, পরামর্শ কিংবা যেকোনো প্রশ্নের জন্য সরাসরি আমাদের বার্তা পাঠান।
            </p>
            <Link
              to="/contact"
              className="inline-block text-sm font-medium text-[#0B5335] hover:underline"
            >
              যোগাযোগ ফর্ম খুলুন →
            </Link>
          </div>
        </div>
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-stone-500">
          <p>© {year} চিরকুমার সংঘ বাংলাদেশ। সর্বস্বত্ব সংরক্ষিত।</p>
          <p>সদস্যদের ব্যক্তিগত ফোন ও ইমেইল সর্বদা গোপন রাখা হয়।</p>
        </div>
      </div>
    </footer>
  );
}
