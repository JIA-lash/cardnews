'use strict'
const W = 1080, H = 1350, $ = s => document.querySelector(s), RENDER = location.search === '?render'
const call = (cmd, o = {}) => webkit.messageHandlers.app.postMessage({ cmd, ...o })
const uid = () => Math.random().toString(36).slice(2, 10), copy = o => JSON.parse(JSON.stringify(o)), clamp = (v, a, b) => Math.min(b, Math.max(a, v))
// 웹 버전(web-only/bridge.js)이면 사진·글씨체 주소와 단축키 표시가 다르다
const WEB = window.JIA_WEB, pic = s => WEB ? WEB.img(s) : '/img/' + s, MOD = !WEB || /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl+'
const ask = m => WEB ? WEB.ask(m) : Promise.resolve(confirm(m))
// 기본 글씨체 네 칸: 맥 앱은 지아 글씨체, 웹 버전은 누구나 쓰는 기본 글씨체(bridge.js)
const [FR, FB, FM, FMR] = WEB ? WEB.base : ['느좋체 R', '느좋체 B', '신야르체 B', '신야르체 R']
const COLORS = ['#ffffff', '#151515', '#ffa01c', '#ff4b3a', '#34d17c', '#fcf49f', '#8c8c8c'], SIG = { r: '#ff4332', y: '#ffa01c', g: '#34d17c' }
let doc, cur = 0, sel = [], bgSel = false, z = .4, fit = true, undoS = [], redoS = [], base = '', fonts = [], pref = { styles: [], last: '' }, clip = null, editing = null, range = null, tab = 'slides', hover = null

/* ── 카드 그리기 (편집·미리보기·저장 공용) ── */
const rgba = (hex, a) => { const n = parseInt((hex || '#ffffff').slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a ?? 1})` }
const SH = v => v ? `0 2px ${4 + v * 18}px rgba(0,0,0,${.25 + v * .55})` : 'none'
function drawBg(c, b) {
  c.style.background = b.color || '#111'
  if (b.src) {
    const w = document.createElement('div'); w.className = 'bgw'
    const bar = b.bar || 0, hh = H - bar * 2; w.style.top = bar + 'px'; w.style.height = hh + 'px'
    const im = new Image(); im.decoding = 'sync'; im.src = pic(b.src)
    const k = Math.max(W / b.w, hh / b.h) * (b.z || 1), iw = b.w * k, ih = b.h * k
    im.style.cssText = `width:${iw}px;height:${ih}px;left:${(W - iw) * (b.x ?? .5)}px;top:${(hh - ih) * (b.y ?? .5)}px;filter:${b.blur ? `blur(${b.blur}px) ` : ''}saturate(${b.sat ?? 1}) brightness(${b.br ?? 1});${b.blur ? 'transform:scale(1.12)' : ''}`
    w.append(im); c.append(w)
  }
  const s = (bg) => { const d = document.createElement('div'); d.className = 'shade'; d.style.background = bg; c.append(d) }
  if (b.dim) s(`rgba(0,0,0,${b.dim})`)
  if (b.gb) s(`linear-gradient(to top,rgba(0,0,0,${b.gb}) 8%,rgba(0,0,0,0) 62%)`)
  if (b.gt) s(`linear-gradient(to bottom,rgba(0,0,0,${b.gt}) 4%,rgba(0,0,0,0) 48%)`)
}
const AX = { left: 0, center: -50, right: -100 }
function drawLayer(l) {
  const d = document.createElement('div'); d.className = 'ly'; d.dataset.id = l.id
  const s = d.style; s.left = l.x + 'px'; s.top = l.y + 'px'; s.opacity = l.op ?? 1
  if (l.t === 'text') {
    d.classList.add('tx'); if (l.w) { d.classList.add('fix'); s.width = l.w + 'px' }
    if (l.st === 'line' || l.st === 'glass') d.classList.add(l.st)
    s.transform = `translateX(${AX[l.al]}%) rotate(${l.rot || 0}deg)`
    s.fontFamily = `"${l.font}","${FR}",sans-serif`; s.fontSize = l.size + 'px'; s.lineHeight = l.lh; s.letterSpacing = l.ls + 'em'; s.textAlign = l.al; s.color = l.color
    const i = document.createElement('span'); i.className = 'in'; i.innerHTML = clean(l.html)
    if (l.st === 'text') s.textShadow = SH(l.sh)
    else {
      const t = l.st === 'line' ? i.style : s
      t.background = rgba(l.bg, l.ba); t.padding = `${l.pv}em ${l.ph}em`; t.borderRadius = l.st === 'dmL' ? '1em 1em 1em .25em' : l.st === 'dmR' ? '1em 1em .25em 1em' : (l.rad || 0) + 'px'
      if (l.bw) t.border = `${l.bw}px solid ${l.bc || '#151515'}`
      if (l.sh) t.boxShadow = `0 4px ${l.sh * 34}px rgba(0,0,0,${l.sh * .5})`
    }
    d.append(i)
  } else if (l.t === 'img') {
    d.classList.add('im'); s.width = l.w + 'px'; s.height = l.h + 'px'; s.transform = `rotate(${l.rot || 0}deg)`; s.borderRadius = (l.rad || 0) + 'px'
    if (l.bw) s.border = `${l.bw}px solid ${l.bc || '#fff'}`
    if (l.sh) s.boxShadow = `0 8px ${l.sh * 50}px rgba(0,0,0,${l.sh * .6})`
    const im = new Image(); im.decoding = 'sync'; im.src = pic(l.src); im.style.cssText = `object-position:${(l.px ?? .5) * 100}% ${(l.py ?? .5) * 100}%;transform:scale(${l.iz || 1});transform-origin:${(l.px ?? .5) * 100}% ${(l.py ?? .5) * 100}%`; d.append(im)
  } else {
    d.classList.add('sig'); const r = l.size; s.gap = r * .36 + 'px'; s.padding = r * .3 + 'px'; s.borderRadius = r + 'px'; s.transform = `rotate(${l.rot || 0}deg)`
    for (const k of 'ryg') { const b = document.createElement('b'); b.style.cssText = `width:${r}px;height:${r}px;background:${l.on === k ? SIG[k] : '#3b3b3b'};box-shadow:${l.on === k ? `0 0 ${r * .9}px ${SIG[k]}` : 'none'}`; d.append(b) }
  }
  return d
}
function drawCard(sl) { const c = document.createElement('div'); c.className = 'card'; drawBg(c, sl.bg); for (const l of sl.layers) c.append(drawLayer(l)); return c }
// 글 안에는 줄바꿈과 꾸밈(span)만 남긴다
const OKCSS = ['color', 'font-family', 'font-size', 'background-image', 'text-decoration', 'text-decoration-line', 'letter-spacing']
function clean(html) {
  const t = document.createElement('template'); t.innerHTML = html || ''
  const walk = n => { let o = ''; for (const c of n.childNodes) {
    if (c.nodeType === 3) o += c.data.replace(/​/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
    else if (c.nodeName === 'BR') o += '<br>'
    else if (c.nodeType === 1) { const st = [...OKCSS].map(p => c.style?.getPropertyValue(p) ? `${p}:${c.style.getPropertyValue(p)}` : '').filter(Boolean).join(';').replace(/"/g, "'"), k = walk(c)
      if (c.nodeName === 'DIV' && o && !o.endsWith('<br>')) o += '<br>'
      o += st && k ? `<span style="${st}">${k}</span>` : k } } return o }
  return walk(t.content)
}
const plain = l => { const t = document.createElement('div'); t.innerHTML = clean(l.html).replace(/<br>/g, '\n'); return t.textContent }

const regFont = f => { for (const x of f.files) { const ff = new FontFace(f.f, `url(${WEB ? x.i : '/font/' + x.i})`, { weight: String(x.w) }); document.fonts.add(ff); f.faces = (f.faces || []).concat(ff) } return f }
const sortFonts = a => a.sort((a, b) => (!!b.files.length - !!a.files.length) || a.n.localeCompare(b.n, 'ko'))
async function loadFonts() {
  const all = await call('fonts'); all.forEach(regFont)
  fonts = sortFonts(all.filter(f => f.ko))
  return all
}
async function needFonts(txt) { await Promise.all(fonts.filter(f => f.faces && txt.includes(f.f)).flatMap(f => f.faces.map(x => x.load().catch(() => 0)))) }
async function renderOnly(json) {
  const sl = JSON.parse(json); await booted; await needFonts(json + FR)
  const c = drawCard(sl); document.body.replaceChildren(c)
  await Promise.all([...c.querySelectorAll('img')].map(i => i.decode().catch(() => { throw new Error('사진을 찾지 못했어요') })))
  await document.fonts.ready; await new Promise(r => setTimeout(r, 120)); return true
}

/* ── 작업·되돌리기·저장 ── */
const S = () => doc.slides[cur], L = () => S().layers.filter(l => sel.includes(l.id)), one = () => sel.length === 1 ? S().layers.find(l => l.id === sel[0]) : null
const newSlide = () => ({ id: uid(), bg: { color: '#151515' }, layers: [] })
let saveT
function touch() { $('#saved').textContent = '저장 중…'; clearTimeout(saveT); saveT = setTimeout(flush, 500) }
async function flush() { clearTimeout(saveT); if (!doc) return; if (editing) grab(); doc.updated = Date.now(); try { await call('save', { id: doc.id, json: JSON.stringify(doc) }); $('#saved').textContent = '저장됨' } catch (e) { $('#saved').textContent = '저장 못 함'; toast(e.message || e) } }
const snap = () => JSON.stringify({ slides: doc.slides, media: doc.media })
// 한 번의 손질이 끝날 때마다 부른다
function commit(full = true) { const n = snap(); if (n === base) return; undoS.push([base, cur]); if (undoS.length > 120) undoS.shift(); redoS = []; base = n; touch(); thumb(cur); if (full) panel(); btns() }
function btns() { $('#bUndo').disabled = !undoS.length; $('#bRedo').disabled = !redoS.length }
function jump(from, to) { if (!from.length) return; const [j, c] = from.pop(); to.push([base, cur]); base = j; Object.assign(doc, JSON.parse(j)); cur = clamp(c, 0, doc.slides.length - 1); sel = []; touch(); all() }
function undo() { if (editing) return document.execCommand('undo'); jump(undoS, redoS) }
function redo() { if (editing) return document.execCommand('redo'); jump(redoS, undoS) }
async function openDoc(d) { if (doc) { endEdit(); await flush() } doc = d; doc.media ||= []; cur = 0; sel = []; undoS = []; redoS = []; base = snap(); $('#docName').value = d.name; await needFonts(base + FR + FB + FM); savePref({ last: d.id }); $('#saved').textContent = ''; all() }
const savePref = o => { Object.assign(pref, o); call('setPref', { json: JSON.stringify(pref) }) }
function newDoc() { openDoc({ id: 'c' + Date.now(), name: '새 카드뉴스', slides: [newSlide()], media: [] }).then(flush) }
const docs = async () => (await call('list')).map(j => { try { return JSON.parse(j) } catch { return null } }).filter(Boolean).sort((a, b) => b.updated - a.updated)
async function openList() {
  endEdit(); await flush(); const ds = await docs(), box = $('#works'); box.replaceChildren()
  await needFonts(JSON.stringify(ds.map(d => d.slides[0])))
  for (const d of ds) {
    const e = el('div', 'work' + (d.id === doc.id ? ' on' : '')), th = el('div', 'th'), b = el('div'); th.append(drawCard(d.slides[0])); const p = el('p'); p.textContent = d.name
    th.onclick = () => { $('#dlgList').close(); openDoc(d) }
    b.append(btn('열기', th.onclick), btn('복사본', async () => { const n = { ...copy(d), id: 'c' + Date.now(), name: d.name + ' 복사본' }; $('#dlgList').close(); await openDoc(n); flush() }))
    if (d.id !== doc.id) b.append(btn('지우기', async () => { if (await ask(WEB ? `'${d.name}' 작업을 지울까요? 되돌릴 수 없어요.` : `'${d.name}'을 휴지통으로 보낼까요?`)) { await call('trash', { id: d.id }); openList() } }, 'warn'))
    e.append(th, p, b); box.append(e)
  }
  if (!$('#dlgList').open) $('#dlgList').showModal()
}

/* ── 화면 ── */
const el = (t, c) => { const e = document.createElement(t); if (c) e.className = c; return e }
const btn = (t, f, c) => { const b = el('button', c); b.textContent = t; b.onclick = f; return b }
let toastT; function toast(m, ms = 2600) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms) }
function all() { side(); stage(); panel(); btns() }
function zoomNow() { const s = $('#stage'); if (fit) z = clamp(Math.min((s.clientWidth - 52) / W, (s.clientHeight - 52) / H), .15, 1.2); $('#zoom').value = z * 100; $('#zoomT').textContent = Math.round(z * 100) + '%' }
function stage() {
  zoomNow(); const p = $('#page'); p.style.width = W * z + 'px'; p.style.height = H * z + 'px'
  const c = drawCard(S()); c.style.transform = `scale(${z})`; liveVideo(c, S().bg); $('#card').replaceChildren(c); over()
}
// 영상 배경: 무대 카드에서만 실제로 움직인다 (목록·작은 그림은 고른 장면 사진)
let liveV = null
function liveVideo(c, b) {
  if (!b.video || !WEB?.vurl) { if (liveV) { liveV.pause(); liveV = null } return }
  const im = c.querySelector('.bgw img'); if (!im) return
  const vs = b.vs || 0, end = vs + (b.vd || 15)
  if (!liveV || liveV.dataset.id !== b.video) {
    liveV?.pause(); const v = liveV = document.createElement('video'); v.dataset.id = b.video; v.muted = true; v.playsInline = true; v.preload = 'auto'
    v.ontimeupdate = () => { if (v.currentTime >= +v.dataset.end || v.currentTime < +v.dataset.vs - .3) v.currentTime = +v.dataset.vs }
    v.onended = () => { v.currentTime = +v.dataset.vs; v.play().catch(() => {}) }
    WEB.vurl(b.video).then(u => { if (liveV !== v) return; v.src = u; v.currentTime = +v.dataset.vs; v.play().catch(() => {}) }, e => { if (liveV === v) { liveV = null; toast(e.message || e, 6000) } })
  }
  const v = liveV; if (v.dataset.vs !== String(vs)) { v.dataset.vs = vs; if (v.readyState) v.currentTime = vs } v.dataset.end = end
  v.style.cssText = im.style.cssText; im.after(v)
}
// 고른 것 하나만 다시 그린다 (글을 쓰는 중이면 글은 건드리지 않는다)
function redraw(l) {
  const o = node(l.id); if (!o) return stage(); const n = drawLayer(l)
  if (editing === l.id) { o.className = n.className; o.style.cssText = n.style.cssText; o.firstChild.style.cssText = n.firstChild.style.cssText } else o.replaceWith(n)
  over()
}
const node = id => $(`#card .ly[data-id="${id}"]`)
function rect(l) { const n = node(l.id); if (!n) return null; const w = n.offsetWidth, h = n.offsetHeight; return { x: l.t === 'text' ? l.x + w * AX[l.al] / 100 : l.x, y: l.y, w, h } }
let guides = []
/* ── 간격 재기: 눈에 보이는 모양(글자·상자)끼리의 거리 ── */
function vis(l) {
  const r = rect(l); if (!r || l.t !== 'text' || l.rot) return r
  if (l.st === 'text') { const c = Math.min(Math.round(r.h / 3), Math.max(0, Math.round((l.lh / 2 - .44) * l.size))); return { ...r, y: r.y + c, h: r.h - c * 2 } } // 상자가 없으면 줄 간격으로 생긴 빈 곳은 뺀다
  if (l.st === 'line') { const b = node(l.id).firstChild.getBoundingClientRect(), g = $('#page').getBoundingClientRect(); return { x: Math.round((b.left - g.left) / z), y: Math.round((b.top - g.top) / z), w: Math.round(b.width / z), h: Math.round(b.height / z) } }
  return r
}
const PX = { x: ['x', 'w', 'y', 'h'], y: ['y', 'h', 'x', 'w'] }
const uni = rs => { const x = Math.min(...rs.map(r => r.x)), y = Math.min(...rs.map(r => r.y)); return { x, y, w: Math.max(...rs.map(r => r.x + r.w)) - x, h: Math.max(...rs.map(r => r.y + r.h)) - y } }
const lap = (a, b, p, s) => Math.min(a[p] + a[s], b[p] + b[s]) - Math.max(a[p], b[p])
// 나란히 놓인 것은 한 묶음으로 보고 차례대로 줄 세운다
function units(ls, ax) {
  const [p, s] = PX[ax], out = []
  for (const q of ls.map(l => ({ ls: [l], r: vis(l) })).filter(q => q.r).sort((a, b) => a.r[p] - b.r[p] || a.r[p] + a.r[s] - b.r[p] - b.r[s])) {
    const t = out.at(-1); if (t && lap(t.r, q.r, p, s) > Math.min(t.r[s], q.r[s]) / 2) { t.ls.push(...q.ls); t.r = uni([t.r, q.r]) } else out.push(q) }
  return out
}
const others = () => S().layers.filter(l => !sel.includes(l.id)).map(l => { const r = vis(l); return r && { ...r, t: l.t } }).filter(Boolean)
// r의 앞(위·왼쪽)과 뒤(아래·오른쪽)에서 가장 가까운 것
function near(r, ax, rs) {
  const [p, s, q, t] = PX[ax], pickNear = (c, d) => { c = c.filter(o => d(o) >= -Math.min(o[s], r[s]) / 2); const a = c.filter(o => lap(o, r, q, t) > 0); if (ax === 'x') c = a; return (a.length ? a : c).sort((a, b) => d(a) - d(b))[0] }
  if (rs.some(o => o.t === 'text' && lap(o, r, q, t) > 0 && lap(o, r, p, s) > Math.min(o[s], r[s]) / 2)) return [] // 글끼리 포개져 있으면 재지 않는다
  return [pickNear(rs, o => r[p] - o[p] - o[s]), pickNear(rs, o => o[p] - r[p] - r[s])]
}
const gapOf = (a, b, ax) => b[PX[ax][0]] - a[PX[ax][0]] - a[PX[ax][1]]
// 움직이지 않는 것들끼리의 간격 목록
const still = (rs, ax) => rs.flatMap(a => { const b = near(a, ax, rs.filter(o => o !== a))[1]; return b ? [{ a, b, v: gapOf(a, b, ax), ax }] : [] }).filter(g => g.v > 0)
// 간격이 같아지는 자리까지 얼마나 더 가야 하는지
function evenSnap(r, ax, rs) {
  const [a, b] = near(r, ax, rs), vs = [...new Set(still(rs, ax).map(g => g.v))], c = []
  if (a) for (const v of vs) c.push(v - gapOf(a, r, ax)); if (b) for (const v of vs) c.push(gapOf(r, b, ax) - v)
  if (a && b) c.push((gapOf(r, b, ax) - gapOf(a, r, ax)) / 2)
  return c.filter(q => Math.abs(q) < 7 / z).sort((a, b) => Math.abs(a) - Math.abs(b))[0]
}
let gapOn = false
function gapMarks() {
  const ls = L(); if (!ls.length || editing) return []
  if (!gapOn) return ls.length < 2 ? [] : gapAxes(ls).flatMap(ax => { const u = units(ls, ax); return u.slice(1).map((b, i) => ({ a: u[i].r, b: b.r, v: gapOf(u[i].r, b.r, ax), ax })) }).filter(g => g.v > 0)
  const r = uni(ls.map(vis).filter(Boolean)), rs = others()
  return ['y', 'x'].flatMap(ax => { const [a, b] = near(r, ax, rs), m = []; if (a) m.push({ a, b: r, v: gapOf(a, r, ax), ax }); if (b) m.push({ a: r, b, v: gapOf(r, b, ax), ax })
    const vs = m.map(g => g.v); return [...m, ...still(rs, ax).filter(g => vs.includes(g.v) && !(a && b && g.a === a && g.b === b))] }).filter(g => g.v > 0)
}
function drawGap(o, g, same) {
  const [p, s, q, t] = PX[g.ax], l0 = Math.max(g.a[q], g.b[q]), l1 = Math.min(g.a[q] + g.a[t], g.b[q] + g.b[t]), d = el('div', 'gap ' + g.ax + (same ? ' same' : '')), n = el('span'); n.textContent = Math.round(g.v)
  d.style[g.ax === 'y' ? 'top' : 'left'] = (g.a[p] + g.a[s]) * z + 'px'; d.style[g.ax === 'y' ? 'height' : 'width'] = g.v * z + 'px'; d.style[g.ax === 'y' ? 'left' : 'top'] = (l0 + l1) / 2 * z + 'px'
  if (g.ax === 'y' && g.v * z < 26) n.style.left = (Math.max(g.a.x + g.a.w, g.b.x + g.b.w) - (l0 + l1) / 2) * z + 12 + 'px' // 좁으면 글을 가리지 않게 오른쪽 바깥에
  d.append(n); o.append(d)
}
// 고른 것들이 옆으로만 늘어서 있으면 양옆, 아니면 위아래
function gapAxes(ls) { const x = units(ls, 'x'), y = units(ls, 'y'); return y.length > 1 ? x.length > 1 && x.every((u, i) => !i || gapOf(x[i - 1].r, u.r, 'x') >= 0) && y.some((u, i) => i && gapOf(y[i - 1].r, u.r, 'y') < 0) ? ['x'] : ['y'] : x.length > 1 ? ['x'] : [] }
function setGap(ls, ax, v) { let e; for (const u of units(ls, ax)) { const p = PX[ax][0], d = e === undefined ? 0 : Math.round(e + v - u.r[p]); for (const l of u.ls) { l[p] += d; place(l) } e = u.r[p] + d + u.r[PX[ax][1]] } over() }
function evenGap(ls, ax) { const u = units(ls, ax), [p, s] = PX[ax], z1 = u.at(-1).r; setGap(ls, ax, Math.max(0, Math.round((z1[p] + z1[s] - u[0].r[p] - u.reduce((a, b) => a + b.r[s], 0)) / (u.length - 1)))); commit() }
const place = l => { const n = node(l.id); n.style.left = l.x + 'px'; n.style.top = l.y + 'px' }
let gapIns = []
function gapInput(name, get, start, set) {
  const i = el('input'); i.type = 'number'; i.step = 1; i.setAttribute('aria-label', name + ' 간격'); i.value = get() ?? ''; if (i.value === '') i.placeholder = '—'
  let st = null; i.onfocus = () => { st = start(); gapOn = true; over(); i.select() }
  i.oninput = () => { if (i.value === '' || !Number.isFinite(+i.value)) return; st ??= start(); gapOn = true; set(st, Math.round(+i.value)); over() }
  i.onchange = () => commit(false); i.onblur = () => { st = null; gapOn = false; commit(false); over() }; i.onkeydown = e => { if (e.key === 'Enter') i.blur() }
  gapIns.push([i, get]); return row(name, i)
}
function gapSec(l) {
  if (!vis(l)) return null // 아직 화면에 안 그려짐
  const at = k => near(vis(l), k < 2 ? 'y' : 'x', others())[k % 2], rows = ['위', '아래', '왼쪽', '오른쪽'].map((t, k) => { const ax = k < 2 ? 'y' : 'x', f = k % 2 === 0
    if (!at(k)) return null
    return gapInput(t, () => { const r = vis(l), o = r && at(k); return o ? f ? gapOf(o, r, ax) : gapOf(r, o, ax) : '' }, () => at(k), (o, v) => { const r = vis(l); if (!o || !r) return; l[ax] += f ? v - gapOf(o, r, ax) : gapOf(r, o, ax) - v; place(l) }) }).filter(Boolean)
  if (!rows.length) return null
  const g = el('div', 'gaps'), h = el('p', 'hint'); g.append(...rows); h.textContent = '가장 가까운 것까지의 거리예요. 숫자를 바꾸면 이 글상자가 움직여요.'; return sec('간격', g, h)
}
function over() {
  for (const [i, get] of gapIns) if (i.isConnected && document.activeElement !== i) i.value = get() ?? ''
  const o = $('#over'); o.replaceChildren()
  const put = (c, r, rot) => { const d = el('div', c); d.style.cssText = `left:${r.x * z}px;top:${r.y * z}px;width:${r.w * z}px;height:${r.h * z}px;transform:rotate(${rot || 0}deg)`; o.append(d); return d }
  for (const l of L()) { const r = rect(l); if (!r) continue; const d = put('sel', r, l.rot)
    if (sel.length === 1 && editing !== l.id) {
      for (const [k, x, y] of [['nw', 0, 0], ['ne', 100, 0], ['sw', 0, 100], ['se', 100, 100]]) handle(d, 'h', k, x, y)
      if (l.t !== 'sig') { handle(d, 'h s', 'e', 100, 50); handle(d, 'h s', 'w', 0, 50) }
      if (l.t === 'img') { handle(d, 'h n', 'n', 50, 0); handle(d, 'h n', 's', 50, 100) }
    } }
  if (hover && !sel.includes(hover) && !editing) { const l = S().layers.find(l => l.id === hover), r = l && rect(l); if (r) put('hov', r, l.rot) }
  const gs = gapMarks(); for (const g of gs) drawGap(o, g, gs.some(x => x !== g && x.ax === g.ax && x.v === g.v))
  for (const [k, v] of guides) { const d = el('div', k); d.style[k === 'gx' ? 'left' : 'top'] = v * z + 'px'; o.append(d) }
}
function handle(d, c, k, x, y) { const h = el('div', c); h.dataset.k = k; h.style.left = x + '%'; h.style.top = y + '%'; h.style.cursor = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', e: 'ew-resize', w: 'ew-resize', n: 'ns-resize', s: 'ns-resize' }[k]; d.append(h) }

/* ── 왼쪽: 슬라이드·사진 ── */
function side() {
  for (const b of $('#tabs').children) b.classList.toggle('on', b.dataset.v === tab)
  $('#slides').hidden = tab !== 'slides'; $('#media').hidden = tab !== 'media'
  const f = $('#navFoot'); f.replaceChildren(tab === 'slides' ? btn('장 추가', addSlide) : btn('사진·영상 넣기', pick))
  if (tab === 'media') return mediaList()
  const box = $('#slides'), top = box.scrollTop; box.replaceChildren(); doc.slides.forEach((s, i) => box.append(slideItem(s, i))); box.scrollTop = top
}
function slideItem(s, i) {
  const e = el('div', 'sl' + (i === cur ? ' on' : '')), n = el('span'), th = el('div', 'th'), a = el('div', 'act'); n.textContent = i + 1; th.append(...thumbIn(s)); e.draggable = true
  a.append(btn('복제', ev => { ev.stopPropagation(); endEdit(); const c = copy(s); c.id = uid(); c.layers.forEach(l => l.id = uid()); doc.slides.splice(i + 1, 0, c); cur = i + 1; sel = []; commit(); all() }))
  if (doc.slides.length > 1) a.append(btn('지우기', ev => { ev.stopPropagation(); endEdit(); doc.slides.splice(i, 1); cur = clamp(cur > i ? cur - 1 : cur, 0, doc.slides.length - 1); sel = []; commit(); all(); toast('지웠어요. ' + MOD + 'Z로 되돌릴 수 있어요') }, 'warn'))
  e.append(n, th, a); e.onclick = () => go(i)
  e.ondragstart = ev => { ev.dataTransfer.setData('text/x-slide', i); ev.dataTransfer.effectAllowed = 'move'; dragI = i }
  e.ondragover = ev => { if (dragI === null) return; ev.preventDefault(); const r = e.getBoundingClientRect(), after = ev.clientY > r.top + r.height / 2; marks(); e.classList.add(after ? 'end' : 'to') }
  e.ondrop = ev => { if (dragI === null) return; ev.preventDefault(); let to = i + (e.classList.contains('end') ? 1 : 0); const id = S().id, [m] = doc.slides.splice(dragI, 1); if (dragI < to) to--; doc.slides.splice(to, 0, m); cur = doc.slides.findIndex(s => s.id === id); dragI = null; commit(); all() }
  e.ondragend = () => { dragI = null; marks() }
  return e
}
let dragI = null; const marks = () => document.querySelectorAll('.sl').forEach(x => x.classList.remove('to', 'end'))
function thumb(i) { if (tab !== 'slides') return; const t = $('#slides').children[i]?.querySelector('.th'); if (t) t.replaceChildren(...thumbIn(doc.slides[i])) }
const thumbIn = s => { const c = [drawCard(s)]; if (s.bg.video) { const t = el('em', 'vtag'); t.textContent = '영상'; c.push(t) } return c }
function go(i) { endEdit(); cur = clamp(i, 0, doc.slides.length - 1); sel = []; bgSel = false; hover = null; [...$('#slides').children].forEach((e, k) => e.classList.toggle('on', k === cur)); $('#slides').children[cur]?.scrollIntoView({ block: 'nearest' }); stage(); panel() }
function addSlide() { endEdit(); doc.slides.splice(cur + 1, 0, newSlide()); cur++; sel = []; commit(); all(); $('#slides').children[cur].scrollIntoView({ block: 'nearest' }) }
function mediaList() {
  const box = $('#media'); box.replaceChildren()
  for (const m of doc.media) {
    const e = el('div', 'md'), im = new Image(), a = el('div', 'act'); im.src = pic(m.src); im.alt = m.name || ''; e.title = m.name || ''; e.append(im)
    if (m.video) { const t = el('em'); t.textContent = '영상'; e.append(t) }
    const use = f => m.video ? pickFrame(m, f) : f(m)
    a.append(btn('배경으로', () => use(setBg)), btn('위에 붙이기', () => use(m => addImg(m)))); e.append(a); box.append(e)
  }
}
function setBg(m) { endEdit(); const b = S().bg; Object.assign(b, { src: m.src, w: m.w, h: m.h, x: .5, y: .5, z: 1, dim: b.dim ?? .3 }); for (const k of ['video', 'vs', 'vd', 'vdur', 'mute']) delete b[k]; if (m.video) Object.assign(b, { video: m.video, vs: m.vs, vd: m.vd, vdur: m.dur }); sel = []; commit(); stage(); panel() }
const MAXV = 60 // 인스타 캐러셀 영상 한 장 길이 상한
function addImg(m, at) { endEdit(); const w = Math.min(760, m.w), l = { id: uid(), t: 'img', src: m.src, w, h: Math.round(w * m.h / m.w), rad: 0, rot: 0 }; l.x = Math.round((W - w) / 2); l.y = Math.round((H - l.h) / 2); S().layers.push(l); sel = [l.id]; commit(); stage(); panel() }
async function pick() { importPaths(await call('pick')) }
async function importPaths(ps, use) {
  $('#drop').classList.remove('on'); let last
  for (const p of ps) { toast('넣는 중…', 20000); try { last = await call('import', { path: p }); doc.media.unshift(last) } catch (e) { toast(e.message || e); return } }
  if (!last) return; toast(ps.length + '개 넣었어요')
  if (use && ps.length === 1) last.video ? pickFrame(last, S().bg.src ? addImg : setBg) : S().bg.src ? addImg(last) : setBg(last)
  else { tab = 'media'; side() }
  commit(false)
}
let fr = null
function pickFrame(m, then) {
  fr = { m, then, busy: false }; $('#fVid').style.display = WEB?.vurl && then === setBg ? '' : 'none'; const t = $('#fT'); t.max = Math.max(0, m.dur - .1); t.value = m.dur / 2; $('#fImg').src = pic(m.src); $('#dlgFrame').showModal(); showFrame()
}
async function showFrame() { if (fr.busy) { fr.again = true; return } fr.busy = true; const t = +$('#fT').value; $('#fTx').textContent = t.toFixed(1) + '초'; try { $('#fImg').src = await call('frame', { path: fr.m.video, t }) } catch (e) { toast(e.message || e) } fr.busy = false; if (fr.again) { fr.again = false; showFrame() } }

/* ── 글상자 ── */
const T = o => ({ t: 'text', st: 'text', html: '', font: FR, size: 52, color: '#151515', lh: 1.36, ls: -.01, al: 'left', bg: '#ffffff', ba: 1, pv: .26, ph: .46, rad: 0, rot: 0, ...o })
const STYLES = [
  ['흰 상자', { st: 'box' }], ['검정 상자', { st: 'box', bg: '#151515', color: '#ffffff' }], ['강조 상자', { st: 'box', bg: '#ffa01c', font: FB, size: 58 }],
  ['줄박스', { st: 'line', lh: 1.62, pv: .16, ph: .3, size: 60 }], ['큰 제목', { font: FB, size: 150, color: '#ffffff', lh: 1.12, sh: .4, al: 'center' }], ['명조 한 줄', { font: 'FM', size: 62, color: '#ffffff', lh: 1.5, sh: .4, al: 'center', ls: -.04 }],
  ['혼잣말', { st: 'box', color: '#8c8c8c', size: 42 }], ['받은 톡', { st: 'dmL', bg: '#ffffff', pv: .42, ph: .7, size: 50 }], ['보낸 톡', { st: 'dmR', bg: '#fee94e', pv: .42, ph: .7, size: 50 }],
  ['유리', { st: 'glass', ba: .22, color: '#ffffff', pv: .6, ph: .8, rad: 28 }], ['메모지', { st: 'box', bg: '#fcf49f', pv: .9, ph: .9, font: 'FM', sh: .5, rot: -2 }], ['그냥 글', { color: '#ffffff', sh: .4 }]]
function addText(o) {
  endEdit(); o = copy(o); if (o.font === 'FM') o.font = FM; const l = { ...T(o), id: uid(), html: o.html || '글을 써 주세요', y: 560 }; l.x = l.al === 'center' ? W / 2 : l.al === 'right' ? W - 110 : 110
  const last = S().layers.filter(x => x.t === 'text').pop(); if (last) { const r = rect(last); if (r && r.y + r.h + 200 < H) l.y = Math.round(r.y + r.h + 24) }
  S().layers.push(l); sel = [l.id]; commit(); stage(); panel(); startEdit(l, true)
}
function startEdit(l, allText) {
  if (editing === l.id) return; endEdit(); sel = [l.id]; editing = l.id; const i = node(l.id).firstChild; i.contentEditable = 'true'; i.focus()
  if (allText) document.getSelection().selectAllChildren(i)
  i.oninput = () => { over(); touch() }
  i.onkeydown = e => { if (e.isComposing || e.keyCode === 229) return
    if (e.key === 'Enter') { e.preventDefault(); if (e.metaKey || e.ctrlKey) { endEdit(); stage(); panel() } else document.execCommand('insertLineBreak') }
    if (e.key === 'Escape') { e.preventDefault(); endEdit(); stage(); panel() } }
  i.onpaste = e => { e.preventDefault(); document.execCommand('insertHTML', false, e.clipboardData.getData('text/plain').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\r?\n/g, '<br>')) }
  over(); panel()
}
function grab() { const l = S().layers.find(l => l.id === editing), n = l && node(l.id); if (n) l.html = clean(n.firstChild.innerHTML).replace(/(<br>)$/, (m) => n.firstChild.innerHTML.endsWith('<br><br>') ? m : '') ; return l }
function endEdit() {
  if (!editing) return; const l = grab(), i = node(l.id)?.firstChild; editing = null; range = null
  if (i) { i.removeAttribute('contenteditable'); i.blur() } document.getSelection().removeAllRanges()
  if (!plain(l).trim()) { S().layers = S().layers.filter(x => x !== l); sel = [] }
  commit(false); over()
}
document.addEventListener('selectionchange', () => { if (!editing) return; const s = document.getSelection(), i = node(editing)?.firstChild; if (s.rangeCount && i && i.contains(s.anchorNode) && i.contains(s.focusNode)) range = s.getRangeAt(0).cloneRange() })
// 글자 일부를 골라 뒀으면 그 부분만, 아니면 글상자 전체
function style(prop, css, val, cssVal) {
  const ls = L().filter(l => l.t === 'text'); if (!ls.length) return
  if (editing && range && !range.collapsed) {
    const f = range.extractContents(), sp = el('span'); f.querySelectorAll('span').forEach(s => s.style.removeProperty(css)); sp.style.setProperty(css, cssVal ?? val); sp.append(f); range.insertNode(sp)
    range.selectNodeContents(sp); const s = document.getSelection(); node(editing).firstChild.focus(); s.removeAllRanges(); s.addRange(range); grab(); commit(false); over(); return
  }
  if (!prop) return toast('꾸밀 글자를 먼저 드래그해서 골라 주세요')
  if (editing) grab()
  for (const l of ls) { l[prop] = val; redraw(l) }
}
function unstyle() { if (editing) endEdit(); for (const l of L()) if (l.t === 'text') l.html = plain(l).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>'); commit(); stage() }

/* ── 고르기·끌기·크기 ── */
const pt = e => { const r = $('#page').getBoundingClientRect(); return { x: (e.clientX - r.left) / z, y: (e.clientY - r.top) / z } }
const hit = e => e.target.closest?.('#card .ly')?.dataset.id
$('#stage').addEventListener('pointerdown', e => {
  if (e.button) return; const k = e.target.dataset.k; if (k) return resize(e, k)
  const id = hit(e); if (editing && id === editing) return
  endEdit(); document.activeElement?.blur?.(); hover = null
  if (!id) { const inside = e.target.closest('#card'); const was = bgSel; sel = []; bgSel = !!inside; stage(); panel(); if (inside && was && S().bg.src) panBg(e); return }
  bgSel = false
  if (e.shiftKey) sel = sel.includes(id) ? sel.filter(x => x !== id) : [...sel, id]; else if (!sel.includes(id)) sel = [id]
  over(); panel(); if (!sel.includes(id)) return
  const p0 = pt(e), ls = L(), st = ls.map(l => ({ l, x: l.x, y: l.y, r: rect(l) })); let moved = false
  const x0 = Math.min(...st.map(s => s.r.x)), y0 = Math.min(...st.map(s => s.r.y)), x1 = Math.max(...st.map(s => s.r.x + s.r.w)), y1 = Math.max(...st.map(s => s.r.y + s.r.h))
  const vs = others(), v0 = uni(ls.map(vis)), rs = S().layers.filter(l => !sel.includes(l.id)).map(rect).filter(Boolean), xs = [W / 2, 80, W - 80, ...rs.flatMap(r => [r.x, r.x + r.w, r.x + r.w / 2])], ys = [H / 2, 100, H - 100, ...rs.flatMap(r => [r.y, r.y + r.h])]
  drag(e, ev => { const p = pt(ev); let dx = p.x - p0.x, dy = p.y - p0.y; if (!moved && Math.hypot(dx, dy) * z < 3) return; moved = gapOn = true; guides = []
    if (!ev.metaKey && !ev.ctrlKey) { const sn = (cs, ts, d, g) => { let b = 7 / z, o = 0, at; for (const c of cs) for (const t of ts) { const q = t - c - d; if (Math.abs(q) < Math.abs(b)) { b = q; o = q; at = t } } if (at !== undefined) guides.push([g, at]); return o }
      // 줄맞춤보다 간격이 같아지는 자리가 더 가까우면 그쪽에 붙는다
      const both = (cs, ts, d, g, ax) => { const a = sn(cs, ts, d, g), e = evenSnap({ ...v0, x: v0.x + (ax === 'x' ? d : dx), y: v0.y + (ax === 'y' ? d : dy) }, ax, vs), on = guides.some(q => q[0] === g); if (e === undefined || on && Math.abs(a) <= Math.abs(e)) return a; guides = guides.filter(q => q[0] !== g); return e }
      dx += both([x0, x1, (x0 + x1) / 2], xs, dx, 'gx', 'x'); dy += both([y0, y1, (y0 + y1) / 2], ys, dy, 'gy', 'y') }
    for (const s of st) { s.l.x = Math.round(s.x + dx); s.l.y = Math.round(s.y + dy); const n = node(s.l.id); n.style.left = s.l.x + 'px'; n.style.top = s.l.y + 'px' } over()
  }, () => { guides = []; gapOn = false; over(); if (moved) commit() })
})
function drag(e, mv, up) { e.preventDefault(); const m = ev => mv(ev), u = () => { removeEventListener('pointermove', m); removeEventListener('pointerup', u); up() }; addEventListener('pointermove', m); addEventListener('pointerup', u) }
function panBg(e) { const b = S().bg, p0 = pt(e), x = b.x ?? .5, y = b.y ?? .5, hh = H - (b.bar || 0) * 2, k = Math.max(W / b.w, hh / b.h) * (b.z || 1), ox = W - b.w * k, oy = hh - b.h * k
  drag(e, ev => { const p = pt(ev); if (Math.abs(ox) > 1) b.x = clamp(x + (p.x - p0.x) / ox, 0, 1); if (Math.abs(oy) > 1) b.y = clamp(y + (p.y - p0.y) / oy, 0, 1); stage() }, () => commit()) }
function resize(e, k) {
  e.stopPropagation(); const l = one(), r = rect(l), p0 = pt(e), a = -(l.rot || 0) * Math.PI / 180, s0 = copy(l), L0 = k.includes('w'), T0 = k.includes('n')
  const fx = L0 ? r.x + r.w : r.x, fy = T0 ? r.y + r.h : r.y
  drag(e, ev => { const p = pt(ev), dx0 = p.x - p0.x, dy0 = p.y - p0.y, dx = (dx0 * Math.cos(a) - dy0 * Math.sin(a)) * (L0 ? -1 : 1), dy = (dx0 * Math.sin(a) + dy0 * Math.cos(a)) * (T0 ? -1 : 1)
    if (k.length === 2) { const q = Math.max(.08, ((r.w + dx) * r.w + (r.h + dy) * r.h) / (r.w * r.w + r.h * r.h))
      if (l.t === 'img') { l.w = Math.round(s0.w * q); l.h = Math.round(s0.h * q) } else { l.size = clamp(Math.round(s0.size * q), 10, 500); if (s0.w) l.w = Math.round(s0.w * q) } }
    else if (k === 'e' || k === 'w') l.w = Math.round(Math.max(40, r.w + dx)); else l.h = Math.round(Math.max(40, r.h + dy))
    gapOn = true; redraw(l); const n = rect(l); l.x = Math.round((L0 ? fx - n.w : fx) - (l.t === 'text' ? n.w * AX[l.al] / 100 : 0)); l.y = Math.round(T0 ? fy - n.h : fy); redraw(l)
  }, () => { gapOn = false; over(); commit() })
}
$('#stage').addEventListener('dblclick', e => { const id = hit(e), l = id && S().layers.find(l => l.id === id); if (l?.t === 'text' && editing !== id) startEdit(l) })
$('#stage').addEventListener('pointermove', e => { if (e.buttons) return; const h = hit(e) || null; if (h !== hover) { hover = h; over() } })
const typing = () => editing || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && document.activeElement.type !== 'range'
addEventListener('keydown', e => {
  if (typing() || document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey) return
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
  if (d) { e.preventDefault(); document.activeElement?.blur?.(); if (!sel.length) return go(cur + (d[0] || d[1])); const n = e.shiftKey ? 10 : 1; gapOn = true; clearTimeout(gapT); gapT = setTimeout(() => { gapOn = false; over() }, 1200); for (const l of L()) { l.x += d[0] * n; l.y += d[1] * n; redraw(l) } clearTimeout(nudge); nudge = setTimeout(commit, 300) }
  else if ((e.key === 'Backspace' || e.key === 'Delete') && sel.length) { e.preventDefault(); del() }
  else if (e.key === 'Enter' && one()?.t === 'text') { e.preventDefault(); startEdit(one(), true) }
  else if (e.key === 'Escape') { sel = []; bgSel = false; over(); panel() }
})
let nudge, gapT
function del() { S().layers = S().layers.filter(l => !sel.includes(l.id)); sel = []; editing = null; commit(); stage(); panel() }
function copyLayers() { if (typing() || !sel.length) return false; clip = copy(L()); call('layerCopied', { text: clip.filter(l => l.t === 'text').map(plain).join('\n') }); toast('복사했어요'); return true }
function pasteLayers(src) { src = src || clip; if (typing() || !src) return false; const same = src.some(c => S().layers.some(l => l.id === c.id)), ns = copy(src).map(l => ({ ...l, id: uid(), x: l.x + (same ? 30 : 0), y: l.y + (same ? 30 : 0) })); S().layers.push(...ns); sel = ns.map(l => l.id); commit(); stage(); panel(); return true }
function dupLayers() { if (!typing() && sel.length) pasteLayers(L()) }

/* ── 오른쪽 ── */
const sec = (t, ...k) => { const s = el('section'); if (t) { const h = el('h3'); h.textContent = t; s.append(h) } s.append(...k.filter(Boolean)); return s }
function slider(name, v, a, b, st, f) { const l = el('label'), n = el('span'), w = el('span', 'rg'), r = el('input'), t = el('input'); n.textContent = name; r.type = 'range'; t.type = 'number'; for (const i of [r, t]) { i.min = a; i.max = b; i.step = st; i.value = v; i.setAttribute('aria-label', name) }
  r.oninput = () => { t.value = r.value; f(+r.value) }; t.onchange = () => { r.value = t.value; f(+t.value); commit(false) }; r.onchange = () => commit(false); w.append(r, t); l.append(n, w); return l }
function seg(opts, v, f) { const s = el('div', 'seg'); for (const [k, t] of opts) { const b = btn(t, () => { f(k); commit() }, k === v ? 'on' : ''); b.onmousedown = e => e.preventDefault(); s.append(b) } return s }
const row = (t, e) => { const r = el('div', 'row'), s = el('span'); s.textContent = t; r.append(s, e); return r }
function swatches(v, f, none) { const w = el('div', 'sw'); const add = (c, cls) => { const b = el('button', cls); if (c) b.style.background = c; b.title = c || '없음'; b.setAttribute('aria-label', c || '없음'); b.onmousedown = e => e.preventDefault(); b.onclick = () => { f(c); commit(false) }; w.append(b) }
  if (none) add('', 'no'); COLORS.forEach(c => add(c)); const c = el('input'); c.type = 'color'; c.value = v || '#ffffff'; c.title = '다른 색'; c.oninput = () => f(c.value); c.onchange = () => commit(false); w.append(c); return w }
function panel() {
  const p = $('#panel'), top = p.scrollTop; gapIns = []; gapOn = false; p.replaceChildren(); const l = one(), ls = L()
  if (ls.length > 1) many(p, ls); else if (l) ({ text: textPanel, img: imgPanel, sig: sigPanel })[l.t](p, l); else { addPanel(p); bgPanel(p) }
  p.append(layerList()); p.scrollTop = top
}
function addPanel(p) {
  const g = el('div', 'styles')
  for (const [n, o] of STYLES) { const b = btn('', () => addText(o)), s = el('span'); s.textContent = n; const q = T(o); s.style.cssText = `font-family:"${o.font === 'FM' ? FM : q.font}";font-size:${WEB && o.font === 'FM' ? 13.5 : q.st === 'text' ? 17 : 15}px;color:${q.color};${q.st === 'text' ? '' : `background:${rgba(q.bg, q.ba)};border-radius:${q.st.startsWith('dm') ? 10 : 2}px`}`; b.append(s); g.append(b) }
  ;(pref.styles || []).forEach((o, i) => { const b = btn('', () => addText(o.s)), s = el('span'), x = el('span', 'x'); s.textContent = o.n; s.style.cssText = `font-family:"${o.s.font}";font-size:15px;color:${o.s.color};${o.s.st === 'text' ? '' : `background:${rgba(o.s.bg, o.s.ba)}`}`; x.textContent = '×'; x.title = '내 스타일 지우기'; x.onclick = e => { e.stopPropagation(); pref.styles.splice(i, 1); savePref({}); panel() }; b.append(s, x); g.append(b) })
  const h = el('p', 'hint'); h.textContent = '누르면 카드에 들어가요. 글은 두 번 눌러서 고쳐요.'
  const b = el('div', 'btns'); b.append(btn('신호등 넣기', () => { endEdit(); const l = { id: uid(), t: 'sig', on: 'y', size: 30, x: 80, y: 84 }; S().layers.push(l); sel = [l.id]; commit(); stage(); panel() }))
  p.append(sec('글상자 넣기', g, h, b))
}
function bgPanel(p) {
  const b = S().bg, up = (k, v) => { b[k] = v; stage() }, bs = el('div', 'btns')
  bs.append(btn('사진 바꾸기', () => { tab = 'media'; side(); toast('왼쪽 사진에 마우스를 올리고 배경으로를 눌러 주세요') })); if (b.src) bs.append(btn(b.video ? '영상 빼기' : '사진 빼기', () => { for (const k of ['src', 'video', 'vs', 'vd', 'vdur', 'mute']) delete b[k]; b.dim = 0; b.gb = 0; commit(); stage() }))
  const s = sec('배경', bs)
  if (b.video) { const d = b.vdur || 60, h = el('p', 'hint'); h.textContent = `영상이에요. 저장하면 이 장은 MP4로 나와요(인스타 캐러셀 영상은 ${MAXV}초까지). 길이만큼 저장 시간이 걸려요.`
    s.append(slider('시작 (초)', b.vs || 0, 0, Math.max(0, Math.floor((d - .5) * 10) / 10), .1, v => { b.vs = v; b.vd = Math.min(b.vd || 15, Math.max(.5, d - v)); stage() }), slider('길이 (초)', b.vd || 15, .5, Math.min(MAXV, Math.floor(d * 10) / 10), .1, v => { b.vd = Math.min(v, d - (b.vs || 0)); stage() }),
      row('소리', seg([[false, '켜기'], [true, '끄기']], !!b.mute, v => b.mute = v)), h)
    bs.append(btn('영상 멈추고 사진으로', () => { for (const k of ['video', 'vs', 'vd', 'vdur', 'mute']) delete b[k]; commit(); stage(); panel(); toast('고른 장면만 사진으로 남겼어요') })) }
  if (b.src) s.append(slider('어둡게', Math.round((b.dim || 0) * 100), 0, 95, 1, v => up('dim', v / 100)), slider('아래 어둡게', Math.round((b.gb || 0) * 100), 0, 100, 1, v => up('gb', v / 100)), slider('위 어둡게', Math.round((b.gt || 0) * 100), 0, 100, 1, v => up('gt', v / 100)),
    slider('확대', Math.round((b.z || 1) * 100), 100, 400, 1, v => up('z', v / 100)), slider('좌우 위치', Math.round((b.x ?? .5) * 100), 0, 100, 1, v => up('x', v / 100)), slider('위아래 위치', Math.round((b.y ?? .5) * 100), 0, 100, 1, v => up('y', v / 100)),
    slider('색 진하기', Math.round((b.sat ?? 1) * 100), 0, 200, 1, v => up('sat', v / 100)), slider('흐리게', b.blur || 0, 0, 60, 1, v => up('blur', v)), slider('위아래 검정 띠', b.bar || 0, 0, 450, 5, v => up('bar', v)))
  s.append(row('바탕색', el('span')), swatches(b.color, c => up('color', c)))
  if (b.src) { const h = el('p', 'hint'); h.textContent = '배경을 한 번 누른 뒤 끌면 사진 위치가 움직여요.'; s.append(h) }
  p.append(s)
}
function many(p, ls) {
  const b = el('div', 'btns'), R = ls.map(l => [l, rect(l)]), x0 = Math.min(...R.map(r => r[1].x)), x1 = Math.max(...R.map(r => r[1].x + r[1].w))
  const al = k => () => { for (const [l, r] of R) l.x += Math.round(k === 0 ? x0 - r.x : k === 1 ? (x0 + x1) / 2 - r.x - r.w / 2 : x1 - r.x - r.w); stage(); commit() }
  b.append(btn('왼쪽 맞춤', al(0)), btn('가운데 맞춤', al(1)), btn('오른쪽 맞춤', al(2)), btn('하나 더', dupLayers), btn('지우기', del, 'warn')); p.append(sec(ls.length + '개 고름', b))
  for (const ax of gapAxes(ls)) {
    const n = ax === 'y' ? '위아래' : '양옆', get = () => { const u = units(ls, ax), v = u.slice(1).map((b, i) => gapOf(u[i].r, b.r, ax)); return v.every(x => x === v[0]) ? v[0] : '' }
    const s = sec('간격 맞추기', gapInput(n + ' 간격', get, () => 1, (_, v) => setGap(ls, ax, v))), h = el('p', 'hint'), g = el('div', 'btns')
    if (units(ls, ax).length > 2) { g.append(btn(n + ' 똑같이', () => evenGap(ls, ax))); s.append(g) }
    h.textContent = (ax === 'y' ? '맨 위' : '맨 왼쪽') + ' 것은 그대로 있고 나머지가 움직여요.' + (get() === '' ? ' 지금은 간격이 서로 달라요.' : ''); s.append(h); p.append(s)
  }
}
function fontRow(l) {
  const q = el('div', 'fonts'); for (const [t, f] of [[WEB ? '고딕' : '느좋체R', FR], [WEB ? '고딕 굵게' : '느좋체B', FB], [WEB ? '명조 굵게' : '명조B', FM], [WEB ? '명조' : '명조R', FMR]]) { const b = btn(t, () => { style('font', 'font-family', f, `'${f}'`); commit() }, l.font === f ? 'on' : ''); b.style.fontFamily = `"${f}"`; b.onmousedown = e => e.preventDefault(); q.append(b) }
  const s = el('select'); for (const f of fonts) { const o = el('option'); o.value = f.f; o.textContent = f.n; o.selected = f.f === l.font; s.append(o) }
  if (!fonts.some(f => f.f === l.font)) { const o = el('option'); o.value = l.font; o.textContent = l.font + ' (없음)'; o.selected = true; s.prepend(o) }
  const use = async f => { await needFonts(f); style('font', 'font-family', f, `'${f}'`); commit() }
  s.onchange = () => use(s.value)
  return [q, row('다른 글씨체', s), ...(WEB ? [WEB.fontTools(use)] : [])]
}
function swapFont(l) { // 이 글상자의 글씨체를 작업 전체에서 다른 것으로
  const s = el('select'), o0 = el('option'); o0.textContent = '고르기'; o0.value = ''; s.append(o0); for (const f of fonts) { const o = el('option'); o.value = f.f; o.textContent = f.n; s.append(o) }
  s.onchange = async () => { if (!s.value) return; endEdit(); await needFonts(s.value); const a = l.font, b = s.value, re = new RegExp(`font-family:\\s*'?${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'?(?=[";,])`, 'g'); for (const sl of doc.slides) for (const x of sl.layers) if (x.t === 'text') { if (x.font === a) x.font = b; x.html = x.html.replace(re, () => `font-family:'${b}'`) } commit(); all(); toast('모든 장에서 바꿨어요') }
  return row('모든 장에서 바꾸기', s)
}
function textPanel(p, l) {
  const set = k => v => { if (editing) grab(); l[k] = v; redraw(l) }, b = el('div', 'btns')
  b.append(btn(editing ? '글 다 썼어요' : '글 고치기', () => { if (editing) { endEdit(); stage(); panel() } else startEdit(l) }, 'main'), btn('하나 더', () => { endEdit(); sel = [l.id]; dupLayers() }), btn('지우기', del, 'warn'))
  const h = el('p', 'hint'); h.textContent = editing ? '글자 일부를 드래그해서 고르면 글씨체·색·크기가 그 부분만 바뀌어요. Esc를 누르면 끝나요.' : '글을 두 번 눌러도 고칠 수 있어요.'
  p.append(sec('글상자', b, h)); if (!editing) { const g = gapSec(l); if (g) p.append(g) }
  const hl = el('div', 'btns'), nd = (t, f) => { const x = btn(t, f); x.onmousedown = e => e.preventDefault(); return x }
  hl.append(nd('형광펜', () => style('', 'background-image', '', 'linear-gradient(transparent 58%, #ffd23fcc 58%, #ffd23fcc 92%, transparent 92%)')), nd('밑줄', () => style('', 'text-decoration', '', 'underline')), nd('꾸밈 모두 지우기', unstyle))
  const size = slider('크기', l.size, 14, 320, 1, v => { if (editing && range && !range.collapsed) style('', 'font-size', '', v / l.size + 'em'); else set('size')(v) })
  p.append(sec('글씨', ...fontRow(l), size, swatches(l.color, c => style('color', 'color', c)), hl, seg([['left', '왼쪽'], ['center', '가운데'], ['right', '오른쪽']], l.al, v => { const r = rect(l); l.al = v; l.x = Math.round(r.x - r.w * AX[v] / 100); if (editing) grab(); redraw(l) }),
    slider('줄 간격', l.lh, .9, 2.4, .02, set('lh')), slider('글자 간격', Math.round(l.ls * 100), -12, 30, 1, v => set('ls')(v / 100)), swapFont(l)))
  const bx = sec('상자', seg([['text', '없음'], ['box', '상자'], ['line', '줄박스'], ['glass', '유리']], l.st, v => { l.st = v; if (v === 'glass' && l.ba > .6) l.ba = .25; if ((v === 'box' || v === 'line') && l.ba < .6) l.ba = 1; redraw(l) }))
  if (l.st !== 'text') bx.append(swatches(l.bg, c => { set('bg')(c); }), slider('진하기', Math.round(l.ba * 100), 0, 100, 1, v => set('ba')(v / 100)), slider('위아래 여백', l.pv, 0, 2, .02, set('pv')), slider('양옆 여백', l.ph, 0, 2, .02, set('ph')), slider('모서리 둥글게', l.rad || 0, 0, 80, 1, set('rad')))
  bx.append(slider('그림자', Math.round((l.sh || 0) * 100), 0, 100, 1, v => set('sh')(v / 100)), slider('기울이기', l.rot || 0, -45, 45, 1, set('rot')), slider('비치게', Math.round((1 - (l.op ?? 1)) * 100), 0, 90, 1, v => set('op')(1 - v / 100)))
  const bb = el('div', 'btns'); if (l.w) bb.append(btn('폭을 글에 맞추기', () => { if (editing) endEdit(); l.w = null; commit(); stage() }))
  bb.append(btn('내 스타일로 저장', () => { if (editing) endEdit(); const { id, x, y, w, html, t, ...s } = copy(l); pref.styles = [...(pref.styles || []), { n: '내 스타일 ' + ((pref.styles || []).length + 1), s }]; savePref({}); toast('글상자 넣기에 저장했어요') })); bx.append(bb); p.append(bx)
}
function imgPanel(p, l) {
  const set = k => v => { l[k] = v; redraw(l) }, b = el('div', 'btns'); b.append(btn('배경으로 쓰기', () => { const m = [...doc.media, { src: l.src, w: l.w, h: l.h }].find(m => m.src === l.src); S().layers = S().layers.filter(x => x !== l); setBg(m) }), btn('하나 더', dupLayers), btn('지우기', del, 'warn'))
  const h = el('p', 'hint'); h.textContent = '모서리를 끌면 크기, 옆을 끌면 잘라내기예요.'
  p.append(sec('사진', b, h)); const g = gapSec(l); if (g) p.append(g)
  p.append(sec('다듬기', slider('안쪽 확대', Math.round((l.iz || 1) * 100), 100, 400, 1, v => set('iz')(v / 100)), slider('좌우 위치', Math.round((l.px ?? .5) * 100), 0, 100, 1, v => set('px')(v / 100)), slider('위아래 위치', Math.round((l.py ?? .5) * 100), 0, 100, 1, v => set('py')(v / 100)),
    slider('모서리 둥글게', l.rad || 0, 0, 200, 1, set('rad')), slider('테두리', l.bw || 0, 0, 40, 1, set('bw')), swatches(l.bc || '#ffffff', set('bc')), slider('그림자', Math.round((l.sh || 0) * 100), 0, 100, 1, v => set('sh')(v / 100)), slider('기울이기', l.rot || 0, -45, 45, 1, set('rot'))))
}
function sigPanel(p, l) { const b = el('div', 'btns'); b.append(btn('지우기', del, 'warn')); p.append(sec('신호등', seg([['r', '빨강'], ['y', '주황'], ['g', '초록']], l.on, v => { l.on = v; redraw(l) }), slider('크기', l.size, 12, 200, 1, v => { l.size = v; redraw(l) }), slider('기울이기', l.rot || 0, -90, 90, 1, v => { l.rot = v; redraw(l) }), b)) }
function layerList() {
  const box = el('div'), ls = S().layers
  ;[...ls].reverse().forEach(l => { const r = el('div', 'lay' + (sel.includes(l.id) ? ' on' : '')), n = el('b'), i = ls.indexOf(l); n.textContent = l.t === 'text' ? plain(l).replace(/\n/g, ' ') : l.t === 'img' ? '사진' : '신호등'
    const mv = d => e => { e.stopPropagation(); endEdit(); const k = ls.indexOf(l), t = clamp(k + d, 0, ls.length - 1); ls.splice(k, 1); ls.splice(t, 0, l); commit(); stage() }
    const a = btn('▲', mv(1)), c = btn('▼', mv(-1)); a.title = '앞으로'; c.title = '뒤로'; a.disabled = i === ls.length - 1; c.disabled = !i
    r.append(n, a, c); r.onclick = e => { endEdit(); sel = e.shiftKey ? [...new Set([...sel, l.id])] : [l.id]; over(); panel() }; r.ondblclick = () => l.t === 'text' && startEdit(l); box.append(r) })
  const tx = ls.filter(l => l.t === 'text'), b = el('div', 'btns'); if (tx.length > 1) b.append(btn('글상자 모두 고르기', () => { endEdit(); sel = tx.map(l => l.id); bgSel = false; over(); panel() }))
  return sec('이 장에 있는 것', ls.length ? box : null, tx.length > 1 ? b : null)
}

/* ── 전체 글·저장 ── */
const ordered = s => s.layers.filter(l => l.t === 'text').sort((a, b) => a.y - b.y)
function openScript() { endEdit(); const b = $('#script'); b.replaceChildren(); doc.slides.forEach((s, i) => { const d = el('div'), n = el('b'), p = el('p'); n.textContent = i + 1; p.textContent = ordered(s).map(plain).join('\n\n') || '(글 없음)'; d.append(n, p); d.ondblclick = () => { $('#dlgScript').close(); go(i) }; b.append(d) }); $('#dlgScript').showModal() }
const nn = i => String(i + 1).padStart(2, '0')
async function exportSlides(is) { endEdit(); await flush(); try { const r = await call('export', { name: doc.name, slides: is.map(i => JSON.stringify(doc.slides[i])), names: is.map(i => is.length > 1 ? nn(i) : `${doc.name} ${nn(i)}`) }); if (r) toast('저장했어요') ; return r } catch (e) { toast(e.message || e, 6000) } }
const exportAll = () => exportSlides(doc.slides.map((_, i) => i)), exportOne = () => exportSlides([cur])
const exported = (a, b) => toast(`저장하는 중… ${a}/${b}`, 9000)

const booted = (async () => {
  if (RENDER) { document.body.className = 'render'; document.body.replaceChildren(); await loadFonts(); return }
  $('#bList').onclick = openList; $('#bNew').onclick = newDoc; $('#bUndo').onclick = () => { endEdit(); undo() }; $('#bRedo').onclick = () => { endEdit(); redo() }; $('#bScript').onclick = openScript; $('#bExport').onclick = exportAll; $('#bOne').onclick = exportOne
  $('#docName').onchange = e => { doc.name = e.target.value.trim() || '카드뉴스'; touch() }; $('#docName').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) e.target.blur() }
  $('#zoom').oninput = e => { fit = false; endEdit(); z = e.target.value / 100; stage() }; $('#bFit').onclick = () => { fit = true; endEdit(); stage() }
  for (const b of $('#tabs').children) b.onclick = () => { endEdit(); tab = b.dataset.v; side() }
  document.querySelectorAll('[data-x]').forEach(b => b.onclick = () => b.closest('dialog').close())
  $('#sCopy').onclick = () => { call('copyText', { text: doc.slides.map((s, i) => `${i + 1}장\n${ordered(s).map(plain).join('\n')}`).join('\n\n') }); toast('복사했어요') }
  $('#fVid').onclick = async () => { try { const t = +$('#fT').value, m = await call('frame', { path: fr.m.video, t, keep: true }); Object.assign(m, { name: fr.m.name + ' 영상', video: fr.m.video, dur: fr.m.dur, vs: 0, vd: Math.round(Math.min(MAXV, fr.m.dur) * 10) / 10 }); $('#dlgFrame').close(); setBg(m); toast('영상을 배경으로 넣었어요. 저장하면 이 장은 MP4 영상으로 나와요', 5000) } catch (e) { toast(e.message || e) } }
  $('#fT').oninput = showFrame; $('#fUse').onclick = async () => { try { const m = await call('frame', { path: fr.m.video, t: +$('#fT').value, keep: true }); m.name = fr.m.name + ' 장면'; doc.media.unshift(m); $('#dlgFrame').close(); fr.then(m); side() } catch (e) { toast(e.message || e) } }
  addEventListener('resize', () => { if (fit && !editing) stage() })
  let dropT; const dropOff = () => { clearTimeout(dropT); $('#drop').classList.remove('on') }
  addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); $('#drop').classList.add('on'); clearTimeout(dropT); dropT = setTimeout(dropOff, 300) } }); addEventListener('dragleave', e => { if (!e.relatedTarget) dropOff() }); addEventListener('drop', () => setTimeout(dropOff, 0), true); addEventListener('dragend', dropOff); addEventListener('mousedown', dropOff, true); addEventListener('keydown', e => { if (e.key === 'Escape') dropOff() }, true); addEventListener('blur', dropOff)
  try { pref = { ...pref, ...JSON.parse(await call('pref')) } } catch {}
  addEventListener('jia-redraw', () => all())
  await loadFonts(); const ds = await docs(), d = ds.find(d => d.id === pref.last) || ds[0]; d ? await openDoc(d) : newDoc()
})()
