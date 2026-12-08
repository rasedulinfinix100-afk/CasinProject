import type { ReactNode } from 'react';

type Props = { title: string; subtitle: string; children: ReactNode; onBack: () => void };

export default function AuthLayout({ title, subtitle, children, onBack }: Props) {
  return (
    <main className="auth-page">
      <button className="back-link" onClick={onBack}>← <span>Back to home</span></button>
      <section className="auth-card">
        <a className="brand auth-brand" href="#home" onClick={(event) => { event.preventDefault(); onBack(); }}>
          <span className="brand-mark">C</span><span>CASINO<span className="brand-dot">.</span></span>
        </a>
        <div className="auth-heading"><span className="eyebrow">WELCOME TO THE GAME</span><h1>{title}</h1><p>{subtitle}</p></div>
        {children}
        <p className="auth-legal">By continuing, you agree to play responsibly. 18+ only.</p>
      </section>
    </main>
  );
}