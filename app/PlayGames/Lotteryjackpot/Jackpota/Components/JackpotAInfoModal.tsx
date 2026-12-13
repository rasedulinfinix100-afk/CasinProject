'use client';

type Props = {
  title: string;
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
};

export default function JackpotAInfoModal({ title, open, onClose, children }: Props) {
  if (!open) return null;
  return (
    <div className="jackpot-a-overlay" role="presentation" onClick={onClose}>
      <section className="jackpot-a-modal jackpot-a-info-modal" role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
        <header><strong>{title}</strong><button onClick={onClose} aria-label="Close">×</button></header>
        <div className="jackpot-a-info-content">{children}</div>
      </section>
    </div>
  );
}
