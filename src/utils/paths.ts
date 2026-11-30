const normalizeBasePath = (value: string): string => {
  const path = value.replace(/\\/g, '/').replace(/\/+/g, '/').replace(/^\/+|\/+$/g, '');
  return path ? `/${path}/` : '/';
};

const basePath = normalizeBasePath(import.meta.env.BASE_URL);
const basePrefix = basePath.slice(1, -1);

export function withBase(path = ''): string {
  const suffixIndex = path.search(/[?#]/);
  const pathname = (suffixIndex === -1 ? path : path.slice(0, suffixIndex))
    .replace(/\\/g, '/')
    .replace(/\/+/g, '/');
  const suffix = suffixIndex === -1 ? '' : path.slice(suffixIndex);
  const hasTrailingSlash = pathname.endsWith('/');
  let relativePath = pathname.replace(/^\/+|\/+$/g, '');
  const basePrefixWithSlash = `${basePrefix}/`;

  while (relativePath === basePrefix || relativePath.startsWith(basePrefixWithSlash)) {
    relativePath = relativePath === basePrefix
      ? ''
      : relativePath.slice(basePrefixWithSlash.length);
  }

  return `${basePath}${relativePath}${hasTrailingSlash && relativePath ? '/' : ''}${suffix}`;
}
