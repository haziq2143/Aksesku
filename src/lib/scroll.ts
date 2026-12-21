/**
 * Scroll ke atas setelah aksi form tanpa melanggar prefers-reduced-motion.
 */
export function scrollToTopRespectingMotion(): void {
  if (typeof window === "undefined") {
    return;
  }
  const reduceMotion =
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
}
