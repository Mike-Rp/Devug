import test from 'node:test';import assert from 'node:assert/strict';
import {loadTs,inlineModule} from './helpers/load-ts.mjs';
const {normalizeProjectHex}=await loadTs('src/lib/project-colors.ts');
test('custom project colors are canonical six-digit hex rather than CSS fragments',()=>{assert.equal(normalizeProjectHex(' ff375f '),'#FF375F');for(const value of ['#fff','red','ff375f;display:none','#11223344','url(example)'])assert.equal(normalizeProjectHex(value),null)});
