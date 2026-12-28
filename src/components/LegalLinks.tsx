import { ArrowUpRight } from 'lucide-react'

export const profileUrl = 'https://github.com/Mike-Rp'
export const securityPolicyUrl = 'https://github.com/Mike-Rp/Devug/security/policy'

export const legalLinks = [
  { label: 'Privacy', path: '/privacy' },
  { label: 'Terms', path: '/terms' },
  { label: 'Security', path: '/security' },
] as const

export function CreatorCredit() {
  return (
    <p className="text-[13px] text-label2">
      Made by{' '}
      <a href={profileUrl} target="_blank" rel="noopener noreferrer"
        className="inline-flex items-center gap-1 font-medium text-label hover:underline underline-offset-4">
        Mikhail Respicio <ArrowUpRight aria-hidden size={14} />
      </a>
    </p>
  )
}

export function AuthLegalLinks() {
  return (
    <p className="mt-6 text-[12px] leading-relaxed text-label2">
      By continuing, you agree to the{' '}
      <a href="/terms" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-label">Terms</a>.
      {' '}Read our <a href="/privacy" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-label">Privacy Policy</a>.
    </p>
  )
}
