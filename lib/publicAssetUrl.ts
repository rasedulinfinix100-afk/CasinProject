const PUBLIC_BASE_PATH = '/CasinProject';

/**
 * Convert a public/ asset path into a browser URL for the GitHub Pages
 * repository deployment. Database values stay basePath-independent.
 */
export function publicAssetUrl(path: string): string {
  if (!path) return path;
  if (/^(?:https?:)?\/\//i.test(path) || /^(?:data|blob):/i.test(path)) return path;

  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (normalized === PUBLIC_BASE_PATH || normalized.startsWith(`${PUBLIC_BASE_PATH}/`)) {
    return normalized;
  }
  return `${PUBLIC_BASE_PATH}${normalized}`;
}
