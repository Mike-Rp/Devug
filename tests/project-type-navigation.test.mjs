import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './helpers/load-ts.mjs';

const typesUrl = new URL('../src/lib/project-types.ts', import.meta.url).href;
const { projectTypeSetting, hasProjectFlow } = await import(typesUrl);
const { projectNavigation } = await loadTs('src/navigation.ts', {
  './lib/project-types': typesUrl,
});

test('legacy projects do not masquerade as saved Web systems in Settings', () => {
  for (const stored of [undefined, '', 'unsupported']) {
    const initialSelection = projectTypeSetting(stored);
    assert.equal(initialSelection, '');
    assert.equal(hasProjectFlow(stored), false);
    // Selecting Web system must differ from the initial value so Save is available.
    assert.notEqual('web-system', initialSelection);
  }
});

test('saving a Web system type enables Flow and switching to other project types hides it', () => {
  const project = { id: 'legacy-project' };
  assert.equal(projectNavigation(project.project_type).some(item => item.route === 'flow'), false);
  for (const stored of ['web-system', 'game', 'website', 'app', undefined]) {
    project.project_type = stored;
    const navigation = projectNavigation(project.project_type);
    const routes = navigation.map(item => item.route);
    assert.equal(routes.includes('flow'), stored === 'web-system');
    assert.equal(projectTypeSetting(stored), stored ?? '');
    assert.ok(routes.includes('board'));
    assert.ok(routes.includes('bugs'));
    if (stored === 'web-system') assert.equal(routes.indexOf('flow'), routes.indexOf('board') + 1);
  }
});
