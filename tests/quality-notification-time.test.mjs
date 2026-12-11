import test from 'node:test';import assert from 'node:assert/strict';
import {loadTs,inlineModule} from './helpers/load-ts.mjs';
const {notificationTime}=await loadTs('src/lib/notifications.ts');
test('relative notification times change only at the intended boundaries',()=>{const now=Date.parse('2026-12-12T12:00:00Z');const item=seconds=>({created_at:new Date(now-seconds*1000).toISOString()});assert.equal(notificationTime(item(59),now).label,'just now');assert.equal(notificationTime(item(60),now).label,'1m ago');assert.equal(notificationTime(item(3599),now).label,'59m ago');assert.equal(notificationTime(item(3600),now).label,'1h ago')});
