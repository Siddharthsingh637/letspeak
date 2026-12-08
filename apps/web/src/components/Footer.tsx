import Link from "next/link";
import { Brand } from "./SiteNav";

const PRODUCT_LINKS = [
  { label: "Home", href: "/#home" },
  { label: "How It Works", href: "/#how-it-works" },
  { label: "Features", href: "/#features" },
  { label: "Why Let'sSpeak", href: "/#why" },
  { label: "FAQ", href: "/#faq" },
] as const;

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <Brand />
            <p>
              A social English-speaking practice platform. Discover your
              interests, spin a topic, meet a compatible speaker — and talk.
            </p>
          </div>

          <nav className="footer-col" aria-label="Product">
            <h3>Product</h3>
            <ul>
              {PRODUCT_LINKS.map((link) => (
                <li key={link.href}>
                  <Link href={link.href}>{link.label}</Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav className="footer-col" aria-label="Company">
            <h3>Company</h3>
            <ul>
              <li>
                <Link href="/#why">About</Link>
              </li>
              <li>
                <a href="mailto:hello@letspeak.app">Contact</a>
              </li>
              <li>
                <Link href="/signup">Get Started</Link>
              </li>
              <li>
                <Link href="/login">Log In</Link>
              </li>
            </ul>
          </nav>

          <div className="footer-col">
            <h3>Legal</h3>
            <ul>
              <li>
                <span className="soon" aria-disabled="true" title="Not yet available">
                  Privacy Policy <small>(coming soon)</small>
                </span>
              </li>
              <li>
                <span className="soon" aria-disabled="true" title="Not yet available">
                  Terms of Service <small>(coming soon)</small>
                </span>
              </li>
            </ul>
          </div>
        </div>

        <div className="footer-base">
          <span>© {new Date().getFullYear()} Let&rsquo;sSpeak. All rights reserved.</span>
          <span>Speak more. Think faster. Become fluent.</span>
        </div>
      </div>
    </footer>
  );
}
