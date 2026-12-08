import './LevelCard.css';

export default function LevelCard() {
  return (
    <section className="level-card" aria-label="Account level">
      <div className="level-heading"><strong>PLAYER</strong><span>LEVEL</span></div>
      <div className="level-progress-row">
        <div className="level-track"><span /></div>
        <span className="level-progress-label">Coming soon</span>
      </div>
    </section>
  );
}
