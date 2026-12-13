"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthError, fetchMe, login } from "@/lib/auth";
import { PasswordField } from "./PasswordField";
import { TextField } from "./TextField";
import { validateEmail, validatePassword } from "./validation";

type Errors = { email?: string; password?: string };

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/dashboard";
  return raw;
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Already signed in? Go straight to destination.
  useEffect(() => {
    let cancelled = false;
    fetchMe()
      .then(() => {
        if (!cancelled) router.replace(nextPath);
      })
      .catch(() => {
        // Not signed in (or API unreachable) — show the form.
      });
    return () => {
      cancelled = true;
    };
  }, [router, nextPath]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    const next: Errors = {
      email: validateEmail(email),
      password: validatePassword(password),
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    setSubmitting(true);
    try {
      await login({ email: email.trim().toLowerCase(), password });
      router.push(nextPath);
      router.refresh();
    } catch (error) {
      if (error instanceof AuthError) {
        setErrors({
          email: error.fieldErrors.email,
          password: error.fieldErrors.password,
        });
        setFormError(
          error.status === 401
            ? "That email and password don't match our records. Check both and try again."
            : error.message,
        );
      } else {
        setFormError("Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <p className="eyebrow">Welcome back</p>
      <h1>
        Pick up the <span className="accent-word">conversation.</span>
      </h1>
      <p className="auth-intro">
        Log in to spin your next topic, meet your speaking partner and see how
        far your English has come.
      </p>

      <form className="auth-form" onSubmit={onSubmit} noValidate>
        {formError ? (
          <p className="form-alert" role="alert">
            {formError}
          </p>
        ) : null}

        <TextField
          id="email"
          label="Email"
          type="email"
          inputMode="email"
          value={email}
          onChange={(value) => {
            setEmail(value);
            if (errors.email) setErrors((e) => ({ ...e, email: undefined }));
          }}
          error={errors.email}
          autoComplete="email"
          placeholder="you@example.com"
        />
        <PasswordField
          id="password"
          label="Password"
          value={password}
          onChange={(value) => {
            setPassword(value);
            if (errors.password) setErrors((e) => ({ ...e, password: undefined }));
          }}
          error={errors.password}
          autoComplete="current-password"
          placeholder="Your password"
        />

        <p className="forgot-note">
          <span
            className="soon"
            aria-disabled="true"
            title="Password reset is not available yet"
          >
            Forgot password? (coming soon)
          </span>
        </p>

        <button
          type="submit"
          className="btn btn-primary form-submit"
          disabled={submitting}
        >
          {submitting ? (
            <>
              <span className="spinner" aria-hidden="true" /> Logging in…
            </>
          ) : (
            "Log in"
          )}
        </button>
      </form>

      <p className="auth-switch">
        New to letspeak?{" "}
        <Link
          href={
            nextPath !== "/dashboard"
              ? `/signup?next=${encodeURIComponent(nextPath)}`
              : "/signup"
          }
        >
          Create an account
        </Link>
      </p>
    </>
  );
}
