import test from 'node:test';import assert from 'node:assert/strict';
import {loadTs,inlineModule} from './helpers/load-ts.mjs';
import {createElement} from 'react';import {renderToStaticMarkup} from 'react-dom/server';
const {default:MarkdownContent}=await loadTs('src/components/MarkdownContent.tsx');
test('remarks never render raw HTML handlers or executable links',()=>{const html=renderToStaticMarkup(createElement(MarkdownContent,{text:'<iframe src="https://example.com"></iframe>\n<img src=x onerror="alert(1)">\n[unsafe](javascript:alert)\n[safe](https://example.com)'}));assert.doesNotMatch(html,/<iframe|<img|onerror=|href="javascript:/i);assert.match(html,/rel="noopener noreferrer"/);assert.match(html,/target="_blank"/)});
