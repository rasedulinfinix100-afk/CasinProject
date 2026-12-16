import {useLanguage} from '../LanguageProvider';
import './LevelCard.css';

// Temporary presentation value until VIP points and upgrade rules are connected.
const VIP_PROGRESS = 65;

export default function LevelCard() {
  const {t}=useLanguage();
  return (
    <section className="level-card" aria-label={t("VIP level progress")}>
      <div className="level-heading">
        <strong><span className="level-crown" aria-hidden="true">♛</span> VIP 3</strong>
        <span>{t("VIP LEVEL")}</span>
      </div>
      <div className="level-progress-meta">
        <span>{t("VIP 3")}</span>
        <strong>{VIP_PROGRESS}%</strong>
        <span>{t("VIP 4")}</span>
      </div>
      <div
        className="level-track"
        role="progressbar"
        aria-label={t("VIP progress")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={VIP_PROGRESS}
      >
        <span style={{width: `${VIP_PROGRESS}%`}} />
      </div>
      <p className="level-progress-label">{t("VIP progress details coming soon")}</p>
    </section>
  );
}
