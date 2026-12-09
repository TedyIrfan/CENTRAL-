"use client";

import { Suspense, useState, type FormEvent } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { api, ApiRequestError } from "@/lib/api-client";
import { Button, Field, Panel, inputClass } from "@/components/ui";

function safeRedirectTarget(raw: string | null): string {
  if (!raw) return "/";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/login")) return "/";
  return raw;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError(null);
    setLoading(true);
    try {
      await api("/api/auth/login", {
        method: "POST",
        body: { username, password },
      });
      const next = safeRedirectTarget(searchParams.get("next"));
      router.replace(next);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiRequestError && err.fields) {
        setErrors(err.fields);
      } else {
        setFormError(err instanceof Error ? err.message : "Gagal masuk");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center">
      <div className="w-full max-w-sm">
        <Panel className="p-6 shadow-[0_16px_40px_-20px_rgba(20,19,15,0.2)]">
          <div className="mb-5 flex flex-col items-center text-center">
            <Image
              src="/logo.png"
              alt="Central T"
              width={250}
              height={360}
              unoptimized
              priority
              className="mb-2 h-12 w-auto"
            />
            <h1 className="text-[18px] font-semibold tracking-[-0.01em] text-ink">
              Central T
            </h1>
            <p className="mt-0.5 text-[12.5px] text-ink-3">Masuk untuk mengelola data</p>
          </div>

          <form onSubmit={submit} className="space-y-3">
            <Field label="Username" error={errors.username}>
              <input
                className={inputClass}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoFocus
              />
            </Field>

            <Field label="Password" error={errors.password}>
              <input
                type="password"
                className={inputClass}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </Field>

            {formError && (
              <p className="rounded-field border border-bad/25 bg-bad-soft px-2.5 py-1.5 text-[12px] text-bad">
                {formError}
              </p>
            )}

            <Button type="submit" variant="primary" disabled={loading} className="w-full">
              {loading ? "Memeriksa…" : "Masuk"}
            </Button>
          </form>
        </Panel>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-[60vh]" />}>
      <LoginForm />
    </Suspense>
  );
}
