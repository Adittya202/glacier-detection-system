"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface AdminLoginPageProps {
  nextPath?: string;
  authConfigured: boolean;
}

export default function AdminLoginPage({
  nextPath = "/",
  authConfigured,
}: AdminLoginPageProps) {
  const router = useRouter();
  const [adminId, setAdminId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!adminId.trim() || !password) {
      setErrorMsg("Please enter both Admin ID and Password.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminId: adminId.trim(),
          password,
          next: nextPath,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        redirectTo?: string;
      };

      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || `Sign-in failed (HTTP ${res.status}).`);
        setSubmitting(false);
        return;
      }

      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("gmews-auth-changed"));
      }
      router.push(data.redirectTo || "/");
      router.refresh();
    } catch {
      setErrorMsg("Unable to reach authentication service. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#070b13] text-slate-200 flex flex-col items-center justify-center p-4">
      {/* Subtle tactical backdrop glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[560px] h-[320px] rounded-full bg-sky-500/10 blur-3xl" />
      </div>

      <div className="relative w-full max-w-md rounded-2xl bg-slate-900/90 border border-slate-800 shadow-2xl backdrop-blur-xl p-6 sm:p-8 space-y-6">
        {/* Header Branding */}
        <div className="flex flex-col items-center text-center space-y-2.5">
          <div className="w-12 h-12 rounded-xl overflow-hidden flex items-center justify-center bg-sky-950/50 border border-sky-500/35 shadow-inner">
            <Image
              src="/images/glacier-logo.png"
              alt="GMEWS Logo"
              width={36}
              height={36}
              className="w-9 h-9 object-contain"
              priority
            />
          </div>
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2">
              <h1 className="font-heading font-bold text-xl text-white tracking-tight">
                GMEWS Mission Control
              </h1>
              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                v2.8 EO
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Glacier Monitoring &amp; Early Warning System • Team Poco
            </p>
          </div>
        </div>

        {/* Missing server env warning */}
        {!authConfigured && (
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs text-amber-200 space-y-1">
            <div className="font-mono font-semibold text-amber-300 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px]">warning</span>
              <span>Admin Credentials Not Configured</span>
            </div>
            <p className="text-[11px] text-amber-200/85 leading-relaxed">
              Set <code className="font-mono text-white">ADMIN_ID</code> and{" "}
              <code className="font-mono text-white">ADMIN_PASSWORD</code> in{" "}
              <code className="font-mono text-white">.env.local</code> (or Vercel Environment Variables) and restart/redeploy to enable sign-in.
            </p>
          </div>
        )}

        {/* Redirect notice when coming from a protected workspace */}
        {nextPath && nextPath !== "/" && (
          <div className="px-3 py-2 rounded-lg bg-slate-950/80 border border-slate-800 text-[11px] font-mono text-sky-300 text-center">
            Sign in required to access <span className="text-white">{nextPath}</span>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="adminId"
              className="block text-xs font-mono uppercase tracking-wider text-slate-300"
            >
              Admin ID
            </label>
            <div className="relative">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-slate-500">
                badge
              </span>
              <input
                id="adminId"
                name="adminId"
                type="text"
                autoComplete="username"
                required
                value={adminId}
                onChange={(e) => setAdminId(e.target.value)}
                placeholder="Enter Admin ID"
                className="w-full h-10 pl-10 pr-3 rounded-lg bg-slate-950 border border-slate-800 focus:border-sky-500 focus:ring-1 focus:ring-sky-500/40 text-sm text-white placeholder:text-slate-600 outline-none transition-colors"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="password"
              className="block text-xs font-mono uppercase tracking-wider text-slate-300"
            >
              Password
            </label>
            <div className="relative">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-slate-500">
                lock
              </span>
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter Password"
                className="w-full h-10 pl-10 pr-10 rounded-lg bg-slate-950 border border-slate-800 focus:border-sky-500 focus:ring-1 focus:ring-sky-500/40 text-sm text-white placeholder:text-slate-600 outline-none transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white transition-colors"
                aria-label={showPassword ? "Hide password" : "Show password"}
                title={showPassword ? "Hide password" : "Show password"}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {showPassword ? "visibility_off" : "visibility"}
                </span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 font-mono"
            >
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !authConfigured}
            className="w-full h-10 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-lg cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">login</span>
            <span>{submitting ? "Signing In..." : "Sign In to Mission Control"}</span>
          </button>
        </form>

        {/* Public Judges / Docs Escape Link */}
        <div className="pt-4 border-t border-slate-800/80 flex flex-col items-center gap-2 text-center">
          <Link
            href="/docs"
            className="text-xs font-mono text-sky-400 hover:text-sky-300 inline-flex items-center gap-1 transition-colors"
          >
            <span>Public Competition Docs &amp; Pitch (/docs)</span>
            <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
          </Link>
          <span className="text-[10px] font-mono text-slate-500">
            Session protected via HttpOnly HMAC-SHA256 cookie
          </span>
        </div>
      </div>
    </div>
  );
}
