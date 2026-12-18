"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { useEffect, useState } from "react";
import { GoogleOAuthButton, mapAuthError, safeNextPath } from "./LoginForm";
import { PasswordField } from "./PasswordField";
import { TextField } from "./TextField";
import {
  normalizeEmail,
  validateConfirm,
  validateEmail,
  validateName,
  validatePassword,
} from "./validation";

export function SignupForm({ googleEnabled }: { googleEnabled: boolean }) {
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get("next"));
  const urlError = mapAuthError(searchParams.get("error"), searchParams.get("code"));

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<{
    fullName?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(urlError);
  const [submitting, setSubmitting] = useState(false);
  const [submittingGoogle, setSubmittingGoogle] = useState(false);

  useEffect(() => {
    setFormError(urlError);
  }, [urlError]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const nextErrors = {
      fullName: validateName(fullName),
      email: validateEmail(email),
      password: validatePassword(password, email),
      confirmPassword: validateConfirm(password, confirmPassword),
    };
    setErrors(nextErrors);
    if (
      nextErrors.fullName ||
      nextErrors.email ||
      nextErrors.password ||
      nextErrors.confirmPassword
    ) {
      return;
    }

    const normalizedEmail = normalizeEmail(email);
    setFormError(null);
    setSubmitting(true);
    try {
      const signupRes = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        credentials: "include",
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: normalizedEmail,
          password,
        }),
      });
      const signupData = (await signupRes.json().catch(() => null)) as { detail?: unknown } | null;
      if (!signupRes.ok) {
        const message =
          signupData && typeof signupData.detail === "string"
            ? signupData.detail
            : "Could not create your account right now. Please try again.";
        setFormError(message);
        return;
      }

      const signInResult = await signIn("credentials", {
        email: normalizedEmail,
        password,
        redirect: false,
        redirectTo: nextPath === "/dashboard" ? "/onboarding" : nextPath,
      });
      if (!signInResult || signInResult.error) {
        setFormError(
          "Your account was created, but automatic sign-in failed. Please log in with your email and password.",
        );
        return;
      }
      window.location.assign(signInResult.url || "/onboarding");
    } catch {
      setFormError("Cannot reach the authentication server right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function onGoogleSignIn() {
    if (!googleEnabled || submitting || submittingGoogle) return;
    setFormError(null);
    setSubmittingGoogle(true);
    try {
      await signIn("google", { redirectTo: nextPath });
    } catch {
      setFormError("Could not start Google sign-in. Please try again.");
      setSubmittingGoogle(false);
    }
  }

  const busy = submitting || submittingGoogle;

  return (
    <>
      <p className="eyebrow">Create your account</p>
      <h1>
        Start <span className="accent-word">speaking</span> today.
      </h1>
      <p className="auth-intro">
        Create your account with Google or your email and password to choose your interests and
        meet your speaking partner.
      </p>

      {formError ? (
        <p className="form-alert" role="alert">
          {formError}
        </p>
      ) : null}

      <GoogleOAuthButton
        googleEnabled={googleEnabled}
        busy={busy}
        submittingGoogle={submittingGoogle}
        onClick={() => void onGoogleSignIn()}
      />

      <div className="auth-divider" aria-hidden="true">
        <span>or sign up with email</span>
      </div>

      <form className="auth-form" onSubmit={(e) => void onSubmit(e)} noValidate>
        <TextField
          id="full-name"
          label="Full name"
          type="text"
          value={fullName}
          onChange={(value) => {
            setFullName(value);
            if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: undefined }));
          }}
          error={errors.fullName}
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
            if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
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
            if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
          }}
          error={errors.password}
          hint="At least 8 characters"
          autoComplete="new-password"
          placeholder="Create a password"
        />

        <PasswordField
          id="confirm-password"
          label="Confirm password"
          value={confirmPassword}
          onChange={(value) => {
            setConfirmPassword(value);
            if (errors.confirmPassword) {
              setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
            }
          }}
          error={errors.confirmPassword}
          autoComplete="new-password"
          placeholder="Repeat your password"
        />

        <button
          type="submit"
          className="btn btn-primary form-submit"
          disabled={busy}
        >
          {submitting ? (
            <>
              <span className="spinner" aria-hidden="true" /> Creating account…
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
