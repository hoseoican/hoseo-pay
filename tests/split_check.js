// 파일 나누기 전후의 index.html 이 같은 동작을 하는지 대조한다(주석 · 빈 줄은 보지 않음).
//   node check.js 이전.html 이후.html
// 근거: 한 <script> 안에서 최상위 함수 선언은 위치와 상관없이 먼저 만들어진다(이름이 겹치지 않으면).
//   그래서 ① 함수 선언은 모음이 같으면 되고 ② 나머지 최상위 문장은 순서가 같아야 한다.
//   ②에서 순서가 바뀐 쌍이 있으면, 서로 순서가 상관없는 종류일 때만 통과시킨다(아래 commute).
const fs = require('fs');
let acorn;
try {
  acorn = require('acorn');
} catch (e) {
  console.log('acorn 이 필요합니다: cd tests && npm i acorn@8 (다른 시험 패키지와 한 줄에 함께)');
  process.exit(2);
}
const mainScript = html => {
  const re = /<script>([\s\S]*?)<\/script>/g;
  let m,
    best = null;
  while ((m = re.exec(html))) if (m[1].includes('const APP_VERSION')) best = m;
  return best;
};
const FN = new Set(['FunctionExpression', 'ArrowFunctionExpression', 'FunctionDeclaration']);
function patNames(p, out) {
  if (!p) return out;
  if (p.type === 'Identifier') out.add(p.name);
  else if (p.type === 'ObjectPattern') p.properties.forEach(q => patNames(q.value || q.argument, out));
  else if (p.type === 'ArrayPattern') p.elements.forEach(q => patNames(q, out));
  else if (p.type === 'AssignmentPattern') patNames(p.left, out);
  else if (p.type === 'RestElement') patNames(p.argument, out);
  return out;
}
// 그 문장이 실행되는 순간(불러올 때) 읽거나 쓰는 이름: 함수 몸통 안은 나중에 실행되므로 세지 않음
function loadRefs(n, out = new Set()) {
  if (!n || typeof n.type !== 'string') return out;
  if (FN.has(n.type) || n.type === 'ClassExpression' || n.type === 'ClassDeclaration') return out;
  if (n.type === 'Identifier') {
    out.add(n.name);
    return out;
  }
  if (n.type === 'MemberExpression') {
    loadRefs(n.object, out);
    if (n.computed) loadRefs(n.property, out);
    return out;
  }
  if (n.type === 'Property') {
    if (n.computed) loadRefs(n.key, out);
    loadRefs(n.value, out);
    return out;
  }
  if (n.type === 'VariableDeclarator') {
    loadRefs(n.init, out);
    return out;
  }
  for (const k of Object.keys(n)) {
    const v = n[k];
    if (Array.isArray(v)) v.forEach(x => x && typeof x.type === 'string' && loadRefs(x, out));
    else if (v && typeof v.type === 'string') loadRefs(v, out);
  }
  return out;
}
const pureInit = e =>
  !e ||
  e.type === 'Literal' ||
  FN.has(e.type) ||
  (e.type === 'TemplateLiteral' && !e.expressions.length) ||
  (e.type === 'ArrayExpression' && e.elements.every(x => x && x.type !== 'SpreadElement' && pureInit(x))) ||
  (e.type === 'ObjectExpression' && e.properties.every(p => p.type === 'Property' && !p.computed && pureInit(p.value))) ||
  (e.type === 'UnaryExpression' && ['-', '+', '!'].includes(e.operator) && pureInit(e.argument)) ||
  (e.type === 'NewExpression' && e.callee.type === 'Identifier' && ['Map', 'Set', 'WeakMap'].includes(e.callee.name) && !e.arguments.length);
const READERS = new Set(['lsJson', 'lsGet']); // 브라우저 설정을 읽기만 하는 함수
function describe(node, src) {
  const text = src.slice(node.start, node.end),
    o = { text, kind: 'other', decl: new Set(), refs: loadRefs(node), key: '' };
  if (node.type === 'VariableDeclaration') {
    node.declarations.forEach(d => patNames(d.id, o.decl));
    const bad = node.declarations.filter(d => !pureInit(d.init));
    o.kind = !bad.length
      ? 'pure'
      : bad.every(
            d =>
              d.init.type === 'CallExpression' &&
              d.init.callee.type === 'Identifier' &&
              READERS.has(d.init.callee.name) &&
              d.init.arguments.every(pureInit)
          )
        ? 'read'
        : 'eval';
  } else if (node.type === 'ClassDeclaration') {
    o.decl.add(node.id.name);
    o.kind = 'eval';
  } else if (node.type === 'ExpressionStatement' && node.expression.type === 'CallExpression') {
    const c = node.expression,
      a0 = c.arguments[0],
      str = a0 && a0.type === 'Literal' && typeof a0.value === 'string';
    if (c.callee.type === 'MemberExpression' && !c.callee.computed && c.callee.property.name === 'addEventListener' && str) {
      o.kind = 'listen';
      o.key =
        src.slice(c.callee.object.start, c.callee.object.end).replace(/\s+/g, '') +
        '|' +
        a0.value +
        (c.arguments[2] ? '|' + src.slice(c.arguments[2].start, c.arguments[2].end) : '');
    } else if (c.callee.type === 'Identifier' && c.callee.name === 'onPaper' && str) {
      o.kind = 'listen';
      o.key = "$('paper')|" + a0.value;
    } else if (/^idb\s*\.get\('drafts'\)\s*\.then\(/.test(text)) o.kind = 'kick'; // 저장된 기안 읽기 시작(결과는 스크립트가 끝난 뒤에 옴)
  }
  return o;
}
function parse(file) {
  const html = fs.readFileSync(file, 'utf8'),
    m = mainScript(html),
    src = m[1];
  const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script' });
  const F = [],
    N = [];
  ast.body.forEach(n => (n.type === 'FunctionDeclaration' ? F.push({ name: n.id.name, text: src.slice(n.start, n.end) }) : N.push(describe(n, src))));
  return { F, N, outside: html.slice(0, m.index) + '<script></script>' + html.slice(m.index + m[0].length), total: ast.body.length };
}
const hit = (a, b) => [...a].some(x => b.has(x));
function commute(A, B) {
  if (hit(A.refs, B.decl) || hit(B.refs, A.decl)) return 'X 이름을 서로 씀';
  if (A.kind === 'pure' || B.kind === 'pure') return '값만 정하는 선언';
  const k = [A.kind, B.kind].sort().join('+');
  if (k === 'listen+listen') return A.key !== B.key ? '서로 다른 곳의 눌림 처리 등록' : 'X 같은 곳 · 같은 종류의 눌림 처리 순서';
  if (k === 'listen+read' || k === 'read+read') return '설정 읽기 · 눌림 처리 등록';
  if (k === 'kick+listen' || k === 'kick+read') return '기안 읽기 시작 · 등록/설정 읽기';
  return 'X ' + k;
}
const [a, b] = process.argv
  .slice(2)
  .filter(x => x[0] !== '-')
  .map(parse);
let ok = true;
const fail = s => {
  ok = false;
  console.log('실패: ' + s);
};
// 0. 스크립트 밖(HTML · CSS)
if (a.outside !== b.outside) fail('스크립트 밖(HTML · CSS)이 다름');
// 1. 함수 선언
const names = L => L.map(f => f.name),
  dup = L => names(L).filter((n, i, A) => A.indexOf(n) !== i);
if (dup(a.F).length || dup(b.F).length) fail('같은 이름의 최상위 함수: ' + [...new Set([...dup(a.F), ...dup(b.F)])].join(', '));
const fa = new Map(a.F.map(f => [f.name, f.text])),
  fb = new Map(b.F.map(f => [f.name, f.text]));
const fdiff = [...new Set([...fa.keys(), ...fb.keys()])].filter(n => fa.get(n) !== fb.get(n));
if (fdiff.length) fail('내용이 다르거나 한쪽에만 있는 함수: ' + fdiff.join(', '));
// 2. 나머지 최상위 문장: 같은 글은 나온 순서대로 짝지음
const seen = new Map(),
  idOf = t => {
    const k = (seen.get(t) || 0) + 1;
    seen.set(t, k);
    return t + '\u0000' + k;
  };
const ida = a.N.map(s => idOf(s.text));
seen.clear();
const idb2 = b.N.map(s => idOf(s.text));
const posB = new Map(idb2.map((id, i) => [id, i]));
const only = ida.filter(id => !posB.has(id)),
  onlyB = idb2.filter(id => !ida.includes(id));
if (only.length || onlyB.length)
  fail(
    `한쪽에만 있는 문장 ${only.length} / ${onlyB.length}개: ` +
      [...only, ...onlyB]
        .slice(0, 4)
        .map(t => JSON.stringify(t.slice(0, 70)))
        .join(' ')
  );
const p = ida.map(id => posB.get(id)),
  cls = new Map(),
  moved = new Set();
if (!only.length && !onlyB.length)
  for (let i = 0; i < p.length; i++)
    for (let j = i + 1; j < p.length; j++)
      if (p[i] > p[j]) {
        const why = commute(a.N[i], a.N[j]);
        cls.set(why, (cls.get(why) || 0) + 1);
        moved.add(i).add(j);
        if (why[0] === 'X')
          fail(`순서가 바뀌면 안 되는 쌍(${why}): ` + JSON.stringify(a.N[i].text.slice(0, 60)) + ' ↔ ' + JSON.stringify(a.N[j].text.slice(0, 60)));
      }
console.log(`최상위 문장 ${a.total} → ${b.total}개 · 함수 선언 ${a.F.length}개(모두 같음: ${!fdiff.length}) · 그 밖의 문장 ${a.N.length}개`);
console.log('순서가 바뀐 쌍:', cls.size ? [...cls].map(([k, n]) => `${k} ${n}쌍`).join(' / ') : '없음(순서까지 같음)');
if (process.argv.includes('-v'))
  [...moved].sort((x, y) => x - y).forEach(i => console.log('   · [' + a.N[i].kind + '] ' + a.N[i].text.split('\n')[0].slice(0, 96)));
console.log(ok ? '통과: 나누기 전과 같은 동작' : '통과하지 못함');
process.exit(ok ? 0 : 1);
