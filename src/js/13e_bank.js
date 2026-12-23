/* =====================================================================
   통장 사본: 강사 명부 › 통장 사본 칸 / 공용 강사 명단 고치기 칸 → 「통장 사본」 창
   - 그림(JPG·PNG 등) 또는 PDF(첫 쪽)를 네 모서리에 맞춰 펴서 자르기(13g cropBox) → 긴 쪽 1600px 안 JPEG(약 200KB)로 명부 줄 bk(data URL) · bkW · bkH · bkAt
   - 한 번 넣으면 이 PC의 그 강사(같은 사람)가 든 모든 기안 명부에 함께
   - 공용 강사 명단에 그림이 있거나(13h) 기안이 없는 강사면 명부 줄 대신 명단에 저장
   - 동기화는 서명처럼 따로 떼어(19b dbsSigOut: sg|사업|해시) · 개인별 지급신청서 「통장 사본」 쪽에 자동으로 붙임(18b hwPutBank)
   - 화면 목록에는 그림 대신 「넣음」만(개인정보) · 바꾸기 · 지우기 · 저장 안 하고 닫기는 한 번 더 확인
   ===================================================================== */
const BK = { max: 1600, q: 0.82, cap: 360000 };
// 같은 사람(이 PC에서 접근할 수 있는 모든 사업 기안)의 명부 줄
function bkRows(r) {
  const k = rosKey(r);
  const p = poolPeople().find(x => x.key === k || x.refs.some(y => y.r === r));
  const rows = p ? p.refs.map(y => y.r) : [];
  return rows.includes(r) ? rows : [r, ...rows];
}
// 다듬은 그림 → JPEG(용량이 크면 화질 · 크기를 줄임)
function bkEncode(src) {
  let c = src,
    q = BK.q,
    out;
  for (let i = 0; i < 5; i++) {
    out = { url: c.toDataURL('image/jpeg', q), w: c.width, h: c.height };
    if (out.url.length * 0.75 <= BK.cap) break;
    c = imgToCanvas(c, Math.max(c.width, c.height) * 0.8);
    q = Math.max(0.6, q - 0.08);
  }
  return out;
}
const bkAcct = r => [r.bank, $('eSec').checked && r.acct ? String(r.acct).replace(/\d(?=[\d-]{4})/g, '*') : r.acct].filter(Boolean).join(' ');
function bkHtml(r, ro) {
  const bk = rosImg(r, 'bk');
  const head = `<h3 id="bsTitle">통장 사본 <small>${esc(dn(r.name))}</small></h3>`,
    note = `<p class="cr-note"><b>명부 계좌: ${esc(bkAcct(r)) || '없음'}</b>그림 속 계좌와 같은지 확인하세요${bk && bk.at ? `<br>넣은 날 ${esc(sigMD(bk.at))}` : ''}</p>`;
  if (ro)
    return `${head}<div class="bk-drop ro">${bk ? `<img src="${bk.url}" alt="${eAttr(dn(r.name))} 통장 사본">` : '통장 사본이 없습니다'}</div>${note}
    <div class="td-act bk-act"><span style="flex:1"></span><button type="button" id="bsNo">닫기</button></div>`;
  return `${head}<input type="file" accept="image/*,.pdf,application/pdf" id="bsFile" hidden aria-label="통장 사본 파일">
    <button type="button" class="bk-drop" id="bsDrop"><b>통장 사본 그림(JPG · PNG) 또는 PDF</b>누르거나 여기로 끌어다 놓으세요<small>여백은 자동으로 자르고, 비스듬한 사진은 반듯하게 폅니다 · PDF는 첫 쪽</small></button>
    <div class="cr-work" id="bsWork" hidden><div id="bsCrop"></div>
      <div class="cr-side"><b>저장될 모습</b><div class="cr-out"><img id="bsImg" alt="저장될 통장 사본"></div>${note}</div></div>
    <p class="bk-msg" id="bsMsg" role="status" aria-live="polite"></p>
    <div class="td-act bk-act"><button type="button" class="ghost" id="bsPick">파일 고르기</button>${bk ? '<button type="button" class="ghost danger" id="bsDel">통장 사본 지우기</button>' : ''}<span style="flex:1"></span><button type="button" class="ghost" id="bsNo">취소</button><button type="button" id="bsOk">저장</button></div>`;
}
// file: 명부 칸에 놓은 파일(13g rosDrop)
function bkDlg(r, file) {
  if (!r) return;
  const ro = !poolEditOk(),
    now = rosImg(r, 'bk'),
    home = poolImgHome(r, 'bk'), // 공용 강사 명단에 둘 사람키('' = 명부 줄에)
    d = dlgGet('tmDlg', 'tidy bkd'),
    q = s => d.querySelector(s);
  d.setAttribute('aria-labelledby', 'bsTitle');
  d.innerHTML = bkHtml(r, ro);
  let crop = null,
    tmr = 0;
  const close = () => {
      d.takeFile = null;
      if (d.open) d.close();
    },
    leave = () => !(crop && crop.dirty) || confirm('다듬은 통장 사본을 저장하지 않고 닫을까요?');
  q('#bsNo').onclick = () => leave() && close();
  d.oncancel = e => {
    if (leave()) d.takeFile = null;
    else e.preventDefault();
  };
  if (!ro) {
    const msg = (t, bad) => {
      q('#bsMsg').textContent = t;
      q('#bsMsg').classList.toggle('bad', !!bad);
    };
    const prev = () => {
      clearTimeout(tmr);
      tmr = setTimeout(() => crop.on && q('#bsImg') && (q('#bsImg').src = crop.thumb(480).toDataURL('image/jpeg', 0.85)), 60);
    };
    crop = cropBox(q('#bsCrop'), { free: true, find: cropFindSheet, onChange: prev });
    const show = (c, fresh) => {
      crop.load(c, fresh);
      q('#bsDrop').hidden = true;
      q('#bsWork').hidden = false;
      q('#bsPick').textContent = '다른 파일';
    };
    d.takeFile = async f => {
      if (!f) return;
      msg('읽는 중…');
      try {
        const c = await imgCanvasOf(f);
        if (!d.open || !q('#bsCrop')) return;
        show(c, true);
        msg(`${f.name} · 점 네 개를 통장 모서리에 맞추면 그 안쪽만 반듯하게 저장됩니다`);
      } catch (e) {
        msg(e.message || String(e), true);
      }
    };
    q('#bsFile').onchange = e => d.takeFile(e.target.files[0]).finally(() => (e.target.value = ''));
    q('#bsPick').onclick = q('#bsDrop').onclick = () => q('#bsFile').click();
    if (now && !file)
      imgLoad(now.url)
        .then(im => q('#bsCrop') && show(imgToCanvas(im, CROP.src), false))
        .catch(() => msg('저장된 통장 사본을 열지 못했습니다. 다른 파일을 넣어 주세요.', true));
    const rows = bkRows(r),
      del = q('#bsDel');
    if (del)
      del.onclick = () => {
        if (
          !confirm(
            `${dn(r.name)} 강사의 통장 사본을 지울까요?\n${home ? '공용 강사 명단과 이 강사가 든 모든 기안에서' : `이 PC의 기안 ${rows.length}곳 명부에서`} 함께 지워지고, 개인별 지급신청서에 통장 사본이 들어가지 않습니다.`
          )
        )
          return;
        rows.forEach(x => ['bk', 'bkW', 'bkH', 'bkAt'].forEach(f => delete x[f]));
        if (home) poolImgPut([{ key: home, name: exactName(dn(r.name)), f: 'bk', v: null }]);
        close();
        bkSaved(`${dn(r.name)} 강사의 통장 사본을 지웠습니다`);
      };
    q('#bsOk').onclick = async () => {
      if (!crop.on) return msg('통장 사본 파일을 넣어 주세요.', true);
      if (!crop.dirty) return msg('바뀐 것이 없습니다. 점을 옮기거나 다른 파일을 넣은 뒤 저장하세요.', true);
      const w = [...new Set(rows.map(x => (bkRowGian(x) || '').trim()).filter(Boolean))];
      if (
        now &&
        !confirm(
          `${dn(r.name)} 강사의 지금 통장 사본을 새 그림으로 바꿀까요?\n${home && !r._pool ? '이 강사가 든 모든 기안에 적용됩니다. ' : ''}잘라 낸 부분은 되돌릴 수 없고, 필요하면 파일을 다시 넣어야 합니다.`
        )
      )
        return;
      if (!home && rows.length > 1 && !confirm(`${dn(r.name)} 강사가 든 기안 ${rows.length}곳 명부에 함께 넣을까요?\n${w.join(', ')}`)) return;
      const ok = q('#bsOk');
      busyBtn(ok, '저장 중…');
      await new Promise(z => setTimeout(z, 30));
      try {
        const o = bkEncode(crop.cut(BK.max)),
          at = sigYmd(new Date());
        rows.forEach(x => (!home || x.bk) && Object.assign(x, { bk: o.url, bkW: o.w, bkH: o.h, bkAt: at }));
        if (home) await poolImgPut([{ key: home, name: exactName(dn(r.name)), f: 'bk', v: { ...o, at } }]);
      } catch (e) {
        ok.disabled = false;
        ok.textContent = '저장';
        return msg('저장하지 못했습니다: ' + (e.message || e), true);
      }
      close();
      bkSaved(`${dn(r.name)} 강사의 통장 사본을 저장했습니다` + (home ? ' · 공용 강사 명단' : rows.length > 1 ? ` · 기안 ${rows.length}곳` : ''));
    };
  }
  if (!d.open) d.showModal();
  if (file && !ro) d.takeFile(file);
}
// 명부 줄이 든 기안 이름(확인 창 안내용)
function bkRowGian(r) {
  const w = (typeof wsReady !== 'undefined' && wsReady ? wsets.list : []).find(x => ((x.id === wsets.cur ? work : x.work).roster || []).includes(r));
  return w ? w.name : '';
}
function bkSaved(m) {
  saveWork();
  wsetsPersist();
  render();
  showMsg(m);
}
// 개인별 지급신청서용: 이 강사의 통장 사본(지금 사업 기안 명부에서, 서명과 같은 방식)
const bankFor = (name, jumin) => rosImgFor('bk', name, jumin);
// 공용 강사 명단에서 고른 강사
function bkPoolOpen(file) {
  const p = poolPeople().find(x => x.key === ROS.sel);
  if (p) bkDlg(poolRow(p), file);
}
onPaper('click', '[data-act="bkEdit"],[data-act="bkPool"]', 'edit', t =>
  t.dataset.act === 'bkEdit' ? bkDlg(work.roster[+t.dataset.i]) : bkPoolOpen()
);
