"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { Icon } from "@/components/icon";
import { Toast, type ToastState } from "@/components/toast";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { firstAllowedAdminRoute } from "@/lib/admin-landing";
import type { Profile } from "@/lib/supabase/types";

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next");
  const message = searchParams.get("message");
  const supabase = createSupabaseBrowserClient();
  const [loading, setLoading] = useState(false);
  const [loadingText, setLoadingText] = useState("Signing in...");
  const [toast, setToast] = useState<ToastState>(
    message ? { type: "info", message: statusMessage(message) } : null,
  );
  const [form, setForm] = useState({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const clearToast = useCallback(() => setToast(null), []);

  function updateField(name: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [name]: value }));
  }

  // Returns true when the user is being sent to a new page, so the loading
  // indicator stays on until that page opens.
  async function routeAfterAuth(userId: string): Promise<boolean> {
    setLoadingText("Checking your account...");
    const { data } = await supabase.from("profiles").select("role,status").eq("id", userId).single();
    let profile = data as Pick<Profile, "role" | "status"> | null;

    if (profile?.role === "student" && profile.status === "approved") {
      const { error } = await supabase.rpc("record_student_activity", {
        p_event_type: "page_view", p_path: "/login", p_active_seconds: 0,
      });
      const { data: checkedProfile } = await supabase.from("profiles").select("role,status").eq("id", userId).single();
      if (error || !checkedProfile) {
        await supabase.auth.signOut();
        setToast({ type: "error", message: "Unable to verify account access. Please try again." });
        return false;
      }
      profile = checkedProfile as Pick<Profile, "role" | "status">;
    }

    if (!profile) {
      setToast({ type: "info", message: "Profile is being created. Try again after a moment." });
      return false;
    }

    if (profile.status !== "approved") {
      // Password authentication can succeed before the profile access check.
      // Clear that session so a deactivated student is never left signed in.
      await supabase.auth.signOut();
      setToast({ type: "info", message: statusMessage(profile.status) });
      return false;
    }

    setLoadingText("Opening your dashboard...");

    if (next) {
      router.push(next);
      router.refresh();
      return true;
    }

    if (profile.role === "teacher") {
      // Teachers usually get a single module instead of the dashboard, so send
      // them straight to the first page they can actually open.
      const { data: permissions } = await supabase
        .from("user_permissions")
        .select("permission_key")
        .eq("user_id", userId)
        .eq("enabled", true);
      const landing = firstAllowedAdminRoute((permissions ?? []).map((row) => row.permission_key));
      router.push(landing ?? "/admin");
      router.refresh();
      return true;
    }

    router.push(profile.role === "admin" ? "/admin" : "/student");
    router.refresh();
    return true;
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const email = form.email.trim().toLowerCase();

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setToast({ type: "error", message: "Use a valid email address. Make sure it matches the email you applied with." });
      return;
    }

    if (form.password.length < 6) {
      setToast({ type: "error", message: "Password must be at least 6 characters long." });
      return;
    }

    if (loading) return;
    setLoadingText("Signing in...");
    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password: form.password });

      if (error) {
        setToast({ type: "error", message: error.message });
        setLoading(false);
        return;
      }

      const navigating = data.user ? await routeAfterAuth(data.user.id) : false;
      // Keep the button locked while the next page loads.
      if (!navigating) setLoading(false);
    } catch {
      setToast({ type: "error", message: "Network error. Check your internet connection and try again." });
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[var(--wc-bg)] text-on-surface px-5 py-8 md:px-margin-page relative overflow-hidden flex items-center justify-center">
      <style>{`body { background-color: var(--wc-bg) !important; }`}</style>
      {/* Background radial glow */}
      <div className="absolute inset-0 z-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(6,43,127,0.4),transparent)] pointer-events-none"></div>

      <Toast toast={toast} onClear={clearToast} />

      <div className="relative z-10 w-full max-w-6xl grid items-center gap-8 lg:grid-cols-[0.95fr_1.05fr]">
        <section className="p-8 md:p-10">
          <Link href="/" className="inline-flex items-center gap-2 text-[var(--wc-on-surface-variant)] hover:text-[var(--wc-secondary)] transition-colors">
            <Icon name="arrow_back" className="text-lg" /> Back to landing page
          </Link>
          <div className="mt-16 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--wc-secondary)] to-[var(--wc-primary)] p-[2px] shadow-[0_0_30px_rgba(var(--landing-accent-rgb),0.3)]">
              <div className="flex h-full w-full items-center justify-center rounded-[14px] bg-[var(--wc-bg)]">
                <Icon name="lock_open" className="text-3xl text-[var(--wc-secondary)]" />
              </div>
            </div>
          </div>
          <p className="mt-10 text-xs font-bold uppercase tracking-[0.3em] text-[var(--wc-secondary)]">WeConnect Innovation</p>
          <h1 className="mt-3 text-4xl sm:text-5xl font-black leading-tight text-on-surface">WeConnect Portal</h1>
          <p className="mt-5 text-lg leading-relaxed text-[var(--wc-on-surface-variant)]">Access your complete portal, reserve a seat, view tasks, track your progress, and build your freelancer portfolio.</p>
        </section>

        <section className="rounded-3xl border border-[var(--wc-outline-variant)] bg-[var(--wc-surface-lowest)]/60 p-6 shadow-[0_0_50px_rgba(0,0,0,0.5)] backdrop-blur-xl md:p-10">
          <form onSubmit={submit} className="space-y-6">
            <div className="rounded-2xl border border-[var(--wc-outline-variant)] bg-[var(--wc-surface-low)] p-5">
              <p className="text-sm font-black text-[var(--wc-secondary)]">Student / Freelancer Login Process</p>
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-[var(--wc-on-surface-variant)]">
                <li>Apply on the landing page (Select Freelancer course if applicable).</li>
                <li>Wait for admin to approve your application.</li>
                <li>Log in right here using your email and password.</li>
              </ol>
            </div>

            <label className="block">
              <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-[var(--wc-on-surface-variant)]">Email</span>
              <input disabled={loading} value={form.email} onChange={(event) => updateField("email", event.target.value)} className="w-full rounded-xl border border-[var(--wc-outline-variant)] bg-black/20 px-5 py-4 text-on-surface placeholder-[#5B6B88] focus:border-[var(--wc-secondary)] focus:outline-none focus:ring-1 focus:ring-[var(--wc-secondary)] transition-all" type="email" autoComplete="email" placeholder="you@example.com" required />
            </label>

            <label className="block">
              <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-[var(--wc-on-surface-variant)]">Password</span>
              <div className="relative">
                <input
                  value={form.password}
                  onChange={(event) => updateField("password", event.target.value)}
                  disabled={loading}
                  className="w-full rounded-xl border border-[var(--wc-outline-variant)] bg-black/20 px-5 py-4 text-on-surface placeholder-[#5B6B88] focus:border-[var(--wc-secondary)] focus:outline-none focus:ring-1 focus:ring-[var(--wc-secondary)] transition-all pr-12"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  minLength={6}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--wc-on-surface-variant)] hover:text-[var(--wc-secondary)] transition-colors"
                  tabIndex={-1}
                >
                  <Icon name={showPassword ? "visibility_off" : "visibility"} className="text-xl" />
                </button>
              </div>
            </label>

            <button type="submit" disabled={loading} aria-busy={loading} className="flex w-full items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-[var(--wc-secondary)] to-[var(--wc-brand-accent)] py-4 text-sm font-black text-on-primary shadow-[0_0_20px_rgba(var(--landing-accent-rgb),0.3)] transition-all hover:scale-[1.02] hover:shadow-[0_0_30px_rgba(var(--landing-accent-rgb),0.5)] disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:scale-100">
              {loading ? (
                <>
                  <span className="h-5 w-5 animate-spin rounded-full border-[3px] border-current border-t-transparent" aria-hidden="true" />
                  <span>{loadingText.toUpperCase()}</span>
                </>
              ) : (
                "SIGN IN"
              )}
            </button>

            {loading && (
              <p role="status" aria-live="polite" className="-mt-3 text-center text-xs text-[var(--wc-on-surface-variant)]">
                Please wait, this can take a few seconds. Don&apos;t press the button again.
              </p>
            )}

            <div className="rounded-2xl border border-[var(--wc-secondary)]/40 bg-[var(--wc-secondary)]/10 p-4 text-center">
              <p className="text-sm text-[var(--wc-on-surface-variant)]">
                Don&apos;t have an account? Apply first and choose your login password.
              </p>
              <Link
                href={next?.includes('talent-portfolio') ? '/apply?course=501c4f6d-c3db-4ca4-985e-518d5fb6ff29' : '/apply'}
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--wc-secondary)] bg-[var(--wc-surface-lowest)] px-5 py-3 text-sm font-black text-[var(--wc-secondary)] transition-all hover:bg-[var(--wc-secondary)] hover:text-on-primary"
              >
                <Icon name="send" className="text-lg" /> APPLY NOW
              </Link>
            </div>

          </form>
        </section>
      </div>
    </main>
  );
}

function statusMessage(status: string) {
  if (status === "session_expired") return "Your session expired. Sign in again to continue.";
  if (status === "pending" || status === "profile_pending") return "Your profile is pending admin approval.";
  if (status === "rejected") return "Your account is inactive or your application was rejected. Accounts become inactive after 1 month without portal activity. Contact admin to activate your account.";
  return "Continue after your account status is approved.";
}
