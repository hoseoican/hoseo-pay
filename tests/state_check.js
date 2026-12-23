#!/usr/bin/env node
/* 전역 값 묶기(코드 정리 3단계) 도구: 흩어진 최상위 let · var 를 상태 객체 하나의 칸으로 옮길 때 쓴다.
     node tests/state_check.js before 묶음.json [저장소]        묶기 전: 묶을 값이 「새 선언문이 실행되기 전에」 닿을 수 있는지(정적 분석)
     node tests/state_check.js rename 묶음.json [저장소]        쓰는 곳을 모두 「객체.칸」으로 바꾸고 선언문을 상태 객체로(src/js 를 고침 → prettier 를 돌릴 것)
     node tests/state_check.js same 옛저장소 새저장소 묶음.json  묶은 뒤: 「객체.칸」을 옛 이름으로 되돌리면 옛 코드와 구조가 완전히 같은지
   묶음.json = [{ "obj": "STAT", "file": "20_history_stat.js", "props": { "statYm": "ym", … }, "decl": "// 설명\nconst STAT = { ym: '', … };" }, …]
   준비: acorn@8 · eslint-scope@8 (저장소 밖에 깔고 NODE_PATH 로 가리킴 — tests/README.md)

   왜 필요한가
   - 이름이 같은 지역 변수, 글자 안의 같은 낱말(칸 id 'srQ', 저장 열쇠 'insXSel')은 건드리면 안 된다 → 범위 분석으로 「그 전역 값을 쓰는 곳」만 고른다.
   - var 는 선언 전에 읽어도 undefined 지만 const 객체는 오류(ReferenceError)가 난다 → 불러오는 동안 실행되는 최상위 문장에서 닿는 함수를 넉넉하게 따라가 확인한다.
       나중에 실행되는 것으로 보는 것: addEventListener · setTimeout · then 등에 넘긴 함수, on… 속성에 넣은 함수, async 함수에서 조건 없이 만나는 첫 await 뒤
       그 밖에 다른 함수에 넘긴 함수 · 돌려주는 함수 · 객체에 담은 함수는 「지금 실행될 수 있다」고 본다(걸리면 사람이 읽어 보고 판단).
       DEFER=이름,…  눌림 처리 등록만 하는 우리 함수(예: onPaper)   CUT=함수>이름,…  불러오는 동안에는 실행되지 않는 갈래(직접 확인한 것만)   WRITES=이름  그 값을 바꾸는 가장 이른 길 */
const fs = require('fs'),
  path = require('path'),
  acorn = require('acorn'),
  escope = require('eslint-scope');
const [cmd, ...args] = process.argv.slice(2);
const V = args.includes('-v'),
  A = args.filter(a => !a.startsWith('-'));
const die = m => {
  console.error('멈춤: ' + m);
  process.exit(1);
};
const HERE = path.resolve(__dirname, '..');

// 소스 파일을 읽는 순서(src/index.html)대로 이어 붙여 한 프로그램으로 분석. 위치 ↔ 파일 대응을 함께 돌려줌
function load(root) {
  const idx = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');
  const names = [...idx.matchAll(/^<!--@include (js\/\S+)-->$/gm)].map(m => m[1]);
  const files = [];
  let src = '';
  for (const n of names) {
    const text = fs.readFileSync(path.join(root, 'src', n), 'utf8');
    files.push({ name: n.slice(3), start: src.length, text });
    src += text;
  }
  const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script', ranges: true });
  const sm = escope.analyze(ast, { ecmaVersion: 2022, sourceType: 'script', optimistic: false });
  // eslint-scope 는 최상위 var · function 을 쓰는 곳을 풀지 않고 남겨 둠(through) → 이름이 같은 전역 선언에 이어 줌
  const G = sm.globalScope,
    left = [];
  for (const r of G.through) {
    const v = G.set.get(r.identifier.name);
    if (v) {
      r.resolved = v;
      v.references.push(r);
    } else left.push(r);
  }
  G.through = left;
  const fileAt = pos => {
    let lo = 0,
      hi = files.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (files[mid].start <= pos) lo = mid;
      else hi = mid - 1;
    }
    return files[lo];
  };
  const lineAt = pos => {
    const f = fileAt(pos);
    return f.text.slice(0, pos - f.start).split('\n').length;
  };
  return { root, files, src, ast, sm, global: G, fileAt, lineAt, where: pos => `${fileAt(pos).name}:${lineAt(pos)}` };
}
const isFn = n => n && (n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression');
const kids = n => {
  const o = [];
  for (const k of Object.keys(n)) {
    if (k === 'range') continue;
    const v = n[k];
    if (Array.isArray(v)) v.forEach(x => x && typeof x.type === 'string' && o.push(x));
    else if (v && typeof v.type === 'string') o.push(v);
  }
  return o;
};
const readSpec = f => JSON.parse(fs.readFileSync(f, 'utf8'));

/* ---------- before: 선언 전에 닿을 수 있는지 ---------- */
function before(specF, root) {
  const spec = readSpec(specF),
    P = load(root);
  const env = k => (process.env[k] || '').split(',').filter(Boolean);
  const refOf = new Map();
  P.sm.scopes.forEach(s => s.references.forEach(r => r.resolved && refOf.set(r.identifier, r)));
  // 변수 → 그 변수에 담긴(담길 수 있는) 함수들
  const fnsOf = new Map();
  const addFns = (v, n) => {
    if (!n) return;
    const S = fnsOf.get(v) || fnsOf.set(v, new Set()).get(v);
    (function c(x) {
      if (isFn(x)) return S.add(x);
      kids(x).forEach(c);
    })(n);
  };
  P.sm.scopes.forEach(s =>
    s.variables.forEach(v =>
      v.defs.forEach(d => {
        if (d.type === 'FunctionName' || d.type === 'ClassName') addFns(v, d.node);
        else if (d.type === 'Variable') addFns(v, d.node.init);
      })
    )
  );
  const rootId = n => {
    while (n && n.type === 'MemberExpression') n = n.object;
    return n && n.type === 'Identifier' ? n : null;
  };
  (function w(n) {
    if (n.type === 'AssignmentExpression') {
      const id = rootId(n.left),
        r = id && refOf.get(id);
      if (r) addFns(r.resolved, n.right);
    }
    kids(n).forEach(w);
  })(P.ast);
  const DEFER = new Set([
    ...['addEventListener', 'removeEventListener', 'setTimeout', 'setInterval', 'requestAnimationFrame', 'requestIdleCallback'],
    ...['then', 'catch', 'finally', 'queueMicrotask', 'MutationObserver', 'IntersectionObserver', 'ResizeObserver'],
    ...env('DEFER')
  ]);
  const CUT = new Set(env('CUT')),
    WR = env('WRITES'),
    wr = [];
  const cname = c => (c.type === 'Identifier' ? c.name : c.type === 'MemberExpression' && !c.computed ? c.property.name : '');
  const onProp = n =>
    n.type === 'AssignmentExpression' && n.left.type === 'MemberExpression' && !n.left.computed && /^on[a-z]/.test(n.left.property.name);
  const later = (n, p) =>
    (p && (p.type === 'CallExpression' || p.type === 'NewExpression') && p.arguments.includes(n) && DEFER.has(cname(p.callee))) ||
    (p && onProp(p) && p.right === n);
  const old = new Map();
  spec.forEach(g =>
    Object.keys(g.props).forEach(o => {
      const v = P.global.set.get(o);
      if (!v) die(`${o}: 최상위 선언이 없음`);
      old.set(v, g.obj);
    })
  );
  const short = new Map();
  const fnName = f => {
    if (short.has(f)) return short.get(f);
    let nm = f.id ? f.id.name : '';
    if (!nm)
      for (const [v, S] of fnsOf)
        if (S.has(f)) {
          nm = v.name;
          break;
        }
    short.set(f, nm);
    return nm;
  };
  const via = new Map(),
    firstRoot = new Map(),
    hits = [],
    queue = [];
  let cur = null,
    curRoot = -1,
    cutAwait = 0;
  const reach = fn => {
    if (firstRoot.has(fn)) return;
    firstRoot.set(fn, curRoot);
    via.set(fn, cur);
    queue.push(fn);
  };
  // 이 마디가 실행되면 반드시 await 에 닿는가(조건 갈래 · 안쪽 함수 · try 는 아니라고 봄)
  function defAwait(n) {
    if (!n || typeof n.type !== 'string' || isFn(n)) return false;
    switch (n.type) {
      case 'AwaitExpression':
        return true;
      case 'ExpressionStatement':
        return defAwait(n.expression);
      case 'VariableDeclaration':
        return n.declarations.some(d => d.init && defAwait(d.init));
      case 'ReturnStatement':
      case 'UnaryExpression':
      case 'SpreadElement':
        return !!n.argument && defAwait(n.argument);
      case 'ConditionalExpression':
      case 'IfStatement':
        return defAwait(n.test);
      case 'LogicalExpression':
        return defAwait(n.left);
      case 'CallExpression':
      case 'NewExpression':
        return defAwait(n.callee) || n.arguments.some(defAwait);
      case 'MemberExpression':
        return defAwait(n.object) || (n.computed && defAwait(n.property));
      case 'AssignmentExpression':
        return n.operator === '=' && defAwait(n.right);
      case 'BinaryExpression':
        return defAwait(n.left) || defAwait(n.right);
      case 'TemplateLiteral':
      case 'SequenceExpression':
        return n.expressions.some(defAwait);
      case 'ArrayExpression':
        return n.elements.some(defAwait);
      default:
        return false;
    }
  }
  function visit(n, parent, stored) {
    if (isFn(n)) {
      if (n.type === 'FunctionDeclaration' || stored) return; // 선언 · 변수에 담는 함수: 그 이름을 쓸 때 따라감
      if (later(n, parent)) return;
      return reach(n);
    }
    if (n.type === 'Identifier') {
      const r = refOf.get(n);
      if (!r || r.init) return;
      const v = r.resolved;
      if (cur && CUT.has(fnName(cur) + '>' + v.name)) return;
      if (WR.includes(v.name) && v.scope === P.global && r.isWrite()) wr.push({ v, pos: n.range[0], root: curRoot, fn: cur });
      if (old.has(v)) hits.push({ v, pos: n.range[0], root: curRoot, fn: cur });
      if (fnsOf.has(v) && !later(n, parent)) fnsOf.get(v).forEach(reach);
      return;
    }
    if (n.type === 'VariableDeclarator') {
      visit(n.id, n, false);
      if (n.init) visit(n.init, n, true);
      return;
    }
    if (n.type === 'AssignmentExpression') {
      const id = rootId(n.left),
        r = id && refOf.get(id);
      visit(n.left, n, false);
      visit(n.right, n, !!r);
      return;
    }
    if (stored && (n.type === 'ObjectExpression' || n.type === 'ArrayExpression' || n.type === 'ConditionalExpression'))
      return kids(n).forEach(c => visit(c, n, true));
    if (stored && n.type === 'Property') {
      if (n.computed) visit(n.key, n, false);
      return visit(n.value, n, true);
    }
    kids(n).forEach(c => visit(c, n, false));
  }
  const roots = P.ast.body.filter(s => s.type !== 'FunctionDeclaration');
  roots.forEach((s, i) => {
    curRoot = i;
    cur = null;
    visit(s, null, false);
    while (queue.length) {
      const f = queue.shift();
      cur = f;
      f.params.forEach(p => visit(p, f, false));
      // async 함수: 조건 없이 만나는 첫 await 문장까지만 지금 실행됨(그 뒤는 스크립트가 끝난 다음)
      if (f.async && f.body.type === 'BlockStatement') {
        for (const st of f.body.body) {
          visit(st, f.body, false);
          if (defAwait(st)) {
            cutAwait++;
            break;
          }
        }
      } else visit(f.body, f, false);
    }
  });
  const chain = h => {
    const o = [];
    for (let f = h.fn; f; f = via.get(f)) o.push((fnName(f) || '(이름 없는 함수)') + '@' + P.where(f.range[0]));
    return o.reverse().join(' → ') || '(최상위 문장에서 바로)';
  };
  const rootAt = h => roots[h.root].range[0];
  console.log(`최상위 실행 문장 ${roots.length}개 · 불러오는 동안 닿는 함수 ${firstRoot.size}개 · await 뒤라서 따라가지 않은 곳 ${cutAwait}`);
  if (env('DEFER').length) console.log('눌림 처리 등록으로 본 함수: ' + env('DEFER').join(' · '));
  if (CUT.size) console.log('따라가지 않은 길(직접 확인): ' + [...CUT].join(' · '));
  for (const w of WR) {
    const L = wr.filter(x => x.v.name === w).sort((a, b) => a.root - b.root);
    console.log(
      `「${w}」 값을 바꾸는 곳 가운데 불러오는 동안 닿는 것 ${L.length}곳` + (L.length ? ' · 가장 이른 문장 ' + P.where(rootAt(L[0])) : '')
    );
    L.slice(0, 6).forEach(h => console.log(`    @${P.where(h.pos)} ← 문장 ${P.where(rootAt(h))} · ${chain(h)}`));
  }
  let bad = 0;
  for (const g of spec) {
    const declPos = v => v.defs[0].parent.range[0];
    const mine = hits.filter(h => old.get(h.v) === g.obj),
      D = Math.min(...Object.keys(g.props).map(o => declPos(P.global.set.get(o))));
    const early = mine.filter(h => rootAt(h) <= D),
      mid = mine.filter(h => rootAt(h) > D && rootAt(h) < declPos(h.v));
    console.log(`\n[${g.obj}] 새 선언 자리 ${P.where(D)} · 그 앞의 실행 문장 ${roots.filter(s => s.range[0] < D).length}개`);
    console.log(`  선언 전에 닿는 곳: ${early.length || '없음'}`);
    early.slice(0, V ? 99 : 5).forEach(h => console.log(`    ${h.v.name} @${P.where(h.pos)} ← 문장 ${P.where(rootAt(h))} · ${chain(h)}`));
    console.log(`  옛 선언 사이(값이 undefined → 처음 값으로 바뀌는 구간)에서 닿는 곳: ${mid.length || '없음'}`);
    mid.slice(0, V ? 99 : 5).forEach(h => console.log(`    ${h.v.name} @${P.where(h.pos)} ← 문장 ${P.where(rootAt(h))} · ${chain(h)}`));
    bad += early.length + mid.length;
  }
  console.log(bad ? `\n확인할 곳 ${bad}` : '\n통과: 묶을 값은 새 선언문이 실행되기 전에 닿지 않음');
  process.exit(bad ? 1 : 0);
}

/* ---------- rename: 쓰는 곳을 「객체.칸」으로 ---------- */
function rename(specF, root) {
  const spec = readSpec(specF),
    P = load(root);
  // 줄임 표기 { x } 의 자리(값 쪽 이름의 시작 위치). 기본값이 있는 것({ x = 1 })은 음수로 따로 적어 둠
  const short = new Set();
  (function walk(n) {
    if (n.type === 'Property' && n.shorthand) short.add(n.value.type === 'AssignmentPattern' ? -1 - n.value.left.range[0] : n.value.range[0]);
    kids(n).forEach(walk);
  })(P.ast);
  const all = new Set();
  P.sm.scopes.forEach(s => s.variables.forEach(v => all.add(v.name)));
  const top = new Map(P.ast.body.map((s, i) => [s, i])),
    edits = []; // [시작, 끝, 새 글]
  for (const g of spec) {
    if (all.has(g.obj) || P.global.through.some(r => r.identifier.name === g.obj)) die(`${g.obj} 이름이 이미 쓰이고 있음`);
    const stmts = new Map(); // 선언문 → 그 안에서 묶을 선언 수
    for (const [name, prop] of Object.entries(g.props)) {
      const v = P.global.set.get(name);
      if (!v || v.defs.length !== 1 || v.defs[0].type !== 'Variable') die(`${name}: 최상위 선언을 찾지 못함`);
      const d = v.defs[0],
        st = d.parent;
      if (!top.has(st)) die(`${name}: 최상위 문장이 아님`);
      if (P.fileAt(st.range[0]).name !== g.file) die(`${name}: ${g.file} 에 없음(${P.fileAt(st.range[0]).name})`);
      stmts.set(st, (stmts.get(st) || 0) + 1);
      let n = 0;
      for (const r of v.references) {
        const id = r.identifier;
        if (id === d.name) continue; // 선언문 안의 이름
        if (short.has(-1 - id.range[0])) die(`${name}: 기본값이 있는 줄임 표기는 직접 고쳐야 함 (${P.where(id.range[0])})`);
        edits.push([id.range[0], id.range[1], (short.has(id.range[0]) ? name + ': ' : '') + g.obj + '.' + prop]);
        n++;
      }
      console.log(`  ${name} → ${g.obj}.${prop}  (${st.kind}, 쓰는 곳 ${n})`);
    }
    const L = [...stmts.keys()].sort((a, b) => a.range[0] - b.range[0]);
    L.forEach((st, i) => {
      if (stmts.get(st) !== st.declarations.length) die(`${P.where(st.range[0])} 선언문에 묶지 않는 값이 섞여 있음(먼저 선언문을 나눌 것)`);
      let end = st.range[1];
      const m = /^[ \t]*\/\/[^\n]*/.exec(P.src.slice(end));
      if (m) end += m[0].length; // 같은 줄의 설명(새 선언문의 설명으로 옮겨 적을 것)
      if (i > 0 && P.src[end] === '\n') end++; // 둘째부터는 줄째 지움
      edits.push([st.range[0], end, i === 0 ? g.decl : '']);
    });
    // 첫 선언과 마지막 선언 사이의 다른 문장: 값이 undefined 이던 구간이 처음 값으로 바뀌므로 눈으로 확인
    P.ast.body.slice(top.get(L[0]), top.get(L[L.length - 1]) + 1).forEach(s => {
      if (s.type !== 'FunctionDeclaration' && !stmts.has(s))
        console.log(`    사이 문장: ${P.src.slice(s.range[0], s.range[1]).split('\n')[0].slice(0, 90)}`);
    });
  }
  edits.sort((x, y) => y[0] - x[0]);
  for (let i = 1; i < edits.length; i++) if (edits[i][1] > edits[i - 1][0]) die('고칠 자리가 겹침');
  const byFile = new Map();
  for (const [s, e, t] of edits) {
    const f = P.fileAt(s);
    if (P.fileAt(Math.max(s, e - 1)) !== f) die('파일 경계를 넘는 수정');
    (byFile.get(f) || byFile.set(f, []).get(f)).push([s - f.start, e - f.start, t]);
  }
  for (const [f, L] of byFile) {
    let t = f.text;
    for (const [s, e, x] of L) t = t.slice(0, s) + x + t.slice(e);
    fs.writeFileSync(path.join(root, 'src/js', f.name), t);
  }
  console.log(`고친 곳 ${edits.length} · 파일 ${byFile.size}개 — prettier 를 돌리고, 주석에 남은 옛 이름을 고친 뒤 same 으로 확인`);
}

/* ---------- same: 되돌리면 옛 코드와 같은지 ---------- */
function same(oldR, newR, specF) {
  const spec = readSpec(specF),
    A = load(oldR),
    B = load(newR);
  let ok = true;
  const fail = m => {
    ok = false;
    console.log('실패: ' + m);
  };
  const SKIP = new Set(['start', 'end', 'range', 'loc', 'raw', 'shorthand']); // 위치 · 따옴표 모양 · 줄임 표기는 보지 않음
  let at = '';
  function eq(x, y, p = '') {
    if (x === y) return true;
    if (typeof x !== typeof y || x === null || y === null || typeof x !== 'object') {
      if (typeof x === typeof y && String(x) === String(y)) return true; // NaN 같은 것
      at = p + ` ${String(typeof x === 'string' ? JSON.stringify(x) : x)} ≠ ${String(typeof y === 'string' ? JSON.stringify(y) : y)}`;
      return false;
    }
    if (x instanceof RegExp || y instanceof RegExp) return String(x) === String(y);
    if (Array.isArray(x) !== Array.isArray(y)) return ((at = p), false);
    if (Array.isArray(x)) {
      if (x.length !== y.length) return ((at = p + ' 길이'), false);
      return x.every((v, i) => eq(v, y[i], p + '[' + i + ']'));
    }
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (!SKIP.has(k) && !eq(x[k], y[k], p + '.' + k)) return false;
    return true;
  }
  const old2new = new Map(),
    objOf = new Map(); // 옛이름 → [객체, 칸] · 객체 → { 칸: 옛이름 }
  spec.forEach(g => {
    objOf.set(g.obj, Object.fromEntries(Object.entries(g.props).map(([o, p]) => [p, o])));
    Object.entries(g.props).forEach(([o, p]) => old2new.set(o, [g.obj, p]));
  });
  const mine = d => d.id.type === 'Identifier' && old2new.has(d.id.name);
  // 1. 새 객체 이름은 어느 범위에도 달리 선언되지 않아야 함(가려지면 다른 것을 가리키게 됨)
  for (const P of [A, B])
    P.sm.scopes.forEach(s =>
      s.variables.forEach(v => objOf.has(v.name) && !(P === B && s === P.global) && fail(`${v.name} 이름이 다른 곳에서도 선언됨`))
    );
  // 2. 새 프로그램: 객체 선언(const 객체 하나, 칸이 꼭 맞아야 함)과 쓰는 곳
  const newInit = new Map(),
    rep = new Map(),
    nRep = new Map(),
    declStmts = new Set();
  for (const [obj, back] of objOf) {
    const v = B.global.set.get(obj);
    if (!v || v.defs.length !== 1) {
      fail(obj + ' 선언 없음');
      continue;
    }
    const d = v.defs[0];
    if (d.parent.kind !== 'const' || d.parent.declarations.length !== 1 || !d.node.init || d.node.init.type !== 'ObjectExpression') {
      fail(obj + ' 는 const 객체 하나여야 함');
      continue;
    }
    declStmts.add(d.parent);
    const keys = d.node.init.properties.map(p =>
      p.type === 'Property' && !p.computed && p.key.type === 'Identifier' && p.kind === 'init' && !p.method ? p.key.name : '?'
    );
    if (keys.includes('?') || keys.slice().sort().join() !== Object.keys(back).sort().join()) fail(`${obj} 칸이 맞지 않음: ${keys}`);
    d.node.init.properties.forEach(p => p.key && newInit.set(back[p.key.name], p.value));
    for (const r of v.references) if (r.identifier !== d.name) rep.set(r.identifier, obj);
  }
  // 객체를 쓰는 곳은 모두 「객체.칸」 꼴이어야 함 → 옛 이름으로 되돌림
  (function walk(n, parent, key, idx) {
    if (n.type === 'MemberExpression' && n.object.type === 'Identifier' && rep.has(n.object)) {
      const back = objOf.get(n.object.name),
        o = !n.computed && n.property.type === 'Identifier' && back[n.property.name];
      if (!o) return fail(`${n.object.name} 를 「객체.칸」 말고 다른 꼴로 씀 (${B.where(n.range[0])})`);
      rep.delete(n.object);
      nRep.set(o, (nRep.get(o) || 0) + 1);
      const id = { type: 'Identifier', name: o };
      if (idx === undefined) parent[key] = id;
      else parent[key][idx] = id;
      return;
    }
    for (const k of Object.keys(n)) {
      const v = n[k];
      if (Array.isArray(v)) v.forEach((x, i) => x && typeof x.type === 'string' && walk(x, n, k, i));
      else if (v && typeof v.type === 'string') walk(v, n, k);
    }
  })(B.ast);
  if (rep.size)
    fail(
      `객체를 통째로 쓰는 곳 ${rep.size}곳: ` +
        [...rep.keys()]
          .slice(0, 3)
          .map(i => B.where(i.range[0]))
          .join(' ')
    );
  // 3. 옛 프로그램: 묶은 값의 선언을 떼어 냄
  const oldInit = new Map(),
    kinds = new Map(),
    oldBody = [];
  for (const s of A.ast.body) {
    if (s.type === 'VariableDeclaration' && s.declarations.some(mine)) {
      s.declarations.filter(mine).forEach(d => {
        oldInit.set(d.id.name, d.init);
        kinds.set(d.id.name, s.kind);
      });
      const keep = s.declarations.filter(d => !mine(d));
      if (keep.length) oldBody.push({ ...s, declarations: keep });
    } else oldBody.push(s);
  }
  const newBody = B.ast.body.filter(s => !declStmts.has(s));
  // 4. 견주기: 나머지 문장 전부 + 처음 값
  if (oldBody.length !== newBody.length) fail(`문장 수 ${oldBody.length} ≠ ${newBody.length}`);
  else
    for (let i = 0; i < oldBody.length; i++)
      if (!eq(oldBody[i], newBody[i])) {
        fail(`문장이 다름 (${A.where(oldBody[i].range[0])}) ${at}`);
        if (!V) break;
      }
  for (const [o] of old2new) {
    if (!oldInit.has(o)) fail(o + ' 옛 선언 없음');
    else if (!newInit.has(o) || !eq(oldInit.get(o), newInit.get(o))) fail(`${o} 처음 값이 다름 ${at}`);
  }
  // 5. 새 선언의 자리 = 그 묶음의 옛 선언 가운데 맨 앞 자리(더 뒤로 가면 선언 전에 읽힐 수 있음)
  for (const g of spec) {
    const v = B.global.set.get(g.obj);
    if (!v || !v.defs[0]) continue;
    let kOld = -1,
      n = 0;
    for (const s of A.ast.body) {
      const isDecl = s.type === 'VariableDeclaration';
      if (isDecl && s.declarations.some(d => d.id.type === 'Identifier' && Object.hasOwn(g.props, d.id.name))) {
        kOld = n;
        break;
      }
      if (!(isDecl && s.declarations.every(mine))) n++;
    }
    let kNew = 0;
    for (const s of B.ast.body) {
      if (s === v.defs[0].parent) break;
      if (!declStmts.has(s)) kNew++;
    }
    if (kOld !== kNew) fail(`${g.obj} 선언 자리가 옛 첫 선언 자리와 다름(앞의 문장 수 ${kOld} ≠ ${kNew})`);
  }
  // 6. 쓰는 곳 수: 옛 전역 값을 쓰던 곳 = 되돌린 곳(지역 변수를 잘못 건드리지 않았고 빠뜨린 곳도 없음)
  for (const [o] of old2new) {
    const v = A.global.set.get(o),
      n = v ? v.references.filter(r => r.identifier !== v.defs[0].name).length : -1;
    if (n !== (nRep.get(o) || 0)) fail(`${o}: 쓰던 곳 ${n} ≠ 바꾼 곳 ${nRep.get(o) || 0}`);
  }
  // 7. 선언 없이 쓰는 이름(브라우저 · 라이브러리 것)이 늘지 않았는지, 옛 이름이 남지 않았는지
  const thr = P => new Set(P.global.through.map(r => r.identifier.name)),
    ta = thr(A);
  [...thr(B)].filter(n => !ta.has(n)).forEach(n => fail('선언 없는 이름이 새로 생김: ' + n));
  for (const [o] of old2new) if (B.global.set.has(o)) fail(o + ' 가 아직 전역에 남아 있음');
  const K = [...kinds.values()],
    total = [...nRep.values()].reduce((a, b) => a + b, 0);
  console.log(
    `묶은 값 ${old2new.size}개(${[...new Set(K)].map(k => k + ' ' + K.filter(x => x === k).length).join(' · ')}) → 객체 ${objOf.size}개 · 바꾼 곳 ${total} · 나머지 문장 ${oldBody.length}개`
  );
  console.log(ok ? '통과: 이름만 바뀌고 나머지는 구조까지 같음' : '통과하지 못함');
  process.exit(ok ? 0 : 1);
}

if (cmd === 'before' && A.length >= 1) before(A[0], A[1] || HERE);
else if (cmd === 'rename' && A.length >= 1) rename(A[0], A[1] || HERE);
else if (cmd === 'same' && A.length === 3) same(A[0], A[1], A[2]);
else die('쓰는 법: state_check.js before 묶음.json [저장소] | rename 묶음.json [저장소] | same 옛저장소 새저장소 묶음.json');
