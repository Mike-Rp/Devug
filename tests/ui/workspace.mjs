import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { JSDOM } from 'jsdom'
import { build } from 'vite'

// Bundle the real router without reading credentials or contacting a workspace.
const outDir = await mkdtemp(join(tmpdir(), 'devug-ui-'))
const dom = new JSDOM('<!doctype html><div id="root"></div>', {
  url: 'http://localhost/home', pretendToBeVisual: true,
})
const { window } = dom
let app
try {
  await build({
    configFile: false, envFile: false, logLevel: 'error',
    define: {
      'import.meta.env.VITE_SUPABASE_URL': 'undefined',
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': 'undefined',
    },
    build: {
      target: 'esnext', modulePreload: false, outDir, minify: false,
      rollupOptions: {
        input: 'tests/ui/workspace.jsx', preserveEntrySignatures: 'strict',
        output: { entryFileNames: 'workspace.mjs', chunkFileNames: '[name]-[hash].mjs' },
      },
    },
  })
  for (const key of Object.getOwnPropertyNames(window)) {
    if (!(key in globalThis) || ['navigator', 'Event', 'CustomEvent', 'EventTarget', 'AbortSignal', 'AbortController'].includes(key)) {
      Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: window[key] })
    }
  }
  globalThis.fetch = async () => { throw new Error('Network unavailable in UI tests') }
  window.scrollTo = window.HTMLElement.prototype.scrollIntoView = window.HTMLElement.prototype.scrollTo = () => {}
  window.matchMedia = globalThis.matchMedia = media => ({
    media, matches: media.includes('reduced-motion') || media.includes('min-width'),
    addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {},
  })
  window.ResizeObserver = window.IntersectionObserver = globalThis.ResizeObserver = globalThis.IntersectionObserver =
    class { observe() {} unobserve() {} disconnect() {} }
  window.CSS = globalThis.CSS = { escape: String, supports: () => false }
  window.HTMLCanvasElement.prototype.getContext = () => null
  window.localStorage.setItem('devug.guide.dismissed', '1')
  app = await import(pathToFileURL(join(outDir, 'workspace.mjs')))
  window.addEventListener('error', event => app.errors.push(event.error))

  const find = selector => document.querySelector(selector)
  const button = text => Array.from(document.querySelectorAll('button, [role="menuitem"], [role="option"]'))
    .findLast(el => el.textContent.trim().startsWith(text))
  async function wait(label, check) {
    for (let i = 0; i < 150; i++) {
      await delay(20)
      if (app.errors.length) throw app.errors[0]
      const result = check()
      if (result) return result
    }
    throw new Error('Timed out waiting for ' + label)
  }

  app.mount()
  const post = await wait('daily update button', () => button('Post your update'))
  const organizer = () => find('[aria-label="Organize projects"]')
  const projectRows = () => Array.from(document.querySelectorAll('[data-project-row]'))
  const initialOrder = projectRows().map(row => row.dataset.projectRow)
  assert.ok(initialOrder.length >= 2)
  assert.ok(projectRows().every(row => !row.textContent.includes('%')))
  organizer().click()
  const projectSearch = await wait('project search', () => find('[aria-label="Search projects"]'))
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(projectSearch, 'landing')
  projectSearch.dispatchEvent(new window.Event('input', { bubbles: true }))
  await wait('project filter', () => projectRows().length === 1)
  find('[aria-label="Pin Landing Revamp"]').click()
  await wait('pin', () => find('[aria-label="Pin Landing Revamp"]').getAttribute('aria-pressed') === 'true')
  organizer().click()
  await wait('pinned first', () => projectRows().length === initialOrder.length && projectRows()[0].dataset.projectRow === 'landing')
  organizer().click()
  const sort = await wait('project sort', () => find('[aria-label="Sort projects A–Z"]'))
  sort.click()
  await wait('sort enabled', () => sort.getAttribute('aria-pressed') === 'true')
  assert.equal(projectRows()[0].dataset.projectRow, 'landing')
  organizer().click()
  console.log('ok - project search, pinning, sorting and hidden percentages')
  find('[aria-label="New folder"]').click()
  const folderName = await wait('folder editor', () => find('[aria-label="Folder name"]'))
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(folderName, 'Websites')
  folderName.dispatchEvent(new window.Event('input', { bubbles: true }))
  const selectProject = name => Array.from(folderName.form.querySelectorAll('[role="checkbox"]')).find(b => b.textContent.includes(name)).click()
  selectProject('Landing Revamp')
  selectProject('Devug Web')
  await wait('selected projects', () => folderName.form.querySelectorAll('[aria-checked="true"]').length === 2)
  folderName.form.querySelector('[type="submit"]').click()
  const folder = await wait('folder created', () => find('button[aria-label="Websites"]'))
  assert.equal(projectRows().length, initialOrder.length)
  folder.click()
  await wait('both projects collapsed', () => projectRows().length === initialOrder.length - 2)
  folder.click()
  await wait('both restored', () => projectRows().length === initialOrder.length)
  find('[aria-label="Edit folder Websites"]').click()
  ;(await wait('delete folder option', () => button('Delete folder'))).click()
  ;(await wait('folder removal confirmation', () => button('Remove folder'))).click()
  await wait('folder removed', () => !find('button[aria-label="Websites"]') && !find('[aria-label="Folder name"]'))
  assert.equal(projectRows().length, initialOrder.length)
  console.log('ok - create, collapse and remove a folder without losing projects')
  const original = app.store.tasks
  post.click()
  await wait('selected task', () => find('[aria-label="Working on"]')?.textContent.includes('·'))
  app.store.setTasks([])
  await wait('manual entry after task removal', () => find('[placeholder="What are you working on?"]'))
  assert.ok(button('Post update').disabled)
  app.store.setCheckinOpen(false)
  app.store.setTasks(original.map(task => task.id === 'DVG-14' ? { ...task, due: 'Dec invalid' } : task))
  console.log('ok - stale daily task selection')

  app.store.openTask('DVG-14')
  const date = await wait('task with a malformed date', () => find('[aria-label="Due date"]'))
  assert.match(date.textContent, /No date/)
  date.click()
  await wait('usable calendar', () => date.getAttribute('aria-expanded') === 'true')
  date.click()
  app.store.setOpenTaskId(null)
  app.store.setTasks(original)
  console.log('ok - malformed due date leaves the calendar usable')

  const prompt = app.store.prompts[0]
  const version = { ...prompt.versions[0], body: '{{constructor}} {{__proto__}}' }
  app.store.setPrompts([{ ...prompt, versions: [version] }])
  app.store.openPrompt(prompt.id)
  await wait('safe prompt fields', () => find('input[placeholder="constructor"]'))
  app.store.setPrompts([{ ...prompt, versions: [] }])
  await wait('missing versions', () => document.body.textContent.includes('no saved versions'))
  app.store.setOpenPromptId(null)
  console.log('ok - prompt variables and missing versions')

  app.store.setPrompts([{ ...prompt, author: 'mike', title: 'Prompt test', project: 'web', visibility: 'Project' }])
  app.store.go('vault')
  const actions = () => find('article [aria-label="Actions for Prompt test"]')
  const openAction = async label => {
    ;(await wait('prompt actions', actions)).click()
    const choice = await wait(label, () => Array.from(document.querySelectorAll('[role="menu"] button')).find(b => b.textContent.includes(label)))
    choice.click()
  }
  await openAction('Edit prompt')
  const editor = await wait('edit prompt', () => find('[role="dialog"][aria-label="Edit prompt"]'))
  const box = Array.from(editor.querySelectorAll('[role="checkbox"]')).find(el => el.textContent.includes('Landing Revamp'))
  box.click()
  const text = editor.querySelector('textarea')
  Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(text, 'Updated body')
  text.dispatchEvent(new window.Event('input', { bubbles: true }))
  await wait('selected another project', () => box.getAttribute('aria-checked') === 'true')
  button('Save changes').click()
  await wait('shared prompt', () => app.store.prompts.length === 2)
  assert.ok(app.store.prompts.every(p => p.versions[0].body === 'Updated body'))
  assert.equal(app.store.prompts.find(p => p.project === 'web').versions.length, prompt.versions.length + 1)
  assert.equal(app.store.prompts.find(p => p.project === 'landing').versions.length, 1)
  await openAction('Delete prompt')
  await wait('delete confirmation', () => find('[aria-label="Delete prompt?"]'))
  button('Cancel').click()
  await wait('cancellation', () => !app.store.newPromptOpen)
  assert.equal(app.store.prompts.length, 2)
  await openAction('Delete prompt')
  const confirm = await wait('delete again', () => find('[aria-label="Delete prompt?"]'))
  Array.from(confirm.querySelectorAll('button')).find(b => b.textContent === 'Delete prompt').click()
  await wait('delete both shares', () => !app.store.prompts.length)
  console.log('ok - prompt editor, project sharing, cancel and delete')

  const switcher = () => find('[aria-label="Workspace switcher"]')
  const originalProjects = app.store.workspaceProjects.map(p => p.id)
  assert.ok(!button('Join with code'))
  button('Add workspace').click()
  const workspaceDialog = await wait('sidebar add workspace', () => find('[role="dialog"][aria-label="Add workspace"]'))
  Array.from(workspaceDialog.querySelectorAll('button')).find(b => b.textContent === 'Cancel').click()
  await wait('workspace modal closed', () => !find('[aria-label="Workspace name"]'))
  switcher().click()
  ;(await wait('add workspace', () => Array.from(document.querySelectorAll('.workspace-menu button')).find(b => b.textContent.includes('Add workspace')))).click()
  const input = await wait('workspace name', () => find('[aria-label="Workspace name"]'))
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, 'Design team')
  input.dispatchEvent(new window.Event('input', { bubbles: true }))
  await wait('ready to create', () => !button('Create workspace')?.disabled)
  button('Create workspace').click()
  await wait('new workspace', () => app.store.workspace.name === 'Design team' && !app.store.currentProject)
  assert.equal(app.store.workspaceProjects.length, 0)
  await assert.rejects(app.store.createWorkspace(' DESIGN  TEAM '), /already exists/)
  const studio = await app.store.createProject({ name: 'Studio', prefix: 'STU', color: '#0a84ff', members: [], repo: '' })
  await wait('new group project', () => app.store.project === studio)
  assert.deepEqual(app.store.workspaceProjects.map(p => p.id), [studio])
  const flowButton = () => Array.from(document.querySelectorAll('nav button')).find(b => b.textContent.trim() === 'Flow')
  await wait('web system Flow', flowButton)
  const game = await app.store.createProject({ name: 'Demo game', prefix: 'GME', color: '#0a84ff', members: [], repo: '', project_type: 'game' })
  await wait('game hides Flow', () => app.store.project === game && !flowButton())
  find('[data-project-row="' + studio + '"] button').click()
  await wait('web system restores Flow', () => app.store.project === studio && flowButton())
  console.log('ok - Flow leaves and returns when switching project types')
  switcher().click()
  ;(await wait('default workspace', () => Array.from(document.querySelectorAll('.workspace-menu button')).find(b => b.textContent.includes('Devug Team')))).click()
  await wait('original workspace', () => app.store.workspace.id === 'default')
  assert.deepEqual(app.store.workspaceProjects.map(p => p.id), originalProjects)
  assert.equal(projectRows()[0].dataset.projectRow, 'landing')
  app.store.setViewer('lia')
  await wait('member workspace', () => !app.store.isOwner)
  assert.deepEqual(app.store.workspaces.map(w => w.id), ['default'])
  await assert.rejects(app.store.createWorkspace('Blocked'), /Only the owner/)
  switcher().click()
  await wait('member menu', () => button('Join with invite code'))
  assert.ok(!button('Add workspace'))
  assert.ok(button('Join with code'))
  switcher().click()
  app.store.setProjects(items => items.map(p => p.id === studio ? { ...p, members: [...p.members, 'lia'] } : p))
  const sharedGroup = await wait('shared group visible', () => app.store.workspaces.find(w => w.name === 'Design team'))
  app.store.switchWorkspace(sharedGroup.id)
  await wait('shared project selected', () => app.store.project === studio)
  app.store.switchWorkspace('default')
  await wait('member back to original workspace', () => app.store.workspace.id === 'default')
  app.store.setViewer('mike')
  await wait('owner restored', () => app.store.isOwner)
  console.log('ok - owner workspace creation, project grouping and member access')

  window.Storage.prototype.setItem = () => { throw new Error('Storage full') }
  app.store.goTaskPage('DVG-14')
  await wait('task page', () => app.store.boardRevealId === 'DVG-14')
  find('[aria-label*="Switch project"]').click()
  const project = await wait('project switcher', () => button('Landing Revamp'))
  project.click()
  await wait('switch from task page', () => app.store.route === 'home' && app.store.project === 'landing')
  app.store.go('board')
  await wait('board', () => app.store.route === 'board')
  await delay(100)
  assert.equal(app.store.project, 'landing')
  assert.equal(app.store.boardRevealId, null)
  console.log('ok - switch project with a pending task link and blocked storage')

  app.store.setPaletteOpen(true)
  const search = await wait('command search', () => find('[aria-label="Command palette"] input'))
  await wait('search focus', () => document.activeElement === search)
  const member = app.store.visibleMembers.find(person => person.id === 'lia')
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(search, member.name)
  search.dispatchEvent(new window.Event('input', { bubbles: true }))
  const person = await wait('member result', () =>
    Array.from(document.querySelectorAll('[aria-label="Command palette"] [data-idx]'))
      .find(row => row.textContent.includes(member.name)))
  person.click()
  await wait('member profile', () => app.store.profileCard?.id === member.id && find('[data-profile-popover]'))
  app.store.setProfileCard(null)
  app.store.setPaletteOpen(true)
  const invite = await wait('invite shortcut', () => button('Invite member'))
  invite.click()
  await wait('invite settings', () => app.store.settingsSection === 'Invite codes')
  app.store.setSettingsSection(null)
  app.store.setProjects([])
  app.store.setPaletteOpen(true)
  await wait('empty workspace', () => !app.store.currentProject && find('[aria-label="Command palette"]')?.textContent.includes('Join with code'))
  assert.ok(!find('[aria-label="Command palette"]').textContent.includes('New task'))
  assert.deepEqual(app.errors, [])
  console.log('ok - project-aware command palette')

  app.simulateFailure()
  for (let i = 0; i < 150 && !app.errors.length; i++) await delay(20)
  assert.equal(app.errors.length, 1)
  assert.equal(app.errors.pop().message, 'Simulated page failure')
  assert.ok(button('Try again'))
  app.navigateAway()
  await wait('page recovery on navigation', () => find('h1')?.textContent === 'Recovered')
  console.log('ok - navigation recovers a failed page')

  app.visitPublicPage('/')
  const credit = await wait('footer credit', () => find('[data-landing-page] a[href="https://github.com/Mike-Rp"]'))
  assert.match(credit.textContent, /Mikhail Respicio/)
  const pages = [['/privacy', 'Privacy Policy'], ['/terms', 'Terms of Use'], ['/security', 'Security']]
  for (const [path] of pages) assert.ok(find('[data-landing-page] a[href="' + path + '"]'))
  app.visitPublicPage('/login')
  await wait('public sign-in links', () => find('a[href="/terms"]') && find('a[href="/privacy"]'))
  assert.match(document.body.textContent, /Only people invited by Mikhail Respicio can sign in/)
  button('Request access').click()
  const dialog = await wait('invitation request', () => find('[role="dialog"][aria-label="Request access"]'))
  const form = dialog.querySelector('form')
  assert.equal(form.checkValidity(), false)
  form.elements.firstName.value = 'Sam'
  form.elements.lastName.value = 'Reyes'
  form.elements.email.value = 'sam+test@example.org'
  form.elements.purpose.value = 'Plan tasks & share ideas #1?'
  assert.equal(form.checkValidity(), true)
  let mail
  const click = window.HTMLAnchorElement.prototype.click
  window.HTMLAnchorElement.prototype.click = function () { mail = new URL(this.href) }
  try {
    button('Open email app').click()
    await wait('email draft', () => mail)
    assert.equal(mail.protocol, 'mailto:')
    assert.equal(mail.pathname, 'contact@mail.respiciomikhail.site')
    assert.equal(mail.searchParams.get('subject'), 'Devug invitation request')
    const body = mail.searchParams.get('body')
    assert.ok(body.includes(form.elements.purpose.value))
    assert.ok(body.includes('Sam Reyes') && body.includes('sam+test@example.org'))
    button('Copy message').click()
    const fallback = await wait('manual copy', () => find('[aria-label="Invitation request message"]'))
    assert.equal(fallback.value, body.replaceAll('\r\n', '\n'))
  } finally {
    window.HTMLAnchorElement.prototype.click = click
  }
  dialog.querySelector('[aria-label="Close"]').click()
  app.visitPublicPage('/join')
  await wait('request on invite code page', () => find('[aria-label="Project invite code"]') && button('Request access'))
  console.log('ok - invitation notice, email draft and manual copy fallback')
  for (const [path, title] of pages) {
    app.visitPublicPage(path)
    await wait(title, () => find('article h1')?.textContent === title && document.title === title + ' · Devug')
    assert.equal(find('nav[aria-label="Legal"] [aria-current="page"]').pathname, path)
    assert.ok(find('a[href="/"]'))
  }
  assert.ok(find('a[href="https://github.com/Mike-Rp/Devug/security/policy"]'))
  console.log('ok - public legal pages and creator links')
} finally {
  app?.unmount()
  window.close()
  await rm(outDir, { recursive: true, force: true })
}
