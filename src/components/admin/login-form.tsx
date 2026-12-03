"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useLang } from "../providers";

export function LoginForm({ initialError }: { initialError?: string | null }) {
  const { dict } = useLang();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(
    initialError === "not-admin" ? dict.adminNotAdmin : null
  );
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) {
        // surface the real auth error, not a silent failure
        setError(signInError.message || dict.adminInvalid);
        setBusy(false);
        return;
      }
      // Full page load (not router.push) so the freshly written
      // sb-*-auth-token cookies are guaranteed to be sent with the
      // request that Server Components + middleware read.
      window.location.assign("/admin");
    } catch (err) {
      setError(err instanceof Error ? err.message : dict.adminInvalid);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="w-full max-w-sm space-y-4">
      <h1 className="font-serif text-2xl font-semibold">{dict.adminSignIn}</h1>
      <div>
        <label className="label" htmlFor="email">{dict.adminEmail}</label>
        <input
          id="email"
          type="email"
          className="input"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
        />
      </div>
      <div>
        <label className="label" htmlFor="password">{dict.adminPassword}</label>
        <input
          id="password"
          type="password"
          className="input"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="current-password"
        />
      </div>
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      <button type="submit" className="btn btn-primary w-full" disabled={busy}>
        {busy ? dict.loading : dict.adminSignInButton}
      </button>
    </form>
  );
}
