'use client';

import './HomeQuickActions.css';

const announcement = "বন্ধুদের আমন্ত্রণ জানান এবং ছাড় উপভোগ করুন RRGD888 অন্যদের আমন্ত্রণ জানান এবং বাজি ধরার সুযোগ করে দিন—এতে আপনি পাবেন ৪টি বড় সুবিধা। আর আপনি জিতুন বা হারুন, প্রতিদিন আপনার উপার্জনের সুযোগ থাকবে।";

export default function HomeQuickActions() {
  return (
    <section className="rr-home-announcement" aria-label="Referral announcement">
      <div className="rr-home-announcement-track">
        <span>{announcement}</span>
        <span aria-hidden="true">{announcement}</span>
      </div>
    </section>
  );
}
