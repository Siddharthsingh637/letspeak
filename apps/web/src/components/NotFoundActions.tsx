"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";

export function NotFoundActions() {
  const { status } = useSession();

  return (
    <div className="status-actions">
      {status === "authenticated" ? (
        <Link href="/dashboard" className="btn btn-primary">
          Return to dashboard
        </Link>
      ) : null}
      <Link
        href="/"
        className={status === "authenticated" ? "btn btn-ghost" : "btn btn-primary"}
      >
        Return home
      </Link>
    </div>
  );
}
