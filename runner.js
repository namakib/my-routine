// Runs your code against a problem's test cases.
// The page starts this file as a Web Worker, so a slow or endless loop can't freeze the page.
// You don't need to edit this: test cases live in the Supabase test_cases table.
// Your code is TypeScript: vendor/sucrase.js removes the types (keeping line numbers) before it runs.
// Types are not checked, so a type mistake doesn't stop your code from running.

if (typeof importScripts === 'function') importScripts('vendor/sucrase.js');
function toJs(code) {
  if (typeof self === 'undefined' || typeof self.tsToJs !== 'function') return code;
  try { return self.tsToJs(code); }
  catch (e) { throw new Error('TypeScript: ' + String(e.message || e).replace(/\s*\((\d+):(\d+)\)\s*$/, ' (line $1)')); }
}

function ListNode(val, next) {
  this.val = val === undefined ? 0 : val;
  this.next = next === undefined ? null : next;
}
function toList(arr, pos) {
  const nodes = arr.map((v) => new ListNode(v));
  nodes.forEach((n, i) => { n.next = nodes[i + 1] || null; });
  if (pos >= 0 && nodes.length) nodes[nodes.length - 1].next = nodes[pos];
  return nodes[0] || null;
}
function fromList(head) {
  const out = [];
  for (let i = 0; head && i < 10000; i++) { out.push(head.val); head = head.next; }
  return out;
}
function TreeNode(val, left, right) {
  this.val = val === undefined ? 0 : val;
  this.left = left === undefined ? null : left;
  this.right = right === undefined ? null : right;
}
// LeetCode-style level order: [3,9,20,null,null,15,7]
function toTree(arr) {
  if (!Array.isArray(arr) || !arr.length || arr[0] === null) return null;
  const root = new TreeNode(arr[0]);
  const queue = [root];
  let i = 1;
  while (queue.length && i < arr.length) {
    const node = queue.shift();
    if (i < arr.length && arr[i] !== null) { node.left = new TreeNode(arr[i]); queue.push(node.left); }
    i++;
    if (i < arr.length && arr[i] !== null) { node.right = new TreeNode(arr[i]); queue.push(node.right); }
    i++;
  }
  return root;
}
function fromTree(root) {
  const out = [], queue = [root];
  while (queue.length && out.length < 10000) {
    const node = queue.shift();
    if (node) { out.push(node.val); queue.push(node.left, node.right); }
    else out.push(null);
  }
  while (out.length && out[out.length - 1] === null) out.pop();
  return out;
}
function findNode(root, val) {
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    if (!node) continue;
    if (node.val === val) return node;
    stack.push(node.left, node.right);
  }
  return new TreeNode(val);
}
function show(v) {
  if (v === undefined) return 'undefined';
  if (typeof v === 'string') return JSON.stringify(v);
  try { return JSON.stringify(v); } catch (e) { return String(v); }
}
const byJson = (a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : JSON.stringify(a) > JSON.stringify(b) ? 1 : 0);
// The database reorders object keys, so { h: 1, e: 1 } and { e: 1, h: 1 } must count as equal. Array order still matters.
function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (Object.prototype.toString.call(v) !== '[object Object]' || typeof v.toJSON === 'function') return v;
  return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]));
}
function same(got, want, how, input) {
  // Problems with more than one right answer
  if (how === 'peak') { const a = input; const i = got; return Number.isInteger(i) && i >= 0 && i < a.length && (i === 0 || a[i] > a[i - 1]) && (i === a.length - 1 || a[i] > a[i + 1]); }
  if (how === 'palin') return typeof got === 'string' && got.length === String(want).length && input.includes(got) && got === [...got].reverse().join('');
  if (how === 'approx') return typeof got === 'number' && Math.abs(got - want) < 1e-5;
  if (how === 'unordered') return Array.isArray(got) && show([...got].sort(byJson)) === show([...want].sort(byJson));
  if (how === 'groups') {
    if (!Array.isArray(got) || !got.every(Array.isArray)) return false;
    const norm = (g) => g.map((x) => [...x].sort(byJson)).sort(byJson);
    return show(norm(got)) === show(norm(want));
  }
  if (how === 'parity') {
    if (!Array.isArray(got) || got.length !== input.length) return false;
    const firstOdd = got.findIndex((x) => x % 2 !== 0);
    const evensFirst = firstOdd === -1 || got.slice(firstOdd).every((x) => x % 2 !== 0);
    return evensFirst && show([...got].sort((a, b) => a - b)) === show([...input].sort((a, b) => a - b));
  }
  try { return show(sortKeys(got)) === show(sortKeys(want)); }
  catch (e) { return false; } // an answer that contains itself, like a looped list
}

function runTests(code, test, limit) {
  const logs = [];
  LIVE = logs;
  const fmt = (x) => (typeof x === 'string' ? x : show(x));
  const con = { log: (...a) => logs.push(a.map(fmt).join(' ')) };
  con.info = con.warn = con.error = con.log;
  const name = test.mode === 'class' ? test.cases[0].in[0][0] : test.fn;
  let target;
  try {
    target = new Function('console', 'ListNode', 'TreeNode', '__s', code + '\n;return typeof ' + name + ' !== "undefined" ? ' + name + ' : undefined;')(con, ListNode, TreeNode, __s);
  } catch (e) {
    return { error: e.name + ': ' + e.message, results: [] };
  }
  if (typeof target !== 'function') return { error: 'Could not find "' + name + '". Keep the name the same as in the starter code.', results: [] };

  const cases = limit ? test.cases.slice(0, limit) : test.cases;
  const results = cases.map((c) => {
    const input = JSON.parse(JSON.stringify(c.in));
    const shown = test.mode === 'class' ? input[0].map((op, i) => op + '(' + input[1][i].map(show).join(', ') + ')').join(', ') : input.map(show).join(', ');
    logs.length = 0;
    let got;
    try {
      ARMED = true;
      const args = JSON.parse(JSON.stringify(c.in));
      if (test.mode === 'class') {
        const [ops, a] = args;
        const obj = new target(...a[0]);
        got = [null];
        for (let i = 1; i < ops.length; i++) {
          if (typeof obj[ops[i]] !== 'function') throw new Error('Missing method ' + ops[i] + '()');
          const r = obj[ops[i]](...a[i]);
          got.push(r === undefined ? null : r);
        }
      } else if (test.mode === 'list') {
        const call = test.cycle ? [toList(args[0], args[1])] : args.map((v, i) => ((test.lists || [0]).includes(i) ? toList(v, -1) : v));
        got = target(...call);
        if (test.listOut) got = fromList(got);
      } else if (test.mode === 'tree') {
        const trees = test.trees || [0];
        const call = args.map((v, i) => (trees.includes(i) ? toTree(v) : v));
        (test.nodes || []).forEach((i) => { call[i] = findNode(call[trees[0]], args[i]); });
        got = target(...call);
        if (test.treeOut) got = fromTree(got);
        if (test.valOut) got = got ? got.val : null;
      } else if (test.mode === 'inplace') {
        target(...args);
        got = args[test.arg || 0];
      } else if (test.mode === 'prefix') {
        const k = target(...args);
        got = Array.isArray(args[0]) && typeof k === 'number' ? args[0].slice(0, k) : k;
      } else if (test.mode === 'console') {
        target(...args);
        got = logs.join('\n');
      } else {
        got = target(...args);
      }
    } catch (e) {
      return { input: shown, expected: show(c.out), error: e.name + ': ' + e.message, logs: [...logs], ok: false };
    }
    const ok = c.out === undefined ? null : same(got, c.out, test.compare, c.in[0]);
    return { input: shown, expected: show(c.out), got: test.mode === 'console' ? got : show(got), raw: got, ok, logs: test.mode === 'console' ? [] : [...logs] };
  });
  return { results, total: test.cases.length };
}


/* ---------- Step-by-step tracer for the "Watch it work" animation ----------
   It adds a small __s(line, vars) call before each statement of the code, runs the
   first test case, and records what every variable holds at each step. */
let LIVE = [], ARMED = false, STEPS = [], CALLS = 0;
const NODE_IDS = new WeakMap();
let NEXT_ID = 1;
const nodeId = (n) => { if (!NODE_IDS.has(n)) NODE_IDS.set(n, NEXT_ID++); return NODE_IDS.get(n); };
function snapTree(n, d) {
  if (!n) return null;
  if (d > 6) return { id: nodeId(n), v: '…', l: null, r: null };
  return { id: nodeId(n), v: snapPrim(n.val), l: snapTree(n.left, d + 1), r: snapTree(n.right, d + 1) };
}
const snapPrim = (v) => (v === undefined ? 'undefined' : v === null || typeof v !== 'object' ? v : Array.isArray(v) ? '[…]' : '{…}');
function snap(v, d) {
  if (v === undefined) return { t: 'p', v: 'undefined' };
  if (v === null || typeof v === 'number' || typeof v === 'boolean') return { t: 'p', v };
  if (typeof v === 'bigint') return { t: 'p', v: String(v) };
  if (typeof v === 'string') return { t: 'str', v: v.slice(0, 60), n: v.length };
  if (typeof v !== 'object') return { t: 'p', v: String(v) };
  if (v instanceof ListNode || ('next' in v && 'val' in v && !('left' in v))) {
    const ids = [], vals = [], seen = new Set();
    let n = v, cyc = -1;
    while (n && ids.length < 24) {
      if (seen.has(n)) { cyc = ids.indexOf(nodeId(n)); break; }
      seen.add(n); ids.push(nodeId(n)); vals.push(snapPrim(n.val)); n = n.next;
    }
    return { t: 'l', id: ids[0], ids, v: vals, cyc, more: !!n && cyc < 0 };
  }
  if (v instanceof TreeNode || ('val' in v && 'left' in v && 'right' in v)) return { t: 'tr', id: nodeId(v), tree: snapTree(v, 0) };
  if (d > 2) return { t: 'p', v: Array.isArray(v) ? '[…]' : '{…}' };
  if (Array.isArray(v)) return { t: 'a', v: v.slice(0, 40).map((x) => snap(x, d + 1)), n: v.length };
  if (v instanceof Map) return { t: 'm', v: [...v].slice(0, 24).map(([k, x]) => [snap(k, d + 1), snap(x, d + 1)]), n: v.size };
  if (v instanceof Set) return { t: 's', v: [...v].slice(0, 30).map((x) => snap(x, d + 1)), n: v.size };
  return { t: 'o', v: Object.keys(v).slice(0, 20).filter((k) => typeof v[k] !== 'function').map((k) => [k, snap(v[k], d + 1)]) };
}
function __s(line, f) {
  if (!ARMED) return;
  if (++CALLS > 20000) { ARMED = false; throw new Error('Stopped: too many steps to show'); }
  if (STEPS.length >= 400) return;
  let vars = {};
  try { vars = f(); } catch (e) {}
  const out = {};
  for (const k in vars) {
    const v = vars[k];
    if (typeof v === 'function' || v === globalThis) continue;
    if (k !== 'this' && k in globalThis && globalThis[k] === v) continue;
    out[k] = snap(v, 0);
  }
  STEPS.push({ line, vars: out, out: LIVE.length });
}
const KEYWORDS = new Set('var let const function return if else for while do break continue new class this of in typeof instanceof null undefined true false switch case default try catch finally throw extends super static get set async await yield delete void NaN Infinity console Math'.split(' '));
function paramNames(list, out) {
  let depth = 0, cur = '';
  const parts = [];
  for (const ch of list) {
    if ('[{('.includes(ch)) depth++;
    if (']})'.includes(ch)) depth--;
    if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; } else cur += ch;
  }
  parts.push(cur);
  for (let p of parts) {
    p = p.split('=')[0].trim().replace(/^\.\.\./, '');
    if (/^[\[{]/.test(p)) { p.replace(/[\[\]{}]/g, ' ').split(/[\s,]+/).forEach((x) => { x = x.split(':').pop().trim(); if (/^[A-Za-z_$][\w$]*$/.test(x)) out.add(x); }); }
    else if (/^[A-Za-z_$][\w$]*$/.test(p)) out.add(p);
  }
}
const TK = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(`(?:\\[\s\S]|\$\{[^}]*\}|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(\/(?![*\/])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^\/\\\n\[])+\/[gimsuy]*)|([A-Za-z_$][\w$]*|\d[\w.]*|=>|\.\.\.|\S)/g;
const BAD_FIRST = new Set(['}', ')', ']', 'else', 'catch', 'finally', 'case', 'default', '.', '?', ':', '&', '|', '+', '-', '*', '/', '%', '=', '<', '>', ',', '!', '=>']);
const BLOCK_PREV = new Set([')', '=>', 'else', 'try', 'finally', 'do', '{', ';', '}', undefined]);
function declNames(code, out) {
  const re = /\b(?:let|const|var)\s+/g;
  let m;
  while ((m = re.exec(code))) {
    let i = re.lastIndex, depth = 0, q = null, atStart = true;
    for (; i < code.length; i++) {
      const c = code[i];
      if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
      if (c === '"' || c === "'" || c === '`') { q = c; continue; }
      if ('([{'.includes(c)) { depth++; continue; }
      if (')]}'.includes(c)) { if (--depth < 0) break; continue; }
      if (depth === 0 && (c === ';' || c === '\n')) break;
      if (depth === 0 && c === ',') { atStart = true; continue; }
      if (atStart && /\S/.test(c)) {
        atStart = false;
        const id = /^[A-Za-z_$][\w$]*/.exec(code.slice(i));
        if (id) { out.add(id[0]); i += id[0].length - 1; }
      }
    }
  }
}
function instrument(code) {
  const names = new Set();
  code.replace(/\b(?:let|const|var)\s+([A-Za-z_$][\w$]*)/g, (m, n) => names.add(n));
  declNames(code, names);
  code.replace(/\b(?:let|const|var)\s*([\[{][^=;]*?[\]}])\s*=/g, (m, n) => paramNames(n, names));
  code.replace(/function\s*[\w$]*\s*\(([^)]*)\)/g, (m, p) => paramNames(p, names));
  code.replace(/\(([^()]*)\)\s*=>/g, (m, p) => paramNames(p, names));
  code.replace(/([A-Za-z_$][\w$]*)\s*=>/g, (m, p) => names.add(p));
  code.replace(/^\s*(?:static\s+)?(?:get\s+|set\s+)?([A-Za-z_$][\w$]*)\s*\(([^)]*)\)\s*\{/gm, (m, f, p) => { if (!KEYWORDS.has(f)) paramNames(p, names); });
  code.replace(/\bcatch\s*\(\s*([A-Za-z_$][\w$]*)/g, (m, n) => names.add(n));
  for (const k of KEYWORDS) names.delete(k);
  const list = [...names];
  if (/\bthis\./.test(code)) list.push('this');
  const grab = '() => { const __o = {}; ' + list.map((n) => 'try { __o[' + JSON.stringify(n) + '] = ' + n + '; } catch (__e) {}').join(' ') + ' return __o; }';
  // tokens
  const toks = [];
  let m, prevSig;
  TK.lastIndex = 0;
  while ((m = TK.exec(code))) {
    if (m[3]) {
      const ok = prevSig === undefined || /^[=(,:\[!&|?{};+\-*%<>~^]$/.test(prevSig) || prevSig === 'return' || prevSig === 'typeof';
      if (!ok) { toks.push({ s: m.index, e: m.index + 1, v: '/', sig: true }); prevSig = '/'; TK.lastIndex = m.index + 1; continue; }
    }
    const sig = !m[1];
    const v = m[2] ? '"' : m[3] ? '/re/' : m[0];
    toks.push({ s: m.index, e: m.index + m[0].length, v, sig });
    if (sig) prevSig = v;
  }
  const lines = code.split('\n');
  const starts = [];
  { let p = 0; for (const l of lines) { starts.push(p); p += l.length + 1; } }
  const stack = [];
  let ti = 0, prev;
  const eat = (t) => {
    if (!t.sig) return;
    const v = t.v;
    if (v === '(' || v === '[') stack.push('p');
    else if (v === '{') stack.push(BLOCK_PREV.has(prev) ? 'b' : 'o');
    else if (v === ')' || v === ']' || v === '}') stack.pop();
    prev = v;
  };
  const out = [];
  lines.forEach((line, L) => {
    const ls = starts[L], le = ls + line.length;
    while (ti < toks.length && toks[ti].e <= ls) eat(toks[ti++]);
    const spanning = ti < toks.length && toks[ti].s < ls;
    let first;
    for (let k = ti; k < toks.length && toks[k].s <= le; k++) if (toks[k].sig) { first = toks[k].v; break; }
    const top = stack[stack.length - 1];
    const ok = !spanning && first !== undefined && (!top || top === 'b') && (prev === undefined || prev === ';' || prev === '{' || prev === '}') && !BAD_FIRST.has(first) && !(first === 'while' && prev === '}');
    if (ok) {
      const ind = line.match(/^\s*/)[0];
      out.push(ind + '__s(' + (L + 1) + ', ' + grab + '); ' + line.slice(ind.length));
    } else out.push(line);
  });
  return out.join('\n');
}
function runTrace(code, test) {
  STEPS = []; CALLS = 0; ARMED = false;
  let inst;
  try { inst = instrument(code); } catch (e) { return { error: 'Could not prepare the animation: ' + e.message, steps: [] }; }
  const one = { ...test, cases: test.cases.slice(0, 1) };
  let r;
  try { r = runTests(inst, one, 0); } catch (e) { r = { error: e.message, results: [] }; }
  ARMED = false;
  const c = r.results && r.results[0];
  return { steps: STEPS, input: c ? c.input : '', got: c && !c.error ? c.got : null, ok: c ? c.ok : null, error: r.error || (c && c.error) || null, logs: [...LIVE], mode: test.mode || 'return', cut: CALLS > STEPS.length };
}

if (typeof module !== 'undefined') module.exports = { runTests, runTrace, instrument };
else self.onmessage = (e) => {
  let code;
  try { code = toJs(e.data.code); }
  catch (err) { self.postMessage(e.data.trace ? { error: err.message, steps: [] } : { error: err.message, results: [] }); return; }
  if (e.data.trace) { self.postMessage(runTrace(code, e.data.test)); return; }
  const r = runTests(code, e.data.test, e.data.limit);
  r.results.forEach((x) => { delete x.raw; });
  self.postMessage(r);
};
