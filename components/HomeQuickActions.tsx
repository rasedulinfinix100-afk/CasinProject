'use client';

import { useLanguage } from './LanguageProvider';
import './HomeQuickActions.css';

const announcementBn = "বন্ধুদের আমন্ত্রণ জানান এবং ছাড় উপভোগ করুন RRGD888 অন্যদের আমন্ত্রণ জানান এবং বাজি ধরার সুযোগ করে দিন—এতে আপনি পাবেন ৪টি বড় সুবিধা। আর আপনি জিতুন বা হারুন, প্রতিদিন আপনার উপার্জনের সুযোগ থাকবে।";
const announcementEn = "Invite your friends and enjoy exclusive offers at RRGD888. Give others the chance to play and unlock 4 great benefits. Whether you win or lose, you get an opportunity to earn every day.";


export default function HomeQuickActions() {
  const {t,language}=useLanguage();
  return (
    <section className="rr-home-announcement" aria-label="Referral announcement">
      <span className="rr-home-announcement-bell" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
      </span>
      <div className="rr-home-announcement-window">
        <div className="rr-home-announcement-track">
          <span>{language==="bn"?announcementBn:announcementEn}</span>
          <span aria-hidden="true">{language==="bn"?announcementBn:announcementEn}</span>
        </div>
      </div>
      <span className="rr-home-announcement-mail" aria-hidden="true">
        <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></svg>
      </span>
    </section>
  );
}
