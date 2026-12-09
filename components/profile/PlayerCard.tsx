'use client';
import Link from 'next/link';
import {useAccountState} from '../../lib/useAccountState';
import {useLanguage} from '../LanguageProvider';
import './PlayerCard.css';
export default function PlayerCard(){const account=useAccountState();const {t}=useLanguage();return <Link className="player-card player-card-link" href="/User/Account/Profiles/Submit-Details/" aria-label={t("Your Account")}><div className="player-avatar" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg></div><div className="player-identity"><strong>{account.loading?t("Loading account…"):t("Your Account")}</strong><span>{t("Game ID")}: {account.gameId??'—'}</span></div><span className="player-chevron" aria-hidden="true">›</span></Link>;}