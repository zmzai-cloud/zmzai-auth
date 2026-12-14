export function safeNext(next: string | undefined | null) {
  if (!next || /[\\\u0000-\u001f]/.test(next)) return "/";
  if (next.startsWith("/") && !next.startsWith("//")) return next;
  try {
    const url = new URL(next);
    if (
      url.protocol === "https:" &&
      !url.port &&
      !url.username &&
      !url.password &&
      (url.hostname === "zmzai.cloud" || url.hostname.endsWith(".zmzai.cloud"))
    )
      return url.href;
  } catch {}
  return "/";
}
