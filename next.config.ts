import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'export',
  // The custom domain serves the site from the origin root, not /CasinProject.
  // Keep the GitHub Pages project-path prefix disabled for this deployment.
  basePath: '',
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
