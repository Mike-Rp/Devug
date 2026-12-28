import { useEffect, type ReactNode } from 'react'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import { CreatorCredit, legalLinks, profileUrl, securityPolicyUrl } from '../components/LegalLinks'
import { DrawnMark } from './landing/icons'

type LegalLink = (typeof legalLinks)[number]
type Document = {
  title: string
  summary: string
  sections: [string, ReactNode][]
}

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="text-white underline decoration-white/35 underline-offset-4 hover:decoration-white"
      href={href} target="_blank" rel="noopener noreferrer">
      {children}<ArrowUpRight className="ml-0.5 inline-block" size={14} aria-hidden />
    </a>
  )
}

const contact = <ExternalLink href={profileUrl}>Mikhail Respicio on GitHub</ExternalLink>
const documents: Record<LegalLink['path'], Document> = {
  '/privacy': {
    title: 'Privacy Policy',
    summary: 'How Devug uses your account, project content, and connected services.',
    sections: [
      ['Requesting access', <>The request form prepares a draft in your email app. When you send it, Mikhail receives your name, reply email, and description of how you plan to use Devug to review your request and reply. Leave out passwords, private code, and confidential project details.</>],
      ['Your account', <>Mikhail Respicio operates Devug. When you sign in, Devug uses your email address, account ID, and linked GitHub identity to authenticate you and check project access. Your profile can include a name, username, developer role, and photo.</>],
      ['What teammates can see', <>Devug stores the work you add, including tasks, comments, attachments, plans, prompts, and daily updates. Project members can see shared work, your profile, and your online presence. Check a prompt’s visibility before saving it. The workspace owner manages membership and has access to all projects.</>],
      ['GitHub automation', <>When a project connects a repository, Devug can read repository files to generate diagrams and receive commit and deployment details. On default-branch pushes, Devug matches commit authors to project members. A task ID can link a commit, a closing instruction can mark a task done, and commit summaries can appear in the author’s daily update.</>],
      ['Services and browser storage', <>Vercel hosts the site. Supabase handles sign-in, data storage, uploaded files, and live updates. GitHub handles GitHub sign-in and repository connections. Google Fonts serves fonts. For deployment previews, Devug sends the public site URL to WordPress.com’s screenshot service. These services may process technical details such as IP addresses and request times. Devug uses browser storage to maintain sessions, resume invitations, and remember preferences.</>],
      ['How long data stays', <>Project content stays available while the project exists unless someone deletes it. Removing a member revokes access but can leave their contributions in place. When the owner deletes a project, Devug keeps a deletion record and member notifications. Providers may retain logs or backups according to their own policies.</>],
      ['Your choices and requests', <>Edit your profile in Settings. To request access, correction, a copy, or deletion of personal data, or to object to processing, contact your project owner or request a private conversation with {contact}. We may need to verify your identity. Keep personal details out of public issues. You can also read the <ExternalLink href="https://privacy.gov.ph/the-right-to-be-informed/">National Privacy Commission’s guidance</ExternalLink>.</>],
    ],
  },
  '/terms': {
    title: 'Terms of Use',
    summary: 'These terms apply when you use Devug to plan, track, and share work with your team.',
    sections: [
      ['Using Devug', <>By using Devug, you agree to these terms. Use your own account and only access projects and repositories you have permission to use. Keep sign-in details private and share invitations only with intended recipients.</>],
      ['Your work', <>You keep your rights to the content you contribute. You give Devug permission to store, process, and display that content to provide the service, including sharing it with the people you authorize. Only upload material you have permission to share.</>],
      ['Working with a team', <>Project owners can manage membership, connect repositories, and permanently delete projects. Other members can change shared work. Keep separate copies of important files and review project access before sharing sensitive material.</>],
      ['Responsible use', <>Do not bypass access controls, interfere with the service, distribute harmful files, impersonate others, or use Devug for unlawful activity. Access may be restricted to protect users or investigate misuse.</>],
      ['Connected services', <>Only authorize integrations you are allowed to manage. GitHub activity may update tasks and daily reports automatically. Review automated changes before relying on them. External services have their own terms and may change or become unavailable.</>],
      ['Availability and changes', <>Devug may change, experience interruptions, or contain errors. Continuous availability and recovery of lost content are not guaranteed. Updates to these terms will appear on this page with a revised date. For questions, contact {contact}.</>],
    ],
  },
  '/security': {
    title: 'Security',
    summary: 'How Devug protects project access and how to report a security concern safely.',
    sections: [
      ['Report a security issue', <>Start with the <ExternalLink href={securityPolicyUrl}>Devug security policy</ExternalLink>. If GitHub offers <ExternalLink href="https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/report-privately">private vulnerability reporting</ExternalLink>, use it. Otherwise, ask {contact} for a private channel. Never post the details in a public issue.</>],
      ['What to include', <>Privately describe the affected page, what you expected, what happened, and who could be affected. Use sample data and redact screenshots. Leave out passwords, tokens, invitation codes, and private project content. Stop if you encounter another team’s data.</>],
      ['Accounts and project access', <>Supabase handles authentication. Server-side membership checks and database policies restrict project access. Invite codes have expiration and usage limits. The owner can revoke a code or remove a member.</>],
      ['Files and integrations', <>Project attachments use private storage with access checks. Devug validates supported uploads and limits file sizes. GitHub automation checks webhook signatures before processing events. Review repository permissions when authorizing sync.</>],
      ['If you suspect unauthorized access', <>Tell the project owner promptly. Revoke exposed invitations, review project membership, and change compromised passwords or revoke tokens at the service that issued them. Deleting a message or file does not invalidate a leaked credential.</>],
    ],
  },
}

export default function LegalPage({ current }: { current: LegalLink }) {
  const page = documents[current.path]
  useEffect(() => {
    document.title = page.title + ' · Devug'
    const url = new URL(current.path, document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href || window.location.origin)
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', url.href)
    document.querySelector('meta[property="og:url"]')?.setAttribute('content', url.href)
    document.querySelectorAll('meta[name="description"],meta[property="og:description"],meta[name="twitter:description"]')
      .forEach(tag => tag.setAttribute('content', page.summary))
    document.querySelectorAll('meta[property="og:title"],meta[name="twitter:title"]')
      .forEach(tag => tag.setAttribute('content', document.title))
  }, [current.path, page])

  return (
    <div className="min-h-dvh bg-black text-label">
      <header className="border-b border-white/[0.08]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5 sm:px-8">
          <a href="/" className="flex items-center gap-2.5 font-semibold" aria-label="Devug home"><DrawnMark /> Devug</a>
          <a href="/" className="flex items-center gap-2 text-sm text-label2 hover:text-label"><ArrowLeft size={15} aria-hidden />Back to Devug</a>
        </div>
      </header>
      <main className="mx-auto grid max-w-5xl gap-8 px-5 py-8 sm:px-8 md:grid-cols-[160px_1fr] md:gap-16 md:py-16">
        <nav aria-label="Legal" className="flex gap-1 self-start md:sticky md:top-8 md:flex-col">
          {legalLinks.map(link => (
            <a key={link.path} href={link.path} aria-current={link.path === current.path ? 'page' : undefined}
              className="rounded-lg px-3 py-2.5 text-sm font-medium text-label2 hover:text-label aria-[current=page]:bg-white/10 aria-[current=page]:text-label">
              {link.label}
            </a>
          ))}
        </nav>
        <article className="min-w-0 max-w-[680px]">
          <p className="font-mono text-[11px] tracking-[0.08em] text-label2 uppercase">Updated <time dateTime="2026-12-29">December 29, 2026</time></p>
          <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">{page.title}</h1>
          <p className="mt-4 mb-9 text-lg leading-relaxed text-label2">{page.summary}</p>
          {page.sections.map(([heading, body]) => (
            <section key={heading} className="border-t border-white/[0.08] py-7">
              <h2 className="text-xl font-semibold tracking-tight">{heading}</h2>
              <p className="mt-2 text-[15px] leading-7 text-white/75">{body}</p>
            </section>
          ))}
          <footer className="border-t border-white/[0.08] pt-6"><CreatorCredit /></footer>
        </article>
      </main>
    </div>
  )
}
