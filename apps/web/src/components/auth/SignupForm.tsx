"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthError, fetchMe, signup } from "@/lib/auth";
import { PasswordField } from "./PasswordField";
import { TextField } from "./TextField";
import {
  validateConfirm,
  validateEmail,
  validateName,
  validatePassword,
} from "./validation";

type Errors = {
  full_name?: string;
  email?: string;
  password?: string;
  confirm_password?: string;
};

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/dashboard";
  return raw;
}

export function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get("next"));
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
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

  function runValidation(): Errors {
    return {
      full_name: validateName(fullName),
      email: validateEmail(email),
      password: validatePassword(password),
      confirm_password: validateConfirm(password, confirmPassword),
    };
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    const next = runValidation();
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    setSubmitting(true);
    try {
      await signup({
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
      });
      router.push(nextPath);
      router.refresh();
    } catch (error) {
      if (error instanceof AuthError) {
        const fieldErrors = error.fieldErrors;
        setErrors({
          full_name: fieldErrors.full_name,
          email: fieldErrors.email,
          password: fieldErrors.password,
        });
        setFormError(error.message);
      } else {
        setFormError("Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <p className="eyebrow">Create your account</p>
      <h1>
        Start <span className="accent-word">speaking</span> today.
      </h1>
      <p className="auth-intro">
        Your first conversation is one topic spin away. Create an account to
        choose your interests and meet your first speaking partner.
      </p>

      <form className="auth-form" onSubmit={onSubmit} noValidate>
        {formError ? (
          <p className="form-alert" role="alert">
            {formError}
          </p>
        ) : null}

        <TextField
          id="full_name"
          label="Full name"
          value={fullName}
          onChange={(value) => {
            setFullName(value);
            if (errors.full_name) setErrors((e) => ({ ...e, full_name: undefined }));
          }}
          error={errors.full_name}
          autoComplete="name"
          placeholder="Your name"
        />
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
          hint="At least 8 characters."
          autoComplete="new-password"
          placeholder="Create a password"
        />
        <PasswordField
          id="confirm_password"
          label="Confirm password"
          value={confirmPassword}
          onChange={(value) => {
            setConfirmPassword(value);
            if (errors.confirm_password)
              setErrors((e) => ({ ...e, confirm_password: undefined }));
          }}
          error={errors.confirm_password}
          autoComplete="new-password"
          placeholder="Repeat your password"
        />

        <button
          type="submit"
          className="btn btn-primary form-submit"
          disabled={submitting}
        >
          {submitting ? (
            <>
              <span className="spinner" aria-hidden="true" /> Creating your
              account…
            </>
          ) : (
            "Create account"
          )}
        </button>
      </form>

      <p className="auth-switch">
        Already have an account?{" "}
        <Link
          href={
            nextPath !== "/dashboard"
              ? `/login?next=${encodeURIComponent(nextPath)}`
              : "/login"
          }
        >
          Log in
        </Link>
      </p>
    </>
  );
}
