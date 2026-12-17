'use client';

import { useEffect, useState } from 'react';

declare global {
  interface Window {
    RRGD888Android?: {
      getAppMarker?: () => string;
    };
  }
}

type InstallTab = 'download' | 'install';

export default function AppDownloadModal() {
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(false);
  const [tab, setTab] = useState<InstallTab>('download');

  useEffect(() => {
    // The native bridge is a read-only marker supplied by our own Android WebView.
    // No User-Agent sniffing, storage, network request, or database access is used.
    let isInstalledApp = false;
    try {
      isInstalledApp =
        window.RRGD888Android?.getAppMarker?.() === 'RRGD888_ANDROID_APP_V1';
    } catch {
      isInstalledApp = false;
    }

    const currentPath = window.location.pathname.toLowerCase();
    const isAdminRoute = currentPath.includes('/admin/');
    const isGameRoute = currentPath.includes('/playgames/');
    const isEmbedRoute = new URLSearchParams(window.location.search).get('__game_modal_embed') === '1';
    setVisible(!isInstalledApp && !isAdminRoute && !isGameRoute && !isEmbedRoute);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready || !visible) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setVisible(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [ready, visible]);

  if (!ready || !visible) return null;

  return (
    <div className="rrgd-app-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) setVisible(false);
    }}>
      <section className="rrgd-app-modal-sheet" role="dialog" aria-modal="true" aria-labelledby="rrgd-app-modal-title">
        <button className="rrgd-app-modal-close" type="button" aria-label="Close app download window" onClick={() => setVisible(false)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
        </button>

        <div className="rrgd-app-modal-heading">
          <div className="rrgd-app-modal-brand">
            <img src="/images/rrgd888-logo.png" alt="RRGD888" />
            <h2 id="rrgd-app-modal-title">Download App</h2>
          </div>
          <p>Install the RRGD888 Android app for a smoother experience.</p>
        </div>

        <div className="rrgd-app-modal-tabs" role="tablist" aria-label="App download options">
          <button type="button" role="tab" aria-selected={tab === 'download'} className={tab === 'download' ? 'active' : ''} onClick={() => setTab('download')}>
            Download App
          </button>
          <button type="button" role="tab" aria-selected={tab === 'install'} className={tab === 'install' ? 'active' : ''} onClick={() => setTab('install')}>
            Quick Install
          </button>
        </div>

        {tab === 'download' ? (
          <div className="rrgd-app-modal-panel" role="tabpanel">
            <div className="rrgd-app-modal-app-row">
              <div className="rrgd-app-modal-app-icon"><img src="/images/rrgd888-logo.png" alt="" /></div>
              <div className="rrgd-app-modal-app-meta"><strong>RRGD888</strong><span>Android Application</span></div>
              <span className="rrgd-app-modal-android" aria-hidden="true">APK</span>
            </div>
            <button className="rrgd-app-modal-download" type="button" disabled title="Download link will be connected later">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v3h16v-3" /></svg>
              Download APK
            </button>
            <p className="rrgd-app-modal-pending">APK download link will be added here.</p>
          </div>
        ) : (
          <div className="rrgd-app-modal-panel rrgd-app-modal-instructions" role="tabpanel">
            <h3>Install Android application</h3>
            <ol>
              <li>Download the RRGD888 APK file when the download link is available.</li>
              <li>Open the downloaded APK file on your Android device.</li>
              <li>If Android asks, allow installation from this source in your device settings.</li>
              <li>Return to the APK file and complete installation.</li>
            </ol>
            <p className="rrgd-app-modal-safe-note"><span aria-hidden="true">✓</span> Only install APK files published by RRGD888.</p>
          </div>
        )}
      </section>

      <style jsx global>{`
        .rrgd-app-modal-backdrop{
          position:fixed;inset:0;z-index:2147483000;display:flex;align-items:flex-end;justify-content:center;
          padding:0;background:rgba(0,0,0,.68);backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);
          animation:rrgdModalFade .18s ease-out;
        }
        .rrgd-app-modal-sheet{
          position:relative;box-sizing:border-box;width:100%;max-width:620px;max-height:88dvh;overflow:auto;
          padding:54px 18px max(22px,env(safe-area-inset-bottom));border-radius:28px 28px 0 0;
          background:linear-gradient(180deg,#170B11 0%,#080609 100%);border:1px solid rgba(255,49,91,.34);
          border-bottom:0;color:#FFF4F5;box-shadow:0 -12px 50px rgba(0,0,0,.42);
          animation:rrgdModalSlide .28s cubic-bezier(.2,.8,.2,1);
        }
        .rrgd-app-modal-close{
          position:absolute;right:12px;top:9px;width:42px;height:42px;border:2px solid #fff;border-radius:50%;
          display:grid;place-items:center;background:rgba(0,0,0,.35);color:#fff;cursor:pointer;
        }
        .rrgd-app-modal-close svg{width:25px;height:25px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round}
        .rrgd-app-modal-heading{text-align:center;margin:0 auto 20px}
        .rrgd-app-modal-brand{display:flex;align-items:center;justify-content:center;gap:12px;min-height:48px}
        .rrgd-app-modal-brand img{width:106px;max-height:38px;object-fit:contain}
        .rrgd-app-modal-brand h2{margin:0;color:#fff;font-size:23px;line-height:1.2;font-weight:800}
        .rrgd-app-modal-heading p{margin:10px 0 0;color:#D8C9CF;font-size:13px;line-height:1.5}
        .rrgd-app-modal-tabs{display:grid;grid-template-columns:1fr 1fr;gap:5px;padding:4px;margin:0 0 16px;
          border-radius:13px;background:#211219;border:1px solid rgba(255,49,91,.2)}
        .rrgd-app-modal-tabs button{min-height:44px;border:0;border-radius:10px;background:transparent;color:#D7C8CE;
          font-size:13px;font-weight:750;cursor:pointer}
        .rrgd-app-modal-tabs button.active{background:#FFF;color:#171014;box-shadow:0 2px 12px rgba(0,0,0,.2)}
        .rrgd-app-modal-panel{min-height:190px}
        .rrgd-app-modal-app-row{display:flex;align-items:center;gap:12px;padding:12px;border-radius:15px;
          background:#160D12;border:1px solid rgba(255,49,91,.2)}
        .rrgd-app-modal-app-icon{width:54px;height:54px;flex:0 0 54px;display:grid;place-items:center;
          border-radius:12px;background:#080609;border:1px solid rgba(255,49,91,.3);overflow:hidden}
        .rrgd-app-modal-app-icon img{width:90%;height:90%;object-fit:contain}
        .rrgd-app-modal-app-meta{display:flex;flex:1;min-width:0;flex-direction:column;gap:4px}
        .rrgd-app-modal-app-meta strong{font-size:16px;color:#fff}
        .rrgd-app-modal-app-meta span{font-size:11px;color:#BDAEB4}
        .rrgd-app-modal-android{padding:5px 8px;border:1px solid rgba(255,49,91,.4);border-radius:7px;color:#FF4768;font-size:10px;font-weight:800}
        .rrgd-app-modal-download{width:100%;height:52px;margin:14px 0 0;display:flex;align-items:center;justify-content:center;gap:10px;
          border:1px solid rgba(255,130,151,.45);border-radius:13px;background:linear-gradient(100deg,#FF315B,#C9003A);
          color:#fff;font-size:15px;font-weight:800;opacity:.58;cursor:not-allowed}
        .rrgd-app-modal-download svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
        .rrgd-app-modal-pending{text-align:center;margin:9px 0 0;color:#BDAEB4;font-size:11px}
        .rrgd-app-modal-instructions{padding:12px 14px;border-radius:14px;background:#160D12;border:1px solid rgba(255,49,91,.2)}
        .rrgd-app-modal-instructions h3{margin:0 0 12px;color:#fff;font-size:15px}
        .rrgd-app-modal-instructions ol{margin:0;padding-left:20px;color:#D8C9CF;font-size:12px;line-height:1.7}
        .rrgd-app-modal-instructions li{padding-left:3px;margin:0 0 7px}
        .rrgd-app-modal-safe-note{display:flex;align-items:center;gap:8px;margin:13px 0 0;padding:10px;border-radius:9px;
          background:rgba(255,49,91,.08);color:#E8DCE1;font-size:11px}
        .rrgd-app-modal-safe-note span{width:20px;height:20px;display:grid;place-items:center;border-radius:50%;background:#FF315B;color:white;font-weight:900}
        @keyframes rrgdModalFade{from{opacity:0}to{opacity:1}}
        @keyframes rrgdModalSlide{from{transform:translateY(100%)}to{transform:translateY(0)}}
        @media(min-width:700px){.rrgd-app-modal-sheet{margin-bottom:24px;border-radius:24px;border-bottom:1px solid rgba(255,49,91,.34)}}
        @media(max-width:360px){.rrgd-app-modal-sheet{padding-left:13px;padding-right:13px}.rrgd-app-modal-brand h2{font-size:20px}.rrgd-app-modal-brand img{width:88px}}
        @media(prefers-reduced-motion:reduce){.rrgd-app-modal-backdrop,.rrgd-app-modal-sheet{animation:none}}
      `}</style>
    </div>
  );
}
