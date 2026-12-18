'use client';

import { useEffect, useState } from 'react';
import { homeBannerRequest } from '../lib/homeBannerApi';
import './HomeBanner.css';

type Banner = {
  id: string;
  title: string;
  image_source: 'url' | 'local';
  image_path: string;
  alt_text: string;
  click_url: string | null;
};

export default function HomeBanner({ location = 'home' }: { location?: 'home' | 'promotion' }) {
  const [banners, setBanners] = useState<Banner[]>([]);
  const [active, setActive] = useState(0);

  useEffect(() => {
    let alive = true;
    homeBannerRequest({ action: 'public_list', display_location: location }).then(({ data }) => {
      if (alive && Array.isArray(data?.banners)) setBanners(data.banners);
    });
    return () => { alive = false; };
  }, [location]);

  useEffect(() => {
    if (banners.length < 2) return;
    const timer = window.setInterval(() => setActive((index) => (index + 1) % banners.length), 5000);
    return () => window.clearInterval(timer);
  }, [banners.length]);

  useEffect(() => {
    if (active >= banners.length) setActive(0);
  }, [active, banners.length]);

  if (!banners.length) return null;
  const banner = banners[active];
  const image = <img src={banner.image_path} alt={banner.alt_text || banner.title || (location === 'promotion' ? 'Promotion banner' : 'Home banner')} loading={active === 0 ? 'eager' : 'lazy'} />;
  return (
    <section className="home-banner" aria-label={location === 'promotion' ? "Promotion banners" : "Homepage banners"}>
      {banner.click_url ? <a className="home-banner-image" href={banner.click_url}>{image}</a> : <div className="home-banner-image">{image}</div>}
      {banners.length > 1 && <div className="home-banner-dots" aria-label="Choose banner">
        {banners.map((item, index) => <button key={item.id} type="button" aria-label={'Show banner ' + (index + 1)} aria-current={index === active ? 'true' : undefined} onClick={() => setActive(index)} />)}
      </div>}
    </section>
  );
}
