import React from "react";

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error("UI Error:", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FBF9F5] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-stone-200 p-8 text-center">
            <h1 className="text-xl font-semibold text-stone-900 mb-2">
              পাতাটি লোড করতে সমস্যা হয়েছে
            </h1>
            <p className="text-sm text-stone-600 mb-6">
              অনুগ্রহ করে পাতাটি রিলোড করুন অথবা হোম পাতায় ফিরে যান।
            </p>
            <button
              type="button"
              onClick={() => window.location.assign("/")}
              className="px-5 py-2.5 bg-[#0B5335] text-white text-sm font-medium hover:bg-[#083F28] transition-colors cursor-pointer"
            >
              হোম পাতায় যান
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
