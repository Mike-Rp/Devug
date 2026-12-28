import { PROJECT_COLOR_PRESETS } from './lib/project-colors'
export type Role = 'Owner' | 'Admin' | 'Member'
export type TaskType = 'Feature' | 'Bug' | 'Change' | 'Improvement'
export type Status = 'To Do' | 'In Progress' | 'Review' | 'Done'
export type Priority = 'Urgent' | 'High' | 'Medium' | 'Low'
export type Severity = 'Critical' | 'High' | 'Medium' | 'Low'
export const SEVERITIES: Severity[] = ['Critical', 'High', 'Medium', 'Low']

export interface Member {
  id: string
  name: string
  first: string
  handle: string
  role: Role
  joined: string
  color: string
  online: boolean
  avatarVersion?: string | null
  lastSeen?: string | null
  notificationPreferences?: { mentions: boolean; activity: boolean }
  specialty?: import('./lib/member-profile').DeveloperRole | null
  onboarded?: boolean
}

export const STATUSES: Status[] = ['To Do', 'In Progress', 'Review', 'Done']
export const TYPES: TaskType[] = ['Feature', 'Bug', 'Change', 'Improvement']
export const PRIORITIES: Priority[] = ['Urgent', 'High', 'Medium', 'Low']

/**
 * The signed-in user. A live binding so the prototype's "View as" switcher can swap it;
 * every render after `setMe` sees the new value.
 */
export let ME = 'mike'
export let OWNER = 'mike'
export function setMe(id: string) { ME = id }

let liveMembers: Member[] | null = null
export function setWorkspaceIdentity(member: Member, ownerId = member.id, members: Member[] = [member]) {
  ME = member.id
  OWNER = ownerId
  liveMembers = members
}

export const MEMBERS: Member[] = [
  { id: 'mike', name: 'Mike', first: 'Mike', handle: 'mike-dev', role: 'Owner', joined: 'Sep 2', color: '#0A84FF', online: true },
  { id: 'jace', name: 'Jace Ramos', first: 'Jace', handle: 'jacer', role: 'Admin', joined: 'Sep 4', color: '#5E5CE6', online: true },
  { id: 'lia', name: 'Lia Santos', first: 'Lia', handle: 'liacodes', role: 'Member', joined: 'Sep 11', color: '#FF375F', online: true },
  { id: 'marco', name: 'Marco Cruz', first: 'Marco', handle: 'mcruz', role: 'Member', joined: 'Oct 1', color: '#30B0C7', online: true },
  { id: 'rafa', name: 'Rafa Dizon', first: 'Rafa', handle: 'rafad', role: 'Member', joined: 'Oct 19', color: '#AC8E68', online: false },
]

/** People who aren't in the workspace's member list yet (used by the "New user" preview). */
export const GUESTS: Member[] = [
  { id: 'ken', name: 'Ken Ito', first: 'Ken', handle: 'kenito', role: 'Member', joined: 'Dec 9', color: '#FF9F0A', online: true },
]

export const memberById = (id?: string) => liveMembers?.find(member => member.id === id) ?? MEMBERS.find((m) => m.id === id) ?? GUESTS.find((m) => m.id === id)

export interface Project {
  planning?: import('./lib/planning').Plan
  id: string
  project_type?: import('./lib/project-types').ProjectType
  live_url?: string
  workspace?: import('./lib/workspaces').Workspace
  name: string
  progress: number
  milestone: string
  repo: string
  color: string
  /** Short uppercase key used in task IDs, e.g. DVG → DVG-14. */
  prefix: string
  /** Member ids with access. The Owner always sees every project. */
  members: string[]
  /** When each member was added, by id. */
  joined: Record<string, string>
  /** Created during the "first login" preview, so only that preview lists it. */
  fresh?: boolean
}

export const PROJECTS: Project[] = [
  { id: 'web', name: 'Devug Web', progress: 68, milestone: 'v0.4 Beta', repo: 'devug-team/devug-web', color: '#0A84FF', prefix: 'DVG',
    members: ['mike', 'jace', 'lia', 'marco', 'rafa'], joined: { mike: 'Sep 2', jace: 'Sep 4', lia: 'Sep 11', marco: 'Oct 1', rafa: 'Oct 19' } },
  { id: 'landing', name: 'Landing Revamp', progress: 40, milestone: 'Launch page v2', repo: 'devug-team/landing', color: '#5E5CE6', prefix: 'LRV',
    members: ['mike', 'lia'], joined: { mike: 'Nov 14', lia: 'Nov 15' } },
  { id: 'mobile', name: 'Mobile App', progress: 12, milestone: 'Alpha', repo: 'devug-team/mobile', color: '#64D2FF', prefix: 'MOB',
    members: ['mike', 'jace', 'rafa'], joined: { mike: 'Nov 28', jace: 'Nov 28', rafa: 'Dec 2' } },
]

export const PROJECT_COLORS: string[] = PROJECT_COLOR_PRESETS.map(color => color.hex)

/** Last time each member did anything, for project member tables. */
export const LAST_ACTIVE: Record<string, string> = { mike: 'Now', jace: '12m ago', lia: '2h ago', marco: '5h ago', rafa: 'Yesterday', ken: 'Just now' }

/** Project-scoped join codes. Anyone with an active code joins only that project. */
export interface ProjectCode { id: string; project: string; code: string; used: number; max: number; expiresIn: number; revoked?: boolean }
export const PROJECT_CODES: ProjectCode[] = [
  { id: 'pc1', project: 'web', code: '482913', used: 2, max: 5, expiresIn: 31 },
  { id: 'pc2', project: 'landing', code: '615204', used: 0, max: 5, expiresIn: 46 },
  { id: 'pc3', project: 'mobile', code: '730518', used: 1, max: 10, expiresIn: 150 },
]

export interface Comment { id: string; author: string; text: string; when: string }
export interface Activity { id: string; who: string; text: string; when: string }

export interface BugScreenshot { id: string; name: string; path: string; previewUrl?: string; bucket?: string; size?: number; kind?: 'image' | 'markdown' }
export interface Task {
  /** Set by bulk import for its scoped, time-limited Undo. */
  importId?: string
  id: string
  project: string
  type: TaskType
  title: string
  status: Status
  assignee?: string
  reporter: string
  priority: Priority
  severity?: Severity
  due: string
  /** Day it moved to Done (e.g. 'Dec 9'). */
  doneAt?: string
  /** The teammate who marked this task done, independent of its assignee. */
  completedBy?: string
  /** For bugs: who fixed it. */
  fixedBy?: string
  /** Optional — only shown when set. */
  milestone?: string
  /** Status to restore when a check circle is undone. */
  prevStatus?: Status
  pr?: number
  description: string
  steps?: string[]
  screenshots?: BugScreenshot[]
  commits: string[]
  githubCommits?: GitHubChange[]
  comments: Comment[]
  activity: Activity[]
}

let aid = 0
const act = (who: string, text: string, when: string): Activity => ({ id: `a${++aid}`, who, text, when })

export const TASKS: Task[] = [
  {
    id: 'DVG-14', project: 'web', type: 'Feature', title: 'Prompt Vault variables {{}}', status: 'In Progress', assignee: 'lia', reporter: 'mike',
    priority: 'High', due: 'Dec 12', pr: 42, milestone: 'v0.4 Beta',
    description: 'Detect {{variable}} tokens in a prompt body and render fill-in fields so teammates can copy a ready-to-use prompt. Variables should be highlighted inline in the monospace preview.',
    commits: ['a3f91c2'],
    comments: [
      { id: 'c1', author: 'mike', text: 'Can we keep variable names case-sensitive? Some prompts use {{Component}} vs {{component}}.', when: '3h ago' },
      { id: 'c2', author: 'lia', text: '@mike-dev yep, keeping them exact. Version history is next.', when: '2h ago' },
    ],
    activity: [act('mike', 'created this task', 'Dec 4'), act('lia', 'moved to In Progress', 'Dec 6'), act('lia', 'linked commit a3f91c2', '2h ago')],
  },
  {
    id: 'DVG-15', project: 'web', type: 'Bug', title: 'Kanban drag duplicates card on Safari', status: 'To Do', assignee: 'marco', reporter: 'jace',
    priority: 'High', severity: 'High', due: 'Dec 8', pr: 44,
    description: 'Dropping a card in another column on Safari 17 leaves a ghost copy in the original column until refresh.',
    steps: ['Open the Board on Safari 17 (macOS)', 'Drag DVG-18 from Done to Review', 'Release over the column header', 'A duplicate card stays in Done'],
    commits: ['7be20d1'],
    comments: [{ id: 'c3', author: 'marco', text: 'Reproduced. Looks like dragend fires twice in WebKit.', when: '6h ago' }],
    activity: [act('jace', 'reported this bug', 'Dec 7'), act('marco', 'linked commit 7be20d1', '5h ago')],
  },
  {
    id: 'DVG-16', project: 'web', type: 'Change', title: 'Move daily update to top bar', status: 'Review', assignee: 'jace', reporter: 'mike',
    priority: 'Medium', due: 'Dec 10', pr: 41,
    description: 'Daily updates get skipped when they live in the sidebar. Move the entry point to the top bar next to notifications.',
    commits: ['c41e8aa'], comments: [], activity: [act('mike', 'created this task', 'Dec 3'), act('jace', 'opened PR #41', 'yesterday')],
  },
  {
    id: 'DVG-17', project: 'web', type: 'Feature', title: 'GitHub webhook → changelog', status: 'In Progress', assignee: 'mike', reporter: 'mike',
    priority: 'High', due: 'Dec 14', milestone: 'v0.4 Beta',
    description: 'Listen to push events and turn conventional commits (feat:, fix:, refactor:) into changelog entries grouped by version tag.',
    commits: [], comments: [], activity: [act('mike', 'created this task', 'Dec 5'), act('mike', 'moved to In Progress', 'Dec 8')],
  },
  {
    id: 'DVG-18', project: 'web', type: 'Improvement', title: 'Faster dashboard load', status: 'Done', assignee: 'rafa', reporter: 'jace',
    priority: 'Medium', due: 'Dec 6', doneAt: 'Dec 6', pr: 38,
    description: 'Parallelize commit and check-in queries and cache the milestone summary. Target under 300ms.',
    commits: ['e82b7a4'], comments: [], activity: [act('rafa', 'merged PR #38', 'Dec 6')],
  },
  {
    id: 'DVG-19', project: 'web', type: 'Bug', title: 'Invite code accepts expired codes', status: 'In Progress', assignee: 'jace', reporter: 'mike',
    priority: 'Urgent', severity: 'Critical', due: 'Dec 9', pr: 45,
    description: 'The join endpoint checks the code hash but never compares expires_at, so a 48h code still works after expiry.',
    steps: ['Generate an invite code in Settings → Members', 'Wait until it expires (or set expires_at in the past)', 'Enter the code on /join', 'Account creation is allowed'],
    commits: ['19d0f3b'], comments: [{ id: 'c4', author: 'jace', text: 'Fix is small, adding a test for the boundary case.', when: '1h ago' }],
    activity: [act('mike', 'reported this bug', 'Dec 8'), act('jace', 'moved to In Progress', '3h ago')],
  },
  {
    id: 'DVG-20', project: 'web', type: 'Feature', title: 'Discord notifications', status: 'To Do', assignee: 'rafa', reporter: 'mike',
    priority: 'Low', due: 'Dec 18',
    description: 'Post merged PRs and new bugs to a Discord channel via the webhook URL from Settings.',
    commits: [], comments: [], activity: [act('mike', 'created this task', 'Dec 8')],
  },
  {
    id: 'DVG-21', project: 'web', type: 'Bug', title: 'Avatar not loading on mobile', status: 'Done', assignee: 'lia', reporter: 'rafa',
    priority: 'Low', severity: 'Low', due: 'Dec 5', doneAt: 'Dec 5', fixedBy: 'lia', pr: 37,
    description: 'GitHub avatar URLs were blocked by the image proxy on iOS Safari.',
    steps: ['Open Devug on iPhone', 'Go to Home', 'Avatars render as broken images'],
    commits: [], comments: [], activity: [act('rafa', 'reported this bug', 'Dec 2'), act('lia', 'merged PR #37', 'Dec 5')],
  },
  {
    id: 'DVG-09', project: 'web', type: 'Bug', title: 'Login redirect loop', status: 'Done', assignee: 'marco', reporter: 'lia',
    priority: 'High', severity: 'High', due: 'Dec 7', doneAt: 'Dec 7', fixedBy: 'marco', pr: 33,
    description: 'After GitHub OAuth the session cookie was set on the wrong domain, causing an infinite redirect.',
    steps: ['Sign out', 'Continue with GitHub', 'Browser loops between /login and /callback'],
    commits: [], comments: [], activity: [act('marco', 'merged PR #33', 'Dec 7')],
  },
  {
    id: 'DVG-12', project: 'web', type: 'Feature', title: 'Prompt cards grid', status: 'Done', assignee: 'lia', reporter: 'mike',
    priority: 'Medium', due: 'Dec 8', doneAt: 'Dec 8', pr: 40,
    description: 'Three-column grid of prompt cards with copy and upvote always visible.',
    commits: [], comments: [], activity: [act('mike', 'created this task', 'Dec 1'), act('lia', 'moved to Done', 'Dec 8')],
  },
  {
    id: 'DVG-13', project: 'web', type: 'Improvement', title: 'Daily update reminder at 10am', status: 'Done', assignee: 'rafa', reporter: 'jace',
    priority: 'Low', due: 'Dec 9', doneAt: 'Dec 9',
    description: 'Nudge teammates who have not posted their daily update by 10am local time.',
    commits: [], comments: [], activity: [act('jace', 'created this task', 'Dec 2'), act('rafa', 'moved to Done', 'Dec 9')],
  },
  {
    id: 'DVG-22', project: 'landing', type: 'Feature', title: 'Bento hero with live board preview', status: 'In Progress', assignee: 'rafa', reporter: 'mike',
    priority: 'Medium', due: 'Dec 16', description: 'Animated mini-board on the landing hero.', commits: [], comments: [], activity: [],
  },
  {
    id: 'DVG-23', project: 'landing', type: 'Change', title: 'Replace sign-up CTA with invite flow', status: 'To Do', assignee: 'jace', reporter: 'mike',
    priority: 'High', due: 'Dec 13', description: 'Devug is invite-only. Swap the CTA for “Have an invite code?”.', commits: [], comments: [], activity: [],
  },
]

export interface Commit { hash: string; msg: string; author: string; when: string }
export const COMMITS: Commit[] = [
  { hash: 'a3f91c2', msg: 'feat: add prompt version history (DVG-14)', author: 'lia', when: '2h ago' },
  { hash: '7be20d1', msg: 'fix: drag duplicate on safari (DVG-15)', author: 'marco', when: '5h ago' },
  { hash: 'c41e8aa', msg: 'refactor: split board components', author: 'jace', when: 'yesterday' },
  { hash: '19d0f3b', msg: 'feat: invite code expiry check (DVG-19)', author: 'jace', when: 'yesterday' },
  { hash: 'e82b7a4', msg: 'perf: cache milestone summary (DVG-18)', author: 'rafa', when: '2d ago' },
]

export type ChangeKind = 'Added' | 'Fixed' | 'Changed'
/** Entries that came from conventional commits on main. Task-based entries are derived from Done tasks. */
export interface CommitEntry { kind: ChangeKind; text: string; by: string; hash: string; date: string; task?: string }
export const COMMIT_ENTRIES: CommitEntry[] = [
  { kind: 'Added', text: 'Prompt version history', by: 'lia', hash: 'a3f91c2', date: 'Dec 9', task: 'DVG-14' },
  { kind: 'Fixed', text: 'Drag duplicate on Safari', by: 'marco', hash: '7be20d1', date: 'Dec 9', task: 'DVG-15' },
  { kind: 'Changed', text: 'Split board components', by: 'jace', hash: 'c41e8aa', date: 'Dec 8' },
  { kind: 'Added', text: 'Invite code expiry check', by: 'jace', hash: '19d0f3b', date: 'Dec 8', task: 'DVG-19' },
  { kind: 'Added', text: 'Prompt Vault', by: 'lia', hash: 'b71c09e', date: 'Dec 5' },
  { kind: 'Added', text: 'Daily updates', by: 'jace', hash: '4d2a6f1', date: 'Dec 4' },
  { kind: 'Fixed', text: 'Login redirect loop', by: 'marco', hash: '0f3e9b2', date: 'Dec 7', task: 'DVG-09' },
  { kind: 'Changed', text: 'Sidebar icons', by: 'rafa', hash: '8a51dd7', date: 'Dec 3' },
  { kind: 'Added', text: 'Kanban board with drag and drop', by: 'mike', hash: '2c7f4a0', date: 'Nov 26' },
  { kind: 'Added', text: 'GitHub OAuth sign-in', by: 'marco', hash: '9e01b6c', date: 'Nov 25' },
  { kind: 'Fixed', text: 'Column counts off by one', by: 'rafa', hash: '61aa3f8', date: 'Nov 27' },
]

export interface PromptVersion { v: number; date: string; note: string; body: string }
export interface Prompt {
  id: string
  /** Links the author's project-specific entries for bulk edits. Never grants access. */
  shareGroup?: string
  title: string
  description: string
  tags: string[]
  author: string
  visibility: 'Private' | 'Project'
  /** Set when visibility is 'Project'. */
  project?: string
  upvotes: number
  upvoted?: boolean
  skill: boolean
  versions: PromptVersion[]
}

export const PROMPTS: Prompt[] = [
  {
    id: 'p1', title: 'Clean React component refactor', description: 'Split a bloated component into small, typed pieces without changing behavior.',
    tags: ['react', 'refactor'], author: 'lia', visibility: 'Project', project: 'web', upvotes: 12, skill: false,
    versions: [
      { v: 3, date: 'Dec 8', note: 'Keep existing tests', body: 'You are a senior React engineer.\nRefactor the {{component_name}} component below into smaller, focused components.\n\nRules:\n- Keep behavior identical; do not change public props.\n- Use TypeScript and {{styling}} for styles.\n- Preserve existing tests in {{test_path}}.\n- Explain each extracted piece in one line.\n\nCode:\n{{code}}' },
      { v: 2, date: 'Nov 30', note: 'Styling as a variable', body: 'You are a senior React engineer.\nRefactor the {{component_name}} component into smaller components.\nUse TypeScript and {{styling}}.\n\nCode:\n{{code}}' },
      { v: 1, date: 'Nov 21', note: 'First version', body: 'Refactor this React component into smaller components:\n{{code}}' },
    ],
  },
  {
    id: 'p2', title: 'Supabase RLS policy writer', description: 'Generate row-level security policies from a table schema and access rules.',
    tags: ['supabase', 'sql'], author: 'mike', visibility: 'Project', project: 'mobile', upvotes: 9, skill: false,
    versions: [
      { v: 2, date: 'Dec 2', note: 'Ask for test queries', body: 'Write Postgres RLS policies for the {{table}} table.\nSchema:\n{{schema}}\n\nAccess rules: {{rules}}\n\nReturn SQL only, one policy per operation, then 3 test queries that prove each policy.' },
      { v: 1, date: 'Nov 26', note: 'First version', body: 'Write RLS policies for {{table}} given:\n{{schema}}' },
    ],
  },
  {
    id: 'p3', title: 'Bug report summarizer', description: 'Turn a messy thread into a clean bug ticket with steps to reproduce.',
    tags: ['bugs', 'writing'], author: 'marco', visibility: 'Private', upvotes: 0, skill: false,
    versions: [
      { v: 1, date: 'Dec 6', note: 'First version', body: 'Summarize this bug thread into a ticket.\nInclude: title, severity ({{severity_scale}}), environment, steps to reproduce, expected vs actual.\n\nThread:\n{{thread}}' },
    ],
  },
  {
    id: 'p4', title: 'Commit message generator', description: 'Writes conventional commits that link the DVG task ID automatically.',
    tags: ['git', 'conventions'], author: 'jace', visibility: 'Project', project: 'web', upvotes: 15, skill: true,
    versions: [
      { v: 2, date: 'Dec 5', note: 'DVG-ID linking', body: 'Write a conventional commit message for this diff.\nUse one of: feat, fix, refactor, chore.\nAppend the task ID ({{task_id}}) in parentheses.\nSubject under 60 chars, imperative mood.\n\nDiff:\n{{diff}}' },
      { v: 1, date: 'Nov 28', note: 'First version', body: 'Write a commit message for:\n{{diff}}' },
    ],
  },
]

export interface GitHubChange { hash: string; msg: string }
export interface CheckIn { id: string; project?: string; member: string; done: string; doing: string; blocked: string; when: string; day: 'Today' | 'Yesterday'; date?: string; githubCommits?: GitHubChange[] }
export const CHECKINS: CheckIn[] = [
  { id: 'k3', member: 'jace', done: 'Board refactor', doing: 'Invite code expiry', blocked: '', when: '10:05 AM', day: 'Today' },
  { id: 'k2', member: 'marco', done: 'Repro Safari bug', doing: 'Fix drag', blocked: 'Need a Mac for testing', when: '9:40 AM', day: 'Today' },
  { id: 'k1', member: 'lia', done: 'Variables UI', doing: 'Version history', blocked: '', when: '9:12 AM', day: 'Today' },
  { id: 'k4', member: 'rafa', done: 'Dashboard caching', doing: 'Discord notifications spec', blocked: '', when: '6:20 PM', day: 'Yesterday' },
  { id: 'k5', member: 'mike', done: 'Changelog parser', doing: 'GitHub webhook', blocked: '', when: '5:48 PM', day: 'Yesterday' },
]

export const NOW_WORKING: Record<string, string | null> = { lia: 'DVG-14', marco: 'DVG-15', jace: 'DVG-19', mike: 'DVG-17', rafa: null }

export type InviteStatus = 'Pending' | 'Used' | 'Expired' | 'Revoked'
export interface Invite { id: string; name: string; code: string; role: 'Admin' | 'Member'; status: InviteStatus; expires: string }
export const INVITES: Invite[] = [
  { id: 'i1', name: 'Ken', code: '482913', role: 'Member', status: 'Pending', expires: 'in 31h' },
  { id: 'i2', name: 'Marco Cruz', code: '305127', role: 'Member', status: 'Used', expires: '—' },
  { id: 'i3', name: 'Rafa Dizon', code: '771046', role: 'Member', status: 'Used', expires: '—' },
  { id: 'i4', name: 'Ana', code: '250117', role: 'Member', status: 'Expired', expires: 'Dec 3' },
]

export const VALID_CODE = '482913'
export const EXPIRED_CODE = '250117'

export type NotifTarget =
  | { type: 'task'; id: string; focus: 'prs' | 'comment'; commentId?: string }
  | { type: 'checkin'; member: string }
  | { type: 'route'; route: 'settings' | 'changelog' | 'home' }
  | { type: 'prompt'; id: string }
export interface Notification {
  id: string
  recipient?: string
  created_at?: string
  sequence?: number
  who: string // member id or 'system'
  lead: string // bold actor text
  text: string
  quote?: string
  when: string
  group: 'Today' | 'Yesterday' | 'Earlier'
  unread: boolean
  kind: 'pr' | 'mention' | 'blocked' | 'merge' | 'invite' | 'changelog' | 'prompt' | 'project_deleted'
  deletedProjectId?: string
  task?: string
  target: NotifTarget
}
export const NOTIFICATIONS: Notification[] = [
  { id: 'n1', who: 'jace', lead: 'Jace', text: 'opened PR #45 for DVG-19', when: '12m', group: 'Today', unread: true, kind: 'pr', task: 'DVG-19', target: { type: 'task', id: 'DVG-19', focus: 'prs' } },
  { id: 'n2', who: 'lia', lead: 'Lia', text: 'mentioned you on DVG-14', quote: '@mike-dev yep, keeping them exact. Version history is next.', when: '2h', group: 'Today', unread: true, kind: 'mention', task: 'DVG-14', target: { type: 'task', id: 'DVG-14', focus: 'comment', commentId: 'c2' } },
  { id: 'n3', who: 'marco', lead: 'Marco', text: 'is blocked: need a Mac for testing', when: '4h', group: 'Today', unread: true, kind: 'blocked', target: { type: 'checkin', member: 'marco' } },
  { id: 'n4', who: 'rafa', lead: 'Rafa', text: 'merged “fix: avatar loading on mobile” · DVG-21 moved to Done', when: '6h', group: 'Today', unread: false, kind: 'merge', task: 'DVG-21', target: { type: 'task', id: 'DVG-21', focus: 'prs' } },
  { id: 'n5', who: 'system', lead: 'System', text: 'Invite code •••913 for Ken expires in 31h', when: '8h', group: 'Today', unread: false, kind: 'invite', target: { type: 'route', route: 'settings' } },
  { id: 'n6', who: 'mike', lead: 'Mike’s commit', text: '“feat: github webhook” added to Changelog v0.4', when: '1d', group: 'Yesterday', unread: false, kind: 'changelog', task: 'DVG-17', target: { type: 'route', route: 'changelog' } },
  { id: 'n7', who: 'lia', lead: 'Lia', text: 'shared a prompt “Clean React component refactor” to Team', when: '2d', group: 'Earlier', unread: false, kind: 'prompt', target: { type: 'prompt', id: 'p1' } },
]
