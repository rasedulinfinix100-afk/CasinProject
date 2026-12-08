type Props = { onLogin: () => void; onSignup: () => void };

export default function SiteHeader({ onLogin, onSignup }: Props) {
  return (
    <header className="site-header">
      <a className="brand" href="#home" aria-label="Casino home">
        <span className="brand-mark">C</span><span>CASINO<span className="brand-dot">.</span></span>
      </a>
      <nav className="header-actions">
        <button className="button button-ghost button-small" onClick={onLogin}>Log in</button>
        <button className="button button-primary button-small" onClick={onSignup}>Sign up</button>
      </nav>
    </header>
  );
}