import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'export',
  basePath: '/CasinProject',
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
