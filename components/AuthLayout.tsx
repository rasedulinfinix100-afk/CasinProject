import type { ReactNode } from 'react';
import Link from 'next/link';

type Props = { title: string; subtitle: string; children: ReactNode };

export default function AuthLayout({ title, subtitle, children }: Props) {
  return (
    <main className="auth-page">
      <Link className="back-link" href="/">← <span>Back to home</span></Link>
      <section className="auth-card">
        <Link className="brand auth-brand" href="/">
          <span className="brand-mark">C</span><span>CASINO<span className="brand-dot">.</span></span>
        </Link>
        <div className="auth-heading"><span className="eyebrow">WELCOME TO THE GAME</span><h1>{title}</h1><p>{subtitle}</p></div>
        {children}
        <p className="auth-legal">By continuing, you agree to play responsibly. 18+ only.</p>
      </section>
    </main>
  );
}
