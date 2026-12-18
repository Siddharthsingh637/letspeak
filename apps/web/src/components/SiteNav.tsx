"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

const LINKS = [
  { label: "Home", href: "/#home" },
  { label: "How It Works", href: "/#how-it-works" },
  { label: "Features", href: "/#features" },
  { label: "Why Let'sSpeak", href: "/#why" },
  { label: "FAQ", href: "/#faq" },
] as const;

export function BrandMark({
  compact = false,
  decorative = false,
  priority = false,
}: {
  compact?: boolean;
  decorative?: boolean;
  priority?: boolean;
}) {
  return (
    <span
      className={compact ? "brand-logo is-compact" : "brand-logo"}
      aria-hidden={decorative || undefined}
    >
      <Image
        src="/Logo.png"
        alt={decorative ? "" : "letspeak"}
        width={2688}
        height={1512}
        sizes={compact ? "68px" : "84px"}
        priority={priority}
        className="brand-logo-img"
      />
    </span>
  );
}

export function Brand({ href = "/#home" }: { href?: string }) {
  return (
    <Link href={href} className="brand" aria-label="Let'sSpeak home">
      <BrandMark decorative priority />
    </Link>
  );
}

export function SiteNav() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const mq = window.matchMedia("(min-width: 1061px)");
    const onBreakpoint = () => {
      if (mq.matches) setOpen(false);
    };
    if (mq.matches) setOpen(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    mq.addEventListener("change", onBreakpoint);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      mq.removeEventListener("change", onBreakpoint);
    };
  }, [open]);

  return (
    <header className={`site-nav${open ? " is-scrolled" : ""}`}>
      <div className="container nav-inner">
        <Brand />
        <nav className="nav-links" aria-label="Primary">
          {LINKS.map((link) => (
            <a key={link.href} href={link.href}>
              {link.label}
            </a>
          ))}
        </nav>
        <div className="nav-actions">
          <Link href="/login" className="nav-login">
            Log In
          </Link>
          <Link href="/signup" className="btn btn-primary btn-small">
            Get Started
          </Link>
        </div>
        <button
          type="button"
          className="nav-toggle"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((value) => !value)}
        >
          <svg width="20" height="14" viewBox="0 0 20 14" aria-hidden="true">
            <path
              d={open ? "M2 2l16 10M18 2L2 12" : "M1 2h18M1 7h18M1 12h18"}
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
      {open ? (
        <nav id="mobile-nav" className="nav-panel" aria-label="Mobile">
          <ul className="nav-panel-links">
            {LINKS.map((link) => (
              <li key={link.href}>
                <a href={link.href} onClick={() => setOpen(false)}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="nav-panel-ctas">
            <Link
              href="/login"
              className="btn btn-ghost"
              onClick={() => setOpen(false)}
            >
              Log In
            </Link>
            <Link
              href="/signup"
              className="btn btn-primary"
              onClick={() => setOpen(false)}
            >
              Get Started
            </Link>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
