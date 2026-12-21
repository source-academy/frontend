/** Resolve a destination within the selected textbook, without changing the application URL. */
export function resolveEmbeddedTextbookLink(
  href: string,
  route: string,
  section: string,
  origin: string,
): string | undefined {
  if (typeof href !== 'string' || !href.trim()) {
    return undefined;
  }
  try {
    const url = new URL(href, `${origin}${route}/${section || 'index'}`);
    if (url.origin !== origin) {
      return undefined;
    }
    if (url.pathname === route || url.pathname === route + '/') {
      return 'index' + url.hash;
    }
    if (!url.pathname.startsWith(route + '/')) {
      return undefined;
    }
    const slug = url.pathname.slice(route.length + 1);
    if (!/^[a-zA-Z0-9_.-]+$/.test(slug)) {
      return undefined;
    }
    return slug + url.hash;
  } catch {
    return undefined;
  }
}
