import Link from 'next/link';
import {useLanguage} from '../LanguageProvider';
import './ProfileTopBar.css';
export default function ProfileTopBar(){const {t}=useLanguage();return <header className="profile-topbar"><Link href="/" className="profile-back" aria-label={t("Back to home")}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></Link><h1>{t("Profile")}</h1><span className="profile-topbar-spacer"/></header>;}