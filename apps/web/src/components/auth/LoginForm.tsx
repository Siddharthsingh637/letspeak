"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { useEffect, useState } from "react";
import { PasswordField } from "./PasswordField";
import { TextField } from "./TextField";
import { normalizeEmail, validateEmail } from "./validation";

export function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/dashboard";
  return raw;
}

export function mapAuthError(code: string | null, subCode?: string | null): string | null {
  if (subCode === "rate_limit" || code === "RateLimit") {
    return "Too many authentication attempts. Please wait a few minutes before trying again.";
  }
  if (subCode === "google_account_only") {
    return "This email is registered with Google sign-in. Please continue with Google, then add a password in Settings if you'd like.";
  }
  if (subCode === "invalid_credentials") {
    return "Invalid email or password.";
  }
  if (!code) return null;
  switch (code) {
    case "CredentialsSignin":
      return "Invalid email or password.";
    case "OAuthAccountConflict":
      return "An account with this email already exists using email and password. Sign in with your password first, then link Google from Settings.";
    case "AccessDenied":
    case "OAuthAccountNotLinked":
      return "This email is already linked to another sign-in method. Sign in with your existing method first, then link accounts in Settings.";
    case "OAuthEmailUnverified":
      return "Your Google account must have a verified email address to sign in.";
    case "OAuthCallbackError":
    case "OAuthSignin":
    case "Configuration":
      return "Google authentication could not be completed. Please try again or use email and password.";
    default:
      return "We could not sign you in right now. Please try again.";
  }
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92a8.78 8.78 0 0 0 2.68-6.62Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.83.86-3.04.86-2.34 0-4.33-1.58-5.04-3.71H.95v2.33A9 9 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.96 10.71a5.4 5.4 0 0 1 0-3.42V4.96H.95a9 9 0 0 0 0 8.08l3.01-2.33Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A8.99 8.99 0 0 0 9 0 9 9 0 0 0 .95 4.96l3.01 2.33C4.67 5.16 6.66 3.58 9 3.58Z"
      />
    </svg>
  );
}

export function GoogleOAuthButton({
  googleEnabled,
  busy,
  submittingGoogle,
  onClick,
}: {
  googleEnabled: boolean;
  busy: boolean;
  submittingGoogle: boolean;
  onClick: () => void;
}) {
  return (
    <div className="auth-oauth-wrap">
      <button
        type="button"
        className="btn oauth-btn"
        disabled={busy || !googleEnabled}
        onClick={onClick}
        title={
          googleEnabled
            ? "Continue with Google"
            : "Google OAuth requires AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET"
        }
      >
        {submittingGoogle ? (
          <>
            <span className="spinner" aria-hidden="true" /> Connecting to Google…
          </>
        ) : (
          <>
            <GoogleMark />
            <span>Continue with Google</span>
          </>
        )}
      </button>
      {!googleEnabled ? (
        <p className="field-hint">
          Google sign-in activates once OAuth credentials are configured on the server.
        </p>
      ) : null}
    </div>
  );
}

export function LoginForm({ googleEnabled }: { googleEnabled: boolean }) {
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get("next"));
  const urlError = mapAuthError(searchParams.get("error"), searchParams.get("code"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>();
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(urlError);
  const [submitting, setSubmitting] = useState(false);
  const [submittingGoogle, setSubmittingGoogle] = useState(false);

  useEffect(() => {
    setFormError(urlError);
  }, [urlError]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const nextEmailError = validateEmail(email);
    const nextPasswordError = password ? undefined : "Please enter your password.";
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);
    if (nextEmailError || nextPasswordError) return;

    setFormError(null);
    setSubmitting(true);
    try {
      const result = await signIn("credentials", {
        email: normalizeEmail(email),
        password,
        redirect: false,
        redirectTo: nextPath,
      });
      if (!result || result.error) {
        const subCode = result && "code" in result && typeof result.code === "string"
          ? result.code
          : null;
        setFormError(mapAuthError(result?.error ?? "CredentialsSignin", subCode));
        return;
      }
      window.location.assign(result.url || nextPath);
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
      <p className="eyebrow">Welcome back</p>
      <h1>
        Pick up the <span className="accent-word">conversation.</span>
      </h1>
      <p className="auth-intro">
        Sign in with Google or your email and password to pick up your speaking practice.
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
        <span>or log in with email</span>
      </div>

      <form className="auth-form" onSubmit={(e) => void onSubmit(e)} noValidate>
        <TextField
          id="email"
          label="Email"
          type="email"
          inputMode="email"
          value={email}
          onChange={(value) => {
            setEmail(value);
            if (emailError) setEmailError(undefined);
          }}
          error={emailError}
          autoComplete="email"
          placeholder="you@example.com"
        />

        <PasswordField
          id="password"
          label="Password"
          value={password}
          onChange={(value) => {
            setPassword(value);
            if (passwordError) setPasswordError(undefined);
          }}
          error={passwordError}
          autoComplete="current-password"
          placeholder="Enter your password"
        />

        <button
          type="submit"
          className="btn btn-primary form-submit"
          disabled={busy}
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
          Get started
        </Link>
      </p>
    </>
  );
}
