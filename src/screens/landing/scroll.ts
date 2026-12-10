import { useLenis } from 'lenis/react'
import { useReducedMotion } from 'motion/react'

/** Share the landing page's easing for section links and scroll-driven steps. */
export function useLandingScroll() {
  const lenis = useLenis()
  const reducedMotion = useReducedMotion()
  return (target: number | HTMLElement | null, offset = 0) => {
    if (target === null) return
    const top = (typeof target === 'number' ? target : target.getBoundingClientRect().top + window.scrollY) + offset
    if (lenis && !reducedMotion) {
      lenis.scrollTo(top)
      return
    }
    window.scrollTo({ top, behavior: reducedMotion ? 'instant' : 'smooth' })
  }
}
