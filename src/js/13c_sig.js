/* =====================================================================
   강사 명부 › 서명 칸 → 「서명」 창: 마우스·터치·펜으로 그리기 / 그림 파일 넣기(서명 부분만 상자로 자르기 13g · 바탕 지우기 3단계) / 지우기
   - 그린 서명도 강사 카드에서 꺼낸 서명과 같게 흰 바탕을 지우고 여백을 잘라 명부 sig(PNG data URL)에 저장
   - 바꾸기·지우기·그린 것 지우기·저장 안 하고 닫기는 한 번 더 확인
   ===================================================================== */
const SIG_PENS = [
  ['가늘게', 2.5],
  ['보통', 4],
  ['굵게', 6.5]
];
// 바탕 지우기 정도: 종이 밝기를 255로 봤을 때 이 값보다 밝으면 투명(13b sigClean)
const SIG_LV = [
  ['약하게', 244],
  ['보통', 226],
  ['강하게', 192]
];
let sigSt = null;
const sigYmd = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const sigMD = s => {
  const m = String(s).match(/^\d{4}-(\d{2})-(\d{2})/);
  return m ? `${+m[1]}월 ${+m[2]}일` : '';
};
// i = 지금 기안 명부의 줄 번호, 또는 공용 강사 명단의 줄(13h poolRow — 이때는 명단에 저장). file: 칸에 놓은 파일(13g rosDrop)
function sigDlg(i, file, poolKey) {
  const r = typeof i === 'object' ? i : work.roster[i];
  if (!r) return;
  const now = rosImg(r, 'sig'),
    home = poolKey || poolImgHome(r, 'sig'), // 공용 강사 명단에 둘 사람키('' = 명부 줄에)
    all = home ? '\n공용 강사 명단의 서명이라 이 강사가 든 모든 기안에 적용됩니다.' : '';
  const pen = Math.min(2, Math.max(0, +lsGet('sigPen') || 1));
  sigSt = { i, mode: 'draw', strokes: [], pen, lv: 1, crop: null, out: null };
  const d = dlgGet('tmDlg', 'tidy sigd');
  const by = now ? now.src : '',
    src = by === 'draw' ? '직접 그림' : by === 'file' ? '그림 파일' : by === 'docs' ? '강사서류' : r.sig && r.card ? '강사 카드' : '';
  const when = (now && now.at) || (r.sig && r.card && r.card.date) || '';
  d.setAttribute('aria-labelledby', 'sgTitle');
  d.innerHTML = `<h3 id="sgTitle">서명 <small>${esc(dn(r.name))}</small></h3>
    <div class="sg-now">${now ? `<span>지금 서명</span><img src="${now.url}" alt="지금 서명"><small>${esc([src, when ? sigMD(when) : ''].filter(Boolean).join(' · '))}</small>` : '<span>지금 서명 없음</span>'}</div>
    <div class="sg-seg" role="group" aria-label="서명 넣는 방법"><button type="button" data-sgm="draw" class="on">마우스로 그리기</button><button type="button" data-sgm="file">그림 파일 넣기</button></div>
    <div class="sg-draw">
      <div class="sg-pad"><canvas id="sgCv"></canvas><div class="sg-line"></div><span class="sg-ph">여기에 서명하세요 (마우스·터치·펜)</span></div>
      <div class="sg-tools"><span>굵기</span>${SIG_PENS.map((p, k) => `<button type="button" data-sgp="${k}"${k === pen ? ' class="on"' : ''}>${p[0]}</button>`).join('')}
        <span style="flex:1"></span><button type="button" id="sgUndo">한 획 되돌리기</button><button type="button" id="sgClr">모두 지우고 다시</button></div>
    </div>
    <div class="sg-file" hidden>
      <input type="file" accept="image/*,.pdf,application/pdf" id="sgFile" hidden aria-label="서명 그림 파일">
      <button type="button" class="bk-drop" id="sgDrop"><b>서명 사진 · 그림 파일 또는 PDF</b>누르거나 여기로 끌어다 놓으세요<small>서명 부분만 상자로 고르면 바탕을 지우고 여백을 자릅니다</small></button>
      <div class="cr-work" id="sgWork" hidden><div><div id="sgCrop"></div>
          <div class="sg-tools"><span id="sgLvT">바탕 지우기</span><span class="sg-seg sm" role="group" aria-labelledby="sgLvT">${SIG_LV.map((v, k) => `<button type="button" data-sgl="${k}" aria-pressed="${k === 1}"${k === 1 ? ' class="on"' : ''}>${v[0]}</button>`).join('')}</span></div></div>
        <div class="cr-side"><b>저장될 모습</b><div class="cr-out sg-out"><img id="sgFileImg" alt="저장될 서명"><span id="sgNone" hidden>상자 안에서 서명을 찾지 못했습니다</span></div>
          <b>「(인)」 자리에 들어간 모습</b><div class="cr-out sg-in"><span>${esc(dn(r.name))}</span><span class="sg-inp">(인)<img id="sgInImg" alt=""></span></div></div></div>
      <p class="bk-msg" id="sgMsg" role="status" aria-live="polite"></p>
    </div>
    <div class="td-act sg-act"><button type="button" class="ghost" id="sgPick" hidden>파일 고르기</button>${now ? '<button type="button" class="ghost danger" id="sgDel">서명 지우기</button>' : ''}<span style="flex:1"></span><button type="button" class="ghost" id="sgNo">취소</button><button type="button" id="sgOk">저장</button></div>`;
  const cv = d.querySelector('#sgCv'),
    ph = d.querySelector('.sg-ph');
  // 화면 크기 × 기기 배율로 선명하게
  const fit = () => {
    const b = cv.getBoundingClientRect(),
      k = window.devicePixelRatio || 1;
    cv.width = Math.max(1, Math.round(b.width * k));
    cv.height = Math.max(1, Math.round(b.height * k));
    sigDraw();
  };
  const pt = e => {
    const b = cv.getBoundingClientRect();
    return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height, e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5];
  };
  let cur = null;
  cv.addEventListener('pointerdown', e => {
    e.preventDefault();
    cv.setPointerCapture(e.pointerId);
    cur = { w: SIG_PENS[sigSt.pen][1], pts: [pt(e)] };
    sigSt.strokes.push(cur);
    sigDraw();
  });
  cv.addEventListener('pointermove', e => {
    if (!cur) return;
    (e.getCoalescedEvents ? e.getCoalescedEvents() : [e]).forEach(x => cur.pts.push(pt(x)));
    sigDraw();
  });
  const end = () => {
    cur = null;
    sigDraw();
  };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  d.querySelectorAll('[data-sgp]').forEach(b => {
    b.onclick = () => {
      sigSt.pen = +b.dataset.sgp;
      lsSet('sigPen', String(sigSt.pen));
      d.querySelectorAll('[data-sgp]').forEach(x => x.classList.toggle('on', x === b));
    };
  });
  d.querySelector('#sgUndo').onclick = () => {
    sigSt.strokes.pop();
    sigDraw();
  };
  d.querySelector('#sgClr').onclick = () => {
    if (sigSt.strokes.length && !confirm('그린 서명을 모두 지우고 다시 그릴까요?')) return;
    sigSt.strokes = [];
    sigDraw();
  };
  // 그림 파일: 자르기 판(상자) → 바탕 지우기 → 저장될 모습
  const q = x => d.querySelector(x),
    msg = (t, bad) => {
      q('#sgMsg').textContent = t;
      q('#sgMsg').classList.toggle('bad', !!bad);
    };
  let tmr = 0;
  const make = () => {
    if (!sigSt || !sigSt.crop.on) return;
    const s = sigClean(sigSt.crop.cut(1400), SIG_LV[sigSt.lv][1]);
    sigSt.out = s;
    q('#sgFileImg').hidden = q('#sgInImg').hidden = !s;
    q('#sgNone').hidden = !!s;
    if (s) q('#sgFileImg').src = q('#sgInImg').src = s.url;
  };
  sigSt.crop = cropBox(q('#sgCrop'), {
    free: false,
    find: cropFindInk,
    onChange: () => {
      clearTimeout(tmr);
      tmr = setTimeout(make, 60);
    }
  });
  const show = (c, fresh) => {
    sigSt.crop.load(c, fresh);
    q('#sgDrop').hidden = true;
    q('#sgWork').hidden = false;
    q('#sgPick').textContent = '다른 파일';
  };
  const tabTo = m => {
    sigSt.mode = m;
    d.querySelectorAll('[data-sgm]').forEach(x => {
      x.classList.toggle('on', x.dataset.sgm === m);
      x.setAttribute('aria-pressed', x.dataset.sgm === m);
    });
    q('.sg-draw').hidden = m !== 'draw';
    q('.sg-file').hidden = q('#sgPick').hidden = m !== 'file';
    d.classList.toggle('wide', m === 'file');
    if (m === 'draw') return fit();
    // 이미 저장된 서명도 다시 다듬을 수 있게
    if (now && !sigSt.crop.on && !file)
      imgLoad(now.url)
        .then(im => sigSt && q('#sgCrop') && !sigSt.crop.on && show(imgToCanvas(im, 1600), false))
        .catch(() => {});
  };
  d.querySelectorAll('[data-sgm]').forEach(b => (b.onclick = () => tabTo(b.dataset.sgm)));
  d.querySelectorAll('[data-sgl]').forEach(
    b =>
      (b.onclick = () => {
        sigSt.lv = +b.dataset.sgl;
        sigSt.lvTouched = true;
        d.querySelectorAll('[data-sgl]').forEach(x => {
          x.classList.toggle('on', x === b);
          x.setAttribute('aria-pressed', x === b);
        });
        make();
      })
  );
  d.takeFile = async f => {
    if (!f) return;
    file = f;
    if (sigSt.mode !== 'file') tabTo('file');
    msg('읽는 중…');
    try {
      const c = await imgCanvasOf(f, 2000);
      if (!sigSt || !q('#sgCrop')) return;
      show(c, true);
      msg(`${f.name} · 상자를 서명 둘레로 줄이면 다른 글씨나 줄은 빠집니다`);
    } catch (e) {
      msg(e.message || String(e), true);
    }
  };
  q('#sgFile').onchange = e => d.takeFile(e.target.files[0]).finally(() => (e.target.value = ''));
  q('#sgPick').onclick = q('#sgDrop').onclick = () => q('#sgFile').click();
  // 닫기·지우기·저장
  const dirty = () => sigSt.strokes.length > 0 || sigSt.crop.dirty || !!sigSt.lvTouched;
  const close = () => {
    clearTimeout(tmr);
    d.takeFile = null;
    d.close();
    sigSt = null;
  };
  d.querySelector('#sgNo').onclick = () => {
    if (dirty() && !confirm('새 서명을 저장하지 않고 닫을까요?')) return;
    close();
  };
  d.oncancel = e => {
    if (sigSt && dirty() && !confirm('새 서명을 저장하지 않고 닫을까요?')) e.preventDefault();
    else d.takeFile = sigSt = null;
  };
  const del = d.querySelector('#sgDel');
  if (del)
    del.onclick = () => {
      if (!confirm(`${dn(r.name)} 강사의 서명을 지울까요? 개인별 지급신청서에 서명이 들어가지 않습니다.${all}`)) return;
      (home ? bkRows(r) : [r]).forEach(x => ['sig', 'sigW', 'sigH', 'sigSrc', 'sigAt'].forEach(k => delete x[k]));
      if (home) poolImgPut([{ key: home, name: exactName(dn(r.name)), f: 'sig', v: null }]);
      saveWork();
      close();
      render();
      showMsg(`${dn(r.name)} 강사의 서명을 지웠습니다`);
    };
  d.querySelector('#sgOk').onclick = async () => {
    const ok = d.querySelector('#sgOk');
    const isDraw = sigSt.mode === 'draw';
    if (!isDraw && !sigSt.crop.on) return msg('서명 그림 파일을 넣어 주세요.', true);
    if (!isDraw && !sigSt.crop.dirty && !sigSt.lvTouched) return msg('바뀐 것이 없습니다. 상자를 옮기거나 다른 파일을 넣은 뒤 저장하세요.', true);
    if (!isDraw) make();
    const s = isDraw ? sigFromStrokes(sigSt.strokes) : sigSt.out;
    if (!s)
      return isDraw
        ? alert('서명을 그려 주세요.')
        : msg('상자 안에서 서명을 찾지 못했습니다. 상자를 옮기거나 바탕 지우기를 「약하게」로 바꿔 보세요.', true);
    if (now && !confirm(`${dn(r.name)} 강사의 지금 서명을 새 서명으로 바꿀까요?${all}`)) return;
    busyBtn(ok, '저장 중…');
    await new Promise(z => setTimeout(z, 30));
    const at = sigYmd(new Date()),
      own = { sig: s.url, sigW: s.w, sigH: s.h, sigSrc: sigSt.mode, sigAt: at };
    if (home) {
      bkRows(r).forEach(x => x.sig && Object.assign(x, own));
      await poolImgPut([{ key: home, name: exactName(dn(r.name)), f: 'sig', v: { ...s, at, src: sigSt.mode } }]);
      wsetsPersist();
    } else Object.assign(r, own);
    saveWork();
    close();
    render();
    showMsg(`${dn(r.name)} 강사의 서명을 저장했습니다`);
  };
  if (!d.open) d.showModal();
  requestAnimationFrame(() => (file ? d.takeFile(file) : fit()));
  function sigDraw() {
    const x = cv.getContext('2d');
    x.clearRect(0, 0, cv.width, cv.height);
    sigPaint(x, sigSt ? sigSt.strokes : [], cv.width, cv.height, (window.devicePixelRatio || 1) * (cv.getBoundingClientRect().width / 560 || 1));
    ph.hidden = !!(sigSt && sigSt.strokes.length);
  }
}
// 획 그리기: 점 사이를 부드러운 곡선으로, 펜 압력이 있으면 굵기에 반영. 점은 0~1 비율 좌표
function sigPaint(x, strokes, W, H, k) {
  x.lineCap = 'round';
  x.lineJoin = 'round';
  x.strokeStyle = '#111';
  x.fillStyle = '#111';
  strokes.forEach(s => {
    const P = s.pts.map(p => [p[0] * W, p[1] * H, p[2]]);
    if (P.length === 1) {
      x.beginPath();
      x.arc(P[0][0], P[0][1], (s.w * k) / 2, 0, Math.PI * 2);
      x.fill();
      return;
    }
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1],
        b = P[i],
        m0 = i > 1 ? [(P[i - 2][0] + a[0]) / 2, (P[i - 2][1] + a[1]) / 2] : a,
        m1 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      x.lineWidth = s.w * k * (0.6 + 0.8 * ((a[2] + b[2]) / 2));
      x.beginPath();
      x.moveTo(m0[0], m0[1]);
      x.quadraticCurveTo(a[0], a[1], m1[0], m1[1]);
      if (i === P.length - 1) x.lineTo(b[0], b[1]);
      x.stroke();
    }
  });
}
// 그린 획 → 흰 바탕에 크게 그린 뒤 강사 카드 서명과 같게 처리(흰 바탕 지움·여백 자름)
function sigFromStrokes(strokes) {
  if (!strokes || !strokes.length) return null;
  const W = 1400,
    H = 500,
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff';
  x.fillRect(0, 0, W, H);
  sigPaint(x, strokes, W, H, W / 560);
  return sigClean(c);
}
// 공용 강사 명단에서 고른 강사
function sigPoolOpen(file) {
  const p = poolPeople().find(x => x.key === ROS.sel);
  if (p) sigDlg(poolRow(p), file, poolImgHome(poolRow(p), 'sig') || p.key);
}
onPaper('click', '[data-act="sigEdit"],[data-act="sigPool"]', 'edit', t => (t.dataset.act === 'sigEdit' ? sigDlg(+t.dataset.i) : sigPoolOpen()));
