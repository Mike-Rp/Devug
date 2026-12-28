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
