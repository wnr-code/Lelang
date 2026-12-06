/** Match a route exactly or on a path-segment boundary. */
export function isWithinNavPath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Only the most specific matching navigation entry is active. */
export function isActiveNavPath(
  pathname: string,
  href: string,
  candidates: readonly string[],
): boolean {
  let activeHref: string | undefined;
  for (const candidate of candidates) {
    if (
      isWithinNavPath(pathname, candidate) &&
      (!activeHref || candidate.length > activeHref.length)
    ) {
      activeHref = candidate;
    }
  }
  return activeHref === href;
}
