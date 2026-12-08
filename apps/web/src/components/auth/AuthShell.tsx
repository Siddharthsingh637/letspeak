import Image from "next/image";
import Link from "next/link";
import { Brand } from "../SiteNav";

type Props = {
  children: React.ReactNode;
  imageSrc: string;
  imageAlt: string;
  quote: string;
  quoteCite: string;
};

/** Split-screen shell shared by the login and signup pages. */
export function AuthShell({ children, imageSrc, imageAlt, quote, quoteCite }: Props) {
  return (
    <div className="auth-shell">
      <div className="auth-visual">
        <Image src={imageSrc} alt={imageAlt} fill className="bg" sizes="50vw" priority />
        <div className="scrim" aria-hidden="true" />
        <Brand />
        <blockquote>
          <p>{quote}</p>
          <cite>{quoteCite}</cite>
        </blockquote>
      </div>

      <main className="auth-panel">
        <div className="auth-top">
          <Link href="/" className="auth-back">
            ← Back to home
          </Link>
        </div>
        <div className="auth-form-wrap">{children}</div>
      </main>
    </div>
  );
}
