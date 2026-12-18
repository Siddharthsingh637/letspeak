import type { Metadata } from "next";
import { AuthSessionProvider } from "@/components/auth/AuthSessionProvider";
import { NotFoundActions } from "@/components/NotFoundActions";
import { Brand } from "@/components/SiteNav";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <AuthSessionProvider>
      <div className="status-page">
        <header className="status-header">
          <div className="container status-header-inner">
            <Brand href="/" />
          </div>
        </header>

        <main className="status-main">
          <div className="container status-card">
            <p className="eyebrow">404 — Page not found</p>
            <h1 className="display-2">
              This path leads off the <span className="accent-word">map.</span>
            </h1>
            <p className="status-copy">
              The page you requested does not exist or may have moved. Head back to
              the home page or return to your speaking workspace.
            </p>
            <NotFoundActions />
          </div>
        </main>
      </div>
    </AuthSessionProvider>
  );
}
