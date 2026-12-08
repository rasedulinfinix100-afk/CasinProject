import Link from 'next/link';
import SiteHeader from './SiteHeader';

const games = [
  { icon: '◉', name: 'Wheel', detail: 'Spin into the action', tone: 'green' },
  { icon: '♠', name: 'Cards', detail: 'Play every hand smart', tone: 'gold' },
  { icon: '✦', name: 'Originals', detail: 'Discover something new', tone: 'teal' },
];

export default function LandingPage() {
  return (
    <main id="home" className="landing-page">
      <SiteHeader />
      <section className="hero content-width">
        <div className="hero-copy">
          <div className="eyebrow"><span className="live-dot" /> THE NEXT LEVEL OF PLAY</div>
          <h1>Play bold.<br /><span>Play your way.</span></h1>
          <p className="hero-description">A fresh gaming experience built around you. Explore the games, enjoy the moment, and make every play count.</p>
          <div className="hero-actions">
            <Link className="button button-primary button-large" href="/User/Account/signup">Create account <span aria-hidden="true">↗</span></Link>
            <Link className="button button-ghost button-large" href="/User/Account/login">I already have an account</Link>
          </div>
          <div className="trust-line"><span>●</span> Secure account experience <i /> Simple, clear gameplay</div>
        </div>
        <div className="hero-art" aria-label="Decorative casino game illustration">
          <div className="orbit orbit-one" /><div className="orbit orbit-two" />
          <div className="coin coin-back">✦</div>
          <div className="feature-token"><span className="token-crown">♛</span><strong>YOUR<br />NEXT<br /><em>WIN</em></strong><small>STARTS HERE</small></div>
          <div className="coin coin-front">C</div>
          <div className="spark spark-one">✧</div><div className="spark spark-two">✦</div>
        </div>
      </section>
      <section className="games-section content-width">
        <div className="section-heading"><div><span className="eyebrow">FIND YOUR GAME</span><h2>One place. More ways to play.</h2></div><span className="coming-label">MORE GAMES COMING</span></div>
        <div className="game-grid">{games.map((game) => <article className="game-card" key={game.name}>
          <div className={`game-icon ${game.tone}`}>{game.icon}</div>
          <div><h3>{game.name}</h3><p>{game.detail}</p></div><span className="card-arrow">↗</span>
        </article>)}</div>
      </section>
      <footer className="site-footer content-width"><span>© 2026 CASINO</span><span>Play responsibly. 18+ only.</span></footer>
    </main>
  );
}
