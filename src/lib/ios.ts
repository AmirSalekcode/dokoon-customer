/** iPhone/iPad/iPod, or iPadOS that reports itself as a Mac but has touch. */
export const isAppleTouch = (userAgent: string, maxTouchPoints: number) =>
  /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 0);

/** Safari zooms into fields with text under 16px; styles read `html.ios` (src/styles/derived-tokens.css). */
export function markIos(
  root: HTMLElement = document.documentElement,
  userAgent = navigator.userAgent,
  maxTouchPoints = navigator.maxTouchPoints,
) {
  if (isAppleTouch(userAgent, maxTouchPoints)) root.classList.add('ios');
}
