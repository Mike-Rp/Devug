import ts from "npm:typescript@5.7.3";
export type SourceFiles = Record<string, string>;
type Node = {
  id: string;
  label: string;
  kind: "page" | "table" | "service";
  file?: string;
  columns?: string[];
  source_hash?: string;
};
type Edge = { id: string; source: string; target: string; label?: string };
type Graph = { nodes: Node[]; edges: Edge[]; warnings?: string[] };
const literal = (node: ts.Node | undefined) =>
  node && ts.isStringLiteralLike(node) ? node.text : null;
const property = (object: ts.ObjectLiteralExpression, key: string) =>
  object.properties.find(
    (p) => ts.isPropertyAssignment(p) && p.name.getText().replace(/["']/g, "") === key,
  ) as ts.PropertyAssignment | undefined;
const routePath = (parent: string, path: string) =>
  (
    "/" + (path.startsWith("/") ? path : parent + "/" + path).split("/").filter(Boolean).join("/")
  ).replace(/\/$/, "") || "/";
const tableName = (name: string) => {
  const clean = name.replace(/"/g, "");
  return clean.includes(".") ? clean : `public.${clean}`;
};
const namePattern = '(?:"[^"]+"|[a-zA-Z_][\\w$]*)(?:\\.(?:"[^"]+"|[a-zA-Z_][\\w$]*))?';
export function splitSql(source: string, delimiter = ";"): string[] {
  const result: string[] = [];
  let text = "",
    depth = 0,
    quote = "";
  for (let i = 0; i < source.length; i++) {
    const c = source[i],
      next = source[i + 1];
    if (quote) {
      text += c;
      if (c === quote) {
        if (next === quote) {
          text += next;
          i++;
        } else quote = "";
      }
      continue;
    }
    if (c === "-" && next === "-") {
      while (i < source.length && source[i] !== "\n") i++;
      text += " ";
      continue;
    }
    if (c === "/" && next === "*") {
      let nested = 1;
      i += 2;
      while (i < source.length && nested) {
        if (source[i] === "/" && source[i + 1] === "*") {
          nested++;
          i += 2;
        } else if (source[i] === "*" && source[i + 1] === "/") {
          nested--;
          i += 2;
        } else i++;
      }
      i--;
      text += " ";
      continue;
    }
    if (c === "$") {
      const tag = source.slice(i).match(/^\$(?:[a-zA-Z_]\w*)?\$/)?.[0];
      if (tag) {
        const end = source.indexOf(tag, i + tag.length);
        if (end >= 0) {
          text += "''";
          i = end + tag.length - 1;
          continue;
        }
      }
    }
    if (c === "'" || c === '"') {
      quote = c;
      text += c;
      continue;
    }
    if (c === "(") depth++;
    if (c === ")") depth--;
    if (c === delimiter && depth === 0) {
      if (text.trim()) result.push(text.trim());
      text = "";
    } else text += c;
  }
  if (text.trim()) result.push(text.trim());
  return result;
}
export function databaseGraph(files: SourceFiles): Graph {
  const tables = new Map<string, Node>(),
    edges: Edge[] = [],
    warnings: string[] = [];
  const ensure = (name: string, file: string) => {
    const key = tableName(name);
    if (!tables.has(key))
      tables.set(key, {
        id: `table:${key}`,
        label: key.replace(/^public\./, ""),
        kind: "table",
        file,
        columns: [],
      });
    return tables.get(key)!;
  };
  const definition = (entry: string, node: Node, file: string) => {
    const column = entry.match(/^\s*("[^"]+"|[a-zA-Z_]\w*)\s+([\s\S]+)$/);
    const isConstraint = /^(constraint|primary|foreign|unique|check|exclude)\b/i.test(entry.trim());
    if (column && !isConstraint) {
      const columnName = column[1].replace(/"/g, ""),
        type = column[2].split(
          /\s+(?:not|null|default|references|primary|unique|check|generated|constraint)\b/i,
        )[0];
      if (!node.columns!.some((item) => item.startsWith(columnName + " ")))
        node.columns!.push(`${columnName} ${type.trim()}`);
    }
    const reference = entry.match(
      new RegExp("references\\s+(" + namePattern + ")\\s*(?:\\(([^)]+)\\))?", "i"),
    );
    if (reference) {
      const target = ensure(reference[1], file),
        label = isConstraint
          ? (entry.match(/foreign\s+key\s*\(([^)]+)\)/i)?.[1] ?? "FK")
          : (column?.[1] ?? "FK");
      edges.push({
        id: `fk:${node.id}:${target.id}:${label}`,
        source: node.id,
        target: target.id,
        label: label.replace(/"/g, ""),
      });
    }
  };
  for (const [file, source] of Object.entries(files)
    .filter(([file]) => /(?:^|\/)supabase\/migrations\/.*\.sql$/i.test(file))
    .sort(([a], [b]) => a.localeCompare(b))) {
    for (const statement of splitSql(source)) {
      const create = statement.match(
        new RegExp(
          "^create\\s+(?:unlogged\\s+)?table\\s+(?:if\\s+not\\s+exists\\s+)?(" +
            namePattern +
            ")\\s*\\(([\\s\\S]*)\\)\\s*(?:;)?$",
          "i",
        ),
      );
      if (create) {
        const node = ensure(create[1], file);
        node.file = file;
        for (const entry of splitSql(create[2], ",")) definition(entry, node, file);
        continue;
      }
      const alter = statement.match(
        new RegExp(
          "^alter\\s+table\\s+(?:only\\s+)?(?:if\\s+exists\\s+)?(" +
            namePattern +
            ")\\s+([\\s\\S]+)$",
          "i",
        ),
      );
      if (alter) {
        for (const operation of splitSql(alter[2], ",")) {
          if (/^add\s+(?:column\s+)?/i.test(operation)) {
            const node = ensure(alter[1], file);
            definition(
              operation.replace(/^add\s+(?:column\s+)?(?:if\s+not\s+exists\s+)?/i, ""),
              node,
              file,
            );
          }
          const drop = operation.match(/^drop\s+column\s+(?:if\s+exists\s+)?("[^"]+"|\w+)/i);
          if (drop) {
            const node = tables.get(tableName(alter[1]));
            if (node)
              node.columns = node.columns!.filter(
                (column) => !column.startsWith(drop[1].replace(/"/g, "") + " "),
              );
          }
        }
      }
      const drop = statement.match(
        new RegExp("^drop\\s+table\\s+(?:if\\s+exists\\s+)?(" + namePattern + ")", "i"),
      );
      if (drop) tables.delete(tableName(drop[1]));
      if (/^create\s+table\b/i.test(statement) && !create)
        warnings.push(`Review unsupported table definition in ${file}`);
    }
  }
  const nodes = [...tables.values()];
  return {
    nodes,
    edges: [
      ...new Map(
        edges
          .filter(
            (edge) =>
              nodes.some((n) => n.id === edge.source) && nodes.some((n) => n.id === edge.target),
          )
          .map((edge) => [edge.id, edge]),
      ).values(),
    ],
    warnings,
  };
}
export function pagesGraph(files: SourceFiles): Graph {
  const pages = new Map<string, Node>(),
    links: { from: string; to: string; file: string }[] = [];
  const add = (path: string, file: string) => {
    const route = routePath("", path);
    if (!pages.has(route))
      pages.set(route, { id: `page:${route}`, label: route, kind: "page", file });
    return route;
  };
  for (const [file, source] of Object.entries(files))
    if (/\.[cm]?[jt]sx?$/.test(file)) {
      const routingFile =
        /(?:route|routes|router|app)\.[jt]sx?$/i.test(file) ||
        /from\s+['"]react-router/.test(source);
      const app = file.match(/^(?:src\/)?app\/(.*)page\.[jt]sx?$/),
        next = file.match(/^(?:src\/)?pages\/(.*)\.[jt]sx?$/);
      let own: string | undefined;
      if (app && !app[1].split("/").some((segment) => segment.startsWith("_")))
        own = add(
          "/" +
            app[1]
              .split("/")
              .filter((segment) => segment && !segment.startsWith("@") && !/^\(.*\)$/.test(segment))
              .join("/"),
          file,
        );
      else if (next && !/^(api\/|_app$|_document$|_error$)/.test(next[1]))
        own = add("/" + next[1].replace(/(?:^|\/)index$/, ""), file);
      const tree = ts.createSourceFile(
        file,
        source,
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.TSX,
      );
      const imports = new Map<string, string>();
      for (const statement of tree.statements)
        if (ts.isImportDeclaration(statement)) {
          const path = literal(statement.moduleSpecifier),
            name = statement.importClause?.name?.text;
          if (path && name && path.startsWith(".")) {
            const base = file.split("/").slice(0, -1);
            for (const part of path.split("/")) {
              if (part === "..") base.pop();
              else if (part !== ".") base.push(part);
            }
            const root = base.join("/"),
              resolved = [
                root,
                ...[".tsx", ".jsx", ".ts", ".js", "/index.tsx", "/index.jsx"].map(
                  (ext) => root + ext,
                ),
              ].find((path) => path in files);
            if (resolved) imports.set(name, resolved);
          }
        }
      const walk = (node: ts.Node, parent = "") => {
        if (routingFile && ts.isObjectLiteralExpression(node)) {
          const path = literal(property(node, "path")?.initializer),
            index = property(node, "index")?.initializer.kind === ts.SyntaxKind.TrueKeyword;
          if (path !== null || index) {
            const route = add(routePath(parent, path ?? ""), file),
              element = property(node, "element")?.initializer,
              component =
                element &&
                (ts.isJsxElement(element)
                  ? element.openingElement.tagName.getText()
                  : ts.isJsxSelfClosingElement(element)
                    ? element.tagName.getText()
                    : "");
            if (component && imports.has(component))
              pages.get(route)!.file = imports.get(component);
            const children = property(node, "children")?.initializer;
            if (children) {
              walk(children, route);
              return;
            }
          }
        }
        const jsx = ts.isJsxElement(node)
          ? node.openingElement
          : ts.isJsxSelfClosingElement(node)
            ? node
            : undefined;
        if (jsx) {
          const tag = jsx.tagName.getText(),
            attr = (name: string) =>
              jsx.attributes.properties.find(
                (p) => ts.isJsxAttribute(p) && p.name.getText() === name,
              ) as ts.JsxAttribute | undefined;
          const href = attr("href") ?? attr("to"),
            value = href?.initializer,
            to =
              value &&
              (ts.isStringLiteral(value)
                ? value.text
                : ts.isJsxExpression(value)
                  ? literal(value.expression)
                  : null);
          if (to?.startsWith("/"))
            links.push({ from: own ?? parent, to: to.split(/[?#]/)[0], file });
          if (tag === "Route") {
            const value = attr("path")?.initializer,
              path =
                value &&
                (ts.isStringLiteral(value)
                  ? value.text
                  : ts.isJsxExpression(value)
                    ? literal(value.expression)
                    : null);
            const route =
              path !== null && path !== undefined ? add(routePath(parent, path), file) : parent;
            const element = attr("element")?.initializer;
            if (
              element &&
              ts.isJsxExpression(element) &&
              element.expression &&
              ts.isJsxSelfClosingElement(element.expression)
            ) {
              const component = element.expression.tagName.getText();
              if (imports.has(component) && pages.has(route))
                pages.get(route)!.file = imports.get(component);
            }
            if (ts.isJsxElement(node)) {
              node.children.forEach((child) => walk(child, route));
              return;
            }
          }
        }
        // Small hash/History routers often keep the route names in a ROUTES Set.
        if (
          ts.isVariableDeclaration(node) &&
          node.name.getText() === "ROUTES" &&
          node.initializer &&
          ts.isNewExpression(node.initializer)
        ) {
          const list = node.initializer.arguments?.[0];
          if (list && ts.isArrayLiteralExpression(list))
            for (const entry of list.elements) {
              const route = literal(entry);
              if (route && !["landing", "login", "join"].includes(route)) add("/" + route, file);
            }
        }
        ts.forEachChild(node, (child) => walk(child, parent));
      };
      walk(tree);
    }
  const nodes = [...pages.values()],
    edges: Edge[] = [];
  for (const link of links) {
    const target = pages.get(link.to),
      source = pages.get(link.from) ?? nodes.find((node) => node.file === link.file);
    if (source && target && source !== target)
      edges.push({ id: `link:${source.id}:${target.id}`, source: source.id, target: target.id });
  }
  return {
    nodes,
    edges: [...new Map(edges.map((edge) => [edge.id, edge])).values()],
    warnings: nodes.length
      ? []
      : ["No static page routes were found. Dynamic runtime routes may need a hand-written flow."],
  };
}
export function architectureGraph(files: SourceFiles): Graph {
  const nodes: Node[] = [],
    edges: Edge[] = [];
  let deps: Record<string, unknown> = {};
  const packageFile =
    Object.keys(files).find((file) => file === "package.json") ??
    Object.keys(files).find((file) => file.endsWith("/package.json"));
  try {
    const pkg = JSON.parse(files[packageFile ?? ""] ?? "{}");
    deps = { ...pkg.dependencies, ...pkg.devDependencies };
  } catch {
    /* Invalid package files appear as an unknown frontend. */
  }
  const stack = deps.next
    ? "Next.js"
    : deps["react-native"]
      ? "React Native"
      : deps.expo
        ? "Expo"
        : deps.react
          ? "React"
          : deps.vue
            ? "Vue"
            : deps.svelte
              ? "Svelte"
              : deps.astro
                ? "Astro"
                : "Frontend";
  nodes.push({ id: "service:frontend", label: stack, kind: "service", file: packageFile });
  const service = (id: string, label: string, file?: string, parent = "service:frontend") => {
    if (nodes.some((n) => n.id === id)) return;
    nodes.push({ id, label, kind: "service", file });
    edges.push({ id: `architecture:${parent}:${id}`, source: parent, target: id });
  };
  if (
    deps["@supabase/supabase-js"] ||
    Object.keys(files).some((file) => file.startsWith("supabase/"))
  ) {
    service("service:supabase", "Supabase", "supabase/config.toml");
    service(
      "service:database",
      "PostgreSQL",
      Object.keys(files).find((file) => file.includes("supabase/migrations/")),
      "service:supabase",
    );
    if (Object.values(files).some((source) => /storage\.from|storage\.buckets/.test(source)))
      service(
        "service:storage",
        "Storage",
        Object.keys(files).find((file) => /storage\.from|storage\.buckets/.test(files[file])),
        "service:supabase",
      );
    if (Object.keys(files).some((file) => file.startsWith("supabase/functions/")))
      service(
        "service:functions",
        "Edge Functions",
        Object.keys(files).find((file) => file.startsWith("supabase/functions/")),
        "service:supabase",
      );
  }
  for (const [file, source] of Object.entries(files).filter(([file]) => /\.[jt]sx?$/.test(file)))
    for (const match of source.matchAll(/fetch\s*\(\s*['"`](https:\/\/[^/'"`$\s]+)/g)) {
      try {
        const host = new URL(match[1]).hostname;
        if (!host.endsWith("supabase.co") && !host.endsWith(".invalid"))
          service(`service:api:${host}`, host, file);
      } catch {}
    }
  return { nodes, edges };
}
export function analyzeRepository(files: SourceFiles) {
  return {
    pages: pagesGraph(files),
    database: databaseGraph(files),
    architecture: architectureGraph(files),
  };
}
