/**
 * Tiny, dependency-free template engine (prototype tool; throw it away when moving to WordPress/Contentful).
 *
 * Syntax (deliberately close to what PHP template parts / component props look like):
 *   {{ path.to.value }}                escaped output (throws if undefined -> catches typos)
 *   {{{ helper arg key=value }}}       raw (unescaped) output, used for helpers that return HTML
 *   {{ helper "string" path key=val }} helper call (t, url, asset, date, ...)
 *   {{> partial-name key=value }}      include src/partials/partial-name.html with extra params
 *   {{#if expr}} ... {{else}} ... {{/if}}      also {{#unless expr}}
 *   {{#each list as item}} ... {{else}} ... {{/each}}   (inside: `loop.index`, `loop.first`, `loop.last`, `loop.length`)
 *   {{! comment }}
 *
 * Partials inherit the caller's scope (like WordPress template parts see globals) and may be given extra params.
 */

const TAG_RE = /\{\{\{([\s\S]*?)\}\}\}|\{\{([\s\S]*?)\}\}/g;
const TOKEN_RE = /([A-Za-z_][\w-]*)=("(?:[^"\\]|\\.)*"|'[^']*'|[^\s"']+)|("(?:[^"\\]|\\.)*")|('[^']*')|(\S+)/g;

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseValue(token) {
  if (token[0] === '"') return { lit: token.slice(1, -1).replace(/\\"/g, '"') };
  if (token[0] === "'") return { lit: token.slice(1, -1) };
  if (/^-?\d+(\.\d+)?$/.test(token)) return { lit: Number(token) };
  if (token === 'true') return { lit: true };
  if (token === 'false') return { lit: false };
  if (token === 'null') return { lit: null };
  return { path: token };
}

function parseExpr(source) {
  const args = [];
  const hash = {};
  let head = null;
  let m;
  TOKEN_RE.lastIndex = 0;
  while ((m = TOKEN_RE.exec(source))) {
    if (m[1]) {
      hash[m[1]] = parseValue(m[2]);
    } else {
      const token = m[3] || m[4] || m[5];
      if (head === null && !m[3] && !m[4]) head = token;
      else args.push(parseValue(token));
    }
  }
  return { head, args, hash };
}

export function parse(source, name = 'template') {
  const root = { type: 'root', children: [] };
  const stack = [{ node: root, list: root.children }];
  const top = () => stack[stack.length - 1];
  const fail = (msg, line) => {
    throw new Error(`${name}:${line}: ${msg}`);
  };
  let last = 0;
  let m;
  TAG_RE.lastIndex = 0;
  while ((m = TAG_RE.exec(source))) {
    const line = source.slice(0, m.index).split('\n').length;
    if (m.index > last) top().list.push({ type: 'text', value: source.slice(last, m.index) });
    last = TAG_RE.lastIndex;
    const raw = m[1] !== undefined;
    const inner = (m[1] ?? m[2]).trim();
    if (inner.startsWith('!')) continue;

    if (inner.startsWith('#if ') || inner.startsWith('#unless ')) {
      const negate = inner.startsWith('#unless ');
      const node = { type: 'if', negate, expr: parseExpr(inner.replace(/^#\w+\s+/, '')), then: [], else: [], line };
      top().list.push(node);
      stack.push({ node, list: node.then });
    } else if (inner.startsWith('#each ')) {
      const em = /^#each\s+(.+?)\s+as\s+([A-Za-z_]\w*)$/.exec(inner);
      if (!em) fail('Invalid #each (expected: #each list as item)', line);
      const node = { type: 'each', expr: parseExpr(em[1]), as: em[2], body: [], else: [], line };
      top().list.push(node);
      stack.push({ node, list: node.body });
    } else if (inner === 'else') {
      const frame = top();
      if (frame.node.type !== 'if' && frame.node.type !== 'each') fail('{{else}} outside a block', line);
      frame.list = frame.node.else;
    } else if (inner.startsWith('/')) {
      const kind = inner.slice(1);
      const frame = stack.pop();
      if (!frame || frame.node.type !== kind) fail(`Unexpected {{${inner}}}`, line);
    } else if (inner.startsWith('>')) {
      const expr = parseExpr(inner.slice(1).trim());
      top().list.push({ type: 'partial', name: expr.head, hash: expr.hash, line });
    } else {
      top().list.push({ type: 'var', expr: parseExpr(inner), raw, line, source: inner });
    }
  }
  if (last < source.length) top().list.push({ type: 'text', value: source.slice(last) });
  if (stack.length !== 1) fail(`Unclosed {{#${stack[stack.length - 1].node.type}}} block`, stack[stack.length - 1].node.line);
  return { name, children: root.children };
}

export function lookup(scope, path) {
  if (path === 'this') return scope;
  let cur = scope;
  for (const part of path.split('.')) {
    if (cur === undefined || cur === null) return undefined;
    cur = cur[part];
  }
  return cur;
}

const truthy = (v) => (Array.isArray(v) ? v.length > 0 : Boolean(v));

/**
 * @param {object} env { helpers, getPartial(name) -> parsed template }
 */
export function render(template, scope, env) {
  const out = [];
  renderNodes(template.children, scope, env, out, template.name);
  return out.join('');
}

function evalValue(v, scope) {
  return 'lit' in v ? v.lit : lookup(scope, v.path);
}

function evalHash(hash, scope) {
  const result = {};
  for (const [k, v] of Object.entries(hash)) result[k] = evalValue(v, scope);
  return result;
}

function evalExpr(expr, scope, env, where) {
  const { head, args, hash } = expr;
  if (head === null) throw new Error(`${where}: empty expression`);
  const helper = env.helpers[head];
  if (helper) {
    return helper(
      args.map((a) => evalValue(a, scope)),
      evalHash(hash, scope),
      scope,
    );
  }
  if (args.length || Object.keys(hash).length) throw new Error(`${where}: unknown helper "${head}"`);
  return lookup(scope, head);
}

function renderNodes(nodes, scope, env, out, name) {
  for (const node of nodes) {
    const where = `${name}:${node.line ?? '?'}`;
    switch (node.type) {
      case 'text':
        out.push(node.value);
        break;
      case 'var': {
        const v = evalExpr(node.expr, scope, env, where);
        if (v === undefined) throw new Error(`${where}: "${node.source}" is undefined`);
        const s = v === null ? '' : String(v);
        out.push(node.raw ? s : escapeHtml(s));
        break;
      }
      case 'if': {
        const ok = truthy(evalExpr(node.expr, scope, env, where)) !== node.negate;
        renderNodes(ok ? node.then : node.else, scope, env, out, name);
        break;
      }
      case 'each': {
        const list = evalExpr(node.expr, scope, env, where);
        if (!Array.isArray(list)) throw new Error(`${where}: #each expects an array`);
        if (list.length === 0) {
          renderNodes(node.else, scope, env, out, name);
          break;
        }
        list.forEach((item, i) => {
          const child = Object.create(scope);
          child[node.as] = item;
          child.loop = { index: i, number: i + 1, first: i === 0, last: i === list.length - 1, length: list.length };
          renderNodes(node.body, child, env, out, name);
        });
        break;
      }
      case 'partial': {
        const partial = env.getPartial(node.name);
        const child = Object.create(scope);
        Object.assign(child, evalHash(node.hash, scope));
        renderNodes(partial.children, child, env, out, partial.name);
        break;
      }
      default:
        throw new Error(`${where}: unknown node ${node.type}`);
    }
  }
}
