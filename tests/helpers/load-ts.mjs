import {readFile} from 'node:fs/promises';import ts from 'typescript';
export const inlineModule=(text)=>'data:text/javascript;base64,'+Buffer.from(text).toString('base64');
export async function loadTs(file,replacements={}){
 let source=await readFile(new URL('../../'+file,import.meta.url),'utf8');
 for(const [name,url] of Object.entries(replacements))source=source.replaceAll(`'${name}'`,JSON.stringify(url)).replaceAll(`"${name}"`,JSON.stringify(url));
 let {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}});
 const names=[...outputText.matchAll(/from ["']([^"']+)["']/g)].map(match=>match[1]);
 for(const name of names)if(!/^(\.|\/|data:|file:)/.test(name))outputText=outputText.replaceAll(JSON.stringify(name),JSON.stringify(import.meta.resolve(name))).replaceAll(`'${name}'`,JSON.stringify(import.meta.resolve(name)));
 return import(inlineModule(outputText));
}
