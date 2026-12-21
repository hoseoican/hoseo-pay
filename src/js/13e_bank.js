/* =====================================================================
   통장 사본: 강사 명부 › 통장 사본 칸 / 공용 강사 명단 고치기 칸 → 「통장 사본」 창
   - 그림(JPG·PNG 등) 또는 PDF(첫 쪽)를 받아 돌리기 → 긴 쪽 1600px 안 JPEG(약 200KB)로 명부 줄 bk(data URL) · bkW · bkH · bkAt
   - 한 번 넣으면 이 PC의 그 강사(같은 사람)가 든 모든 기안 명부에 함께
   - 동기화는 서명처럼 따로 떼어(19b dbsSigOut: sg|사업|해시) · 개인별 지급신청서 「통장 사본」 쪽에 자동으로 붙임(18b hwPutBank)
   - 화면 목록에는 그림 대신 「넣음」만(개인정보) · 바꾸기 · 지우기 · 저장 안 하고 닫기는 한 번 더 확인
   ===================================================================== */
const BK = { max: 1600, q: 0.82, cap: 360000 };
let bkSt = null;
// 같은 사람(이 PC에서 접근할 수 있는 모든 사업 기안)의 명부 줄
function bkRows(r) {
  const k = rosKey(r);
  const p = poolPeople().find(x => x.key === k || x.refs.some(y => y.r === r));
  const rows = p ? p.refs.map(y => y.r) : [];
  return rows.includes(r) ? rows : [r, ...rows];
}
// 파일 → 캔버스(PDF는 첫 쪽)
async function bkCanvasOf(f) {
  const isPdf = /pdf$/i.test(f.type || '') || /\.pdf$/i.test(f.name || '');
  if (isPdf) {
    const lib = await pdfjsLoad(),
      pdf = await lib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise,
      pg = await pdf.getPage(1),
      v0 = pg.getViewport({ scale: 1 }),
      vp = pg.getViewport({ scale: Math.min(4, BK.max / Math.max(v0.width, v0.height)) }),
      c = document.createElement('canvas');
    c.width = Math.round(vp.width);
    c.height = Math.round(vp.height);
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvasContext: x, viewport: vp }).promise;
    return c;
  }
  if (!/^image\//.test(f.type || '') && !/\.(png|jpe?g|gif|bmp|webp)$/i.test(f.name || ''))
    throw new Error('그림(JPG · PNG) 또는 PDF 파일을 넣어 주세요');
  const url = URL.createObjectURL(f);
  try {
    const im = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('그림 파일을 읽지 못했습니다'));
      i.src = url;
    });
    const k = Math.min(1, BK.max / Math.max(im.naturalWidth, im.naturalHeight)),
      c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.naturalWidth * k));
    c.height = Math.max(1, Math.round(im.naturalHeight * k));
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(im, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}
// 돌린(rot = 0·90·180·270) 그림 → JPEG(용량이 크면 화질 · 크기를 줄임)
function bkEncode(src, rot) {
  const side = rot % 180 !== 0;
  let scale = 1,
    q = BK.q,
    out;
  for (let i = 0; i < 4; i++) {
    const W = Math.round((side ? src.height : src.width) * scale),
      H = Math.round((side ? src.width : src.height) * scale),
      c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, W, H);
    x.translate(W / 2, H / 2);
    x.rotate((rot * Math.PI) / 180);
    x.drawImage(src, (-src.width * scale) / 2, (-src.height * scale) / 2, src.width * scale, src.height * scale);
    out = { url: c.toDataURL('image/jpeg', q), w: W, h: H };
    if (out.url.length * 0.75 <= BK.cap) break;
    scale *= 0.8;
    q = Math.max(0.6, q - 0.08);
  }
  return out;
}
function bkDlg(r, title) {
  if (!r) return;
  const ro = typeof poolEditOk === 'function' && !poolEditOk();
  bkSt = { r, src: null, rot: 0, out: null, del: false };
  const d = dlgGet('tmDlg', 'tidy bkd'),
    mask = $('eSec').checked,
    acct = [r.bank, mask && r.acct ? String(r.acct).replace(/\d(?=[\d-]{4})/g, '*') : r.acct].filter(Boolean).join(' ');
  d.setAttribute('aria-labelledby', 'bsTitle');
  d.innerHTML = `<h3 id="bsTitle">통장 사본 <small>${esc(dn(r.name))}</small></h3>
    <label class="bk-drop" id="bsDrop"><input type="file" accept="image/*,.pdf,application/pdf" id="bsFile" hidden${ro ? ' disabled' : ''}>
      <img id="bsImg" alt="${eAttr(dn(r.name))} 통장 사본"${r.bk ? ` src="${r.bk}"` : ' hidden'}>
      <span id="bsTxt"${r.bk ? ' hidden' : ''}>${ro ? '통장 사본이 없습니다' : '통장 사본 그림(JPG · PNG) 또는 PDF를 고르거나 여기로 끌어다 놓으세요<br><small>PDF는 첫 쪽을 넣습니다</small>'}</span></label>
    <p class="bk-note">명부 계좌: <b>${esc(acct) || '없음'}</b> — 그림 속 계좌와 같은지 눈으로 확인하세요${r.bkAt ? ` · 넣은 날 ${esc(sigMD(r.bkAt))}` : ''}</p>
    <p class="bk-msg" id="bsMsg" role="status" aria-live="polite"></p>
    <div class="td-act bk-act">${
      ro
        ? '<span style="flex:1"></span><button type="button" id="bsNo">닫기</button>'
        : `<button type="button" class="ghost" id="bsPick">파일 고르기</button><button type="button" class="ghost" id="bsL" aria-label="왼쪽으로 돌리기">왼쪽으로 돌리기</button><button type="button" class="ghost" id="bsR" aria-label="오른쪽으로 돌리기">오른쪽으로 돌리기</button>${r.bk ? '<button type="button" class="ghost sg-del" id="bsDel">통장 사본 지우기</button>' : ''}<span style="flex:1"></span><button type="button" class="ghost" id="bsNo">취소</button><button type="button" id="bsOk">저장</button>`
    }</div>`;
  const q = s => d.querySelector(s),
    msg = (t, bad) => {
      q('#bsMsg').textContent = t;
      q('#bsMsg').classList.toggle('bad', !!bad);
    };
  const show = () => {
    if (!bkSt.src) return;
    bkSt.out = bkEncode(bkSt.src, bkSt.rot);
    q('#bsImg').src = bkSt.out.url;
    q('#bsImg').hidden = false;
    q('#bsTxt').hidden = true;
  };
  const dirty = () => !!bkSt && !!bkSt.out;
  const close = () => {
    d.close();
    bkSt = null;
  };
  q('#bsNo').onclick = () => {
    if (dirty() && !confirm('새 통장 사본을 저장하지 않고 닫을까요?')) return;
    close();
  };
  d.oncancel = e => {
    if (dirty() && !confirm('새 통장 사본을 저장하지 않고 닫을까요?')) e.preventDefault();
    else bkSt = null;
  };
  if (!ro) {
    const take = async f => {
      if (!f) return;
      msg('읽는 중…');
      try {
        bkSt.src = await bkCanvasOf(f);
        bkSt.rot = 0;
        show();
        msg(`${f.name} · 사진이 누워 있으면 돌리기를 누르세요`);
      } catch (e) {
        msg(e.message || String(e), true);
      }
    };
    q('#bsFile').onchange = e => take(e.target.files && e.target.files[0]).finally(() => (e.target.value = ''));
    q('#bsPick').onclick = () => q('#bsFile').click();
    const dr = q('#bsDrop');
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
    const turn = k => {
      if (!bkSt.src) {
        // 이미 넣은 사본을 돌림
        if (!r.bk) return msg('먼저 통장 사본 파일을 넣어 주세요.', true);
        const im = new Image();
        im.onload = () => {
          const c = document.createElement('canvas');
          c.width = im.naturalWidth;
          c.height = im.naturalHeight;
          c.getContext('2d').drawImage(im, 0, 0);
          bkSt.src = c;
          bkSt.rot = (k + 360) % 360;
          show();
        };
        im.src = r.bk;
        return;
      }
      bkSt.rot = (bkSt.rot + k + 360) % 360;
      show();
    };
    q('#bsL').onclick = () => turn(-90);
    q('#bsR').onclick = () => turn(90);
    const rows = bkRows(r),
      where = () => [...new Set(rows.map(x => (bkRowGian(x) || '').trim()).filter(Boolean))];
    const del = q('#bsDel');
    if (del)
      del.onclick = () => {
        if (
          !confirm(
            `${dn(r.name)} 강사의 통장 사본을 지울까요?\n이 PC의 기안 ${rows.length}곳 명부에서 함께 지워지고, 개인별 지급신청서에 통장 사본이 들어가지 않습니다.`
          )
        )
          return;
        rows.forEach(x => ['bk', 'bkW', 'bkH', 'bkAt'].forEach(f => delete x[f]));
        bkSaved(title, `${dn(r.name)} 강사의 통장 사본을 지웠습니다`);
        close();
      };
    q('#bsOk').onclick = async () => {
      if (!bkSt.out) return msg('통장 사본 파일을 넣어 주세요.', true);
      const w = where();
      if (r.bk && !confirm(`${dn(r.name)} 강사의 지금 통장 사본을 새 그림으로 바꿀까요?`)) return;
      if (rows.length > 1 && !confirm(`${dn(r.name)} 강사가 든 기안 ${rows.length}곳 명부에 함께 넣을까요?\n${w.join(', ')}`)) return;
      busyBtn(q('#bsOk'), '저장 중…');
      await new Promise(z => setTimeout(z, 30));
      const at = sigYmd(new Date());
      rows.forEach(x => Object.assign(x, { bk: bkSt.out.url, bkW: bkSt.out.w, bkH: bkSt.out.h, bkAt: at }));
      bkSaved(title, `${dn(r.name)} 강사의 통장 사본을 저장했습니다` + (rows.length > 1 ? ` · 기안 ${rows.length}곳` : ''));
      close();
    };
  }
  if (!d.open) d.showModal();
}
// 명부 줄이 든 기안 이름(확인 창 안내용)
function bkRowGian(r) {
  const w = (typeof wsReady !== 'undefined' && wsReady ? wsets.list : []).find(x => ((x.id === wsets.cur ? work : x.work).roster || []).includes(r));
  return w ? w.name : '';
}
function bkSaved(title, m) {
  saveWork();
  wsetsPersist();
  render();
  showMsg(m);
}
// 개인별 지급신청서용: 이 강사의 통장 사본(지금 사업 기안 명부에서, 서명과 같은 방식)
const bankFor = (name, jumin) => rosImgFor('bk', name, jumin);
onPaper('click', '[data-act="bkEdit"],[data-act="bkPool"]', 'edit', t => {
  if (t.dataset.act === 'bkEdit') return bkDlg(work.roster[+t.dataset.i]);
  const p = poolPeople().find(x => x.key === rosSel);
  if (p && p.refs.length) bkDlg(p.refs[0].r);
});
