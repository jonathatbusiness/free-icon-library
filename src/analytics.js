export function trackEvent(name, params = {}) {
  if (!import.meta.env.PROD) return
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return
  window.gtag('event', name, params)
}
