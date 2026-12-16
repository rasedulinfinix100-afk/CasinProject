"use client";
export default function LimboGameBottomBar(p: {
  onSettingsClick:()=>void; onStatsClick:()=>void; onFairnessClick:()=>void; onHistoryClick:()=>void;
}) {
  return <nav className="limbo-tools-bar" aria-label="Game tools">
    <button onClick={p.onSettingsClick} aria-label="Settings"><span>⚙</span></button>
    <button onClick={p.onHistoryClick} aria-label="Bet history"><span>★</span></button>
    <button onClick={p.onStatsClick} aria-label="Statistics"><span>ϟ</span></button>
    <button onClick={p.onFairnessClick} aria-label="Fairness"><span>∿</span></button>
  </nav>;
}
