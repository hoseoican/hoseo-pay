/* =====================================================================
   강사 명부 › 서명 칸 → 「서명」 창: 마우스·터치·펜으로 그리기 / 그림 파일 넣기 / 지우기
   - 그린 서명도 강사 카드에서 꺼낸 서명과 같게 흰 바탕을 지우고 여백을 잘라 명부 sig(PNG data URL)에 저장
   - 바꾸기·지우기·그린 것 지우기·저장 안 하고 닫기는 한 번 더 확인
   ===================================================================== */
const SIG_PENS = [
  ['가늘게', 2.5],
  ['보통', 4],
  ['굵게', 6.5]
];
let sigSt = null;
const sigYmd = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const sigMD = s => {
  const m = String(s).match(/^\d{4}-(\d{2})-(\d{2})/);
  return m ? `${+m[1]}월 ${+m[2]}일` : '';
};
function sigDlg(i) {
  const r = work.roster[i];
  if (!r) return;
  const pen = Math.min(2, Math.max(0, +lsGet('sigPen') || 1));
  sigSt = { i, mode: 'draw', strokes: [], pen, file: null };
  const d = dlgGet('tmDlg', 'tidy sigd');
  const src = r.sigSrc === 'draw' ? '직접 그림' : r.sigSrc === 'file' ? '그림 파일' : r.card ? '강사 카드' : '';
  const when = r.sigAt || (r.card && r.card.date) || '';
  d.innerHTML = `<h3>서명 <small>${esc(dn(r.name))}</small></h3>
    <div class="sg-now">${r.sig ? `<span>지금 서명</span><img src="${r.sig}" alt="지금 서명"><small>${esc([src, when ? sigMD(when) : ''].filter(Boolean).join(' · '))}</small>` : '<span>지금 서명 없음</span>'}</div>
    <div class="sg-seg" role="tablist"><button type="button" data-sgm="draw" class="on">마우스로 그리기</button><button type="button" data-sgm="file">그림 파일 넣기</button></div>
    <div class="sg-draw">
      <div class="sg-pad"><canvas id="sgCv"></canvas><div class="sg-line"></div><span class="sg-ph">여기에 서명하세요 (마우스·터치·펜)</span></div>
      <div class="sg-tools"><span>굵기</span>${SIG_PENS.map((p, k) => `<button type="button" data-sgp="${k}"${k === pen ? ' class="on"' : ''}>${p[0]}</button>`).join('')}
        <span style="flex:1"></span><button type="button" id="sgUndo">한 획 되돌리기</button><button type="button" id="sgClr">모두 지우고 다시</button></div>
    </div>
    <div class="sg-file" hidden>
      <label class="sg-drop" id="sgDrop"><input type="file" accept="image/*" id="sgFile" hidden><span id="sgFileTxt">서명 사진·그림 파일을 고르거나 여기로 끌어다 놓으세요<br><small>흰 바탕에 쓴 서명이면 바탕을 지우고 여백을 자릅니다</small></span><img id="sgFileImg" alt="넣을 서명" hidden></label>
    </div>
    <div class="td-act sg-act">${r.sig ? '<button type="button" class="ghost sg-del" id="sgDel">서명 지우기</button>' : ''}<span style="flex:1"></span><button type="button" class="ghost" id="sgNo">취소</button><button type="button" id="sgOk">저장</button></div>`;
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
  d.querySelectorAll('[data-sgm]').forEach(b => {
    b.onclick = () => {
      sigSt.mode = b.dataset.sgm;
      d.querySelectorAll('[data-sgm]').forEach(x => x.classList.toggle('on', x === b));
      d.querySelector('.sg-draw').hidden = sigSt.mode !== 'draw';
      d.querySelector('.sg-file').hidden = sigSt.mode !== 'file';
      if (sigSt.mode === 'draw') fit();
    };
  });
  // 그림 파일
  const take = async f => {
    if (!f || (!/^image\//.test(f.type || '') && !/\.(png|jpe?g|gif|bmp|webp)$/i.test(f.name || ''))) return;
    const s = await sigFromImage(f);
    if (!s) {
      alert('그림에서 서명을 찾지 못했습니다. 흰 바탕에 쓴 서명 사진을 넣어 주세요.');
      return;
    }
    sigSt.file = s;
    const im = d.querySelector('#sgFileImg');
    im.src = s.url;
    im.hidden = false;
    d.querySelector('#sgFileTxt').innerHTML = `${esc(f.name)}<br><small>다른 파일을 넣으려면 다시 누르거나 끌어다 놓으세요</small>`;
  };
  d.querySelector('#sgFile').onchange = e => take(e.target.files && e.target.files[0]).finally(() => (e.target.value = ''));
  const dr = d.querySelector('#sgDrop');
  dr.addEventListener('dragover', e => {
    e.preventDefault();
    e.stopPropagation();
    dr.classList.add('ov');
  });
  dr.addEventListener('dragleave', () => dr.classList.remove('ov'));
  dr.addEventListener('drop', e => {
    e.preventDefault();
    e.stopPropagation();
    dr.classList.remove('ov');
    take(e.dataTransfer.files && e.dataTransfer.files[0]);
  });
  // 닫기·지우기·저장
  const dirty = () => (sigSt.mode === 'draw' ? sigSt.strokes.length > 0 : !!sigSt.file);
  const close = () => {
    d.close();
    sigSt = null;
  };
  d.querySelector('#sgNo').onclick = () => {
    if (dirty() && !confirm('새 서명을 저장하지 않고 닫을까요?')) return;
    close();
  };
  d.oncancel = e => {
    if (sigSt && dirty() && !confirm('새 서명을 저장하지 않고 닫을까요?')) e.preventDefault();
    else sigSt = null;
  };
  const del = d.querySelector('#sgDel');
  if (del)
    del.onclick = () => {
      if (!confirm(`${dn(r.name)} 강사의 서명을 지울까요? 개인별 지급신청서에 서명이 들어가지 않습니다.`)) return;
      ['sig', 'sigW', 'sigH', 'sigSrc', 'sigAt'].forEach(k => delete r[k]);
      saveWork();
      close();
      render();
      showMsg(`${dn(r.name)} 강사의 서명을 지웠습니다`);
    };
  d.querySelector('#sgOk').onclick = async () => {
    const ok = d.querySelector('#sgOk');
    const s = sigSt.mode === 'draw' ? sigFromStrokes(sigSt.strokes) : sigSt.file;
    if (!s) {
      alert(sigSt.mode === 'draw' ? '서명을 그려 주세요.' : '서명 그림 파일을 넣어 주세요.');
      return;
    }
    if (r.sig && !confirm(`${dn(r.name)} 강사의 지금 서명을 새 서명으로 바꿀까요?`)) return;
    busyBtn(ok, '저장 중…');
    await new Promise(z => setTimeout(z, 30));
    r.sig = s.url;
    r.sigW = s.w;
    r.sigH = s.h;
    r.sigSrc = sigSt.mode;
    r.sigAt = sigYmd(new Date());
    saveWork();
    close();
    render();
    showMsg(`${dn(r.name)} 강사의 서명을 저장했습니다`);
  };
  if (!d.open) d.showModal();
  requestAnimationFrame(fit);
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
onPaper('click', '[data-act="sigEdit"]', 'edit', t => sigDlg(+t.dataset.i));
