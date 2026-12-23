'use strict'
// 웹 버전 전용: 맥 앱(main.swift)이 하던 일 — 보관·사진 넣기·영상 장면·PNG 저장 — 을 브라우저가 대신한다.
// 사진과 작업은 이 브라우저 안(IndexedDB)에만 있고 어디로도 보내지 않는다.
;(() => {
  const PW = 1080, PH = 1350, MAXPX = 2700, V = document.currentScript.src.split('?')[1] || ''
  const FONTS = [['기본 고딕', 'gothic-r'], ['기본 고딕 굵게', 'gothic-b'], ['기본 명조 굵게', 'myeongjo-b'], ['기본 명조', 'myeongjo-r']]
  const FR = FONTS[0][0], OLD = { '느좋체 R': FONTS[0][0], '느좋체 B': FONTS[1][0], '신야르체 B': FONTS[2][0], '신야르체 R': FONTS[3][0] } // 12/17 전 연습용 작업에 쓰던 글씨체
  const fontURL = n => new URL(`fonts/${n}.woff2`, document.baseURI).href
  const fail = m => { throw new Error(m) }

  /* 자물쇠: ① jialash.com의 구독자 전용 페이지 안 ② 실습반 링크(?c=열쇠) 로만 열린다. 열쇠는 여기 없고 지문(SHA-256)만 있다 */
  const HOME = ['https://jialash.com', 'https://www.jialash.com'], CLASS = '90fb2970b448b9f9424a144869624a88e3136d7a2686f76102d2b3b421ff208a'
  const sha = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('')
  async function mayOpen() {
    if (window.top !== window) { const a = location.ancestorOrigins, from = a ? a[a.length - 1] : document.referrer && new URL(document.referrer).origin; return HOME.includes(from) }
    if (location.hostname === '127.0.0.1') return true // 만드는 사람이 시험할 때
    const q = new URLSearchParams(location.search).get('c'), k = q || localStorage.jiaKey; if (!k || await sha(k) !== CLASS) return false
    localStorage.jiaKey = k; if (q) history.replaceState(null, '', location.pathname); return true // 한 번 열면 다음부터는 열쇠 없이, 주소창 주소를 복사해 보내도 남은 못 연다
  }
  let opened = false
  const gate = mayOpen().then(ok => { if (ok) { opened = true; document.documentElement.classList.add('open'); return } const show = () => locked(); document.body ? show() : addEventListener('DOMContentLoaded', show); return new Promise(() => {}) })
  function locked() {
    const d = document.createElement('div'); d.className = 'cover lock'; d.innerHTML = '<p><b>지아레터 구독자만 쓸 수 있어요</b><br>구독 중이라면 홈페이지에 로그인하고 열어 주세요.<br>실습반 원장님은 받으신 링크로 다시 열어 주세요.</p><div><a href="https://jialash.com/cardnews" target="_top">구독자 페이지로 가기</a><a href="https://jialash.com/shop_view/?idx=9" target="_top">지아레터 알아보기</a></div>'
    document.body.append(d)
  }

  /* 보관함 */
  const db = new Promise((ok, no) => { const r = indexedDB.open('jia-cardnews', 2); r.onupgradeneeded = () => { for (const s of ['docs', 'images', 'videos', 'fonts']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s) }; r.onblocked = () => alert('다른 탭에 열어 둔 카드뉴스를 닫고 새로고침해 주세요'); r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result) }; r.onerror = () => no(new Error('이 브라우저에는 저장할 수 없어요. 시크릿 창이면 일반 창에서 열어 주세요')) })
  const tx = async (s, mode, f) => { const d = await db; return new Promise((ok, no) => { const t = d.transaction(s, mode), q = f(t.objectStore(s)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(new Error(t.error?.name === 'QuotaExceededError' ? '컴퓨터에 남은 자리가 모자라요' : '저장하지 못했어요')) }) }
  const put = (s, k, v) => tx(s, 'readwrite', o => o.put(v, k)), get = (s, k) => tx(s, 'readonly', o => o.get(k)), del = (s, k) => tx(s, 'readwrite', o => o.delete(k)), all = s => tx(s, 'readonly', o => o.getAll()), keys = s => tx(s, 'readonly', o => o.getAllKeys())
  const urls = new Map(), files = new Map(), uid = () => crypto.randomUUID()
  const keep = async (name, blob) => { await put('images', name, blob); urls.set(name, URL.createObjectURL(blob)) }
  const ready = (async () => {
    await gate
    const [ks, bs, docs, vs] = [await keys('images'), await all('images'), await all('docs'), await keys('videos')], txt = docs.join('')
    for (let i = 0; i < ks.length; i++) txt.includes(ks[i]) ? urls.set(ks[i], URL.createObjectURL(bs[i])) : await del('images', ks[i]) // 아무 작업에도 안 쓰는 사진은 비운다
    for (const v of vs) if (!txt.includes(v)) await del('videos', v)
    navigator.storage?.persist?.()
  })()

  /* 사진·영상 */
  const toBlob = (c, type, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('사진을 저장하지 못했어요')), type, q))
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
  function shrink(src, w, h, max) { const k = Math.min(1, max / Math.max(w, h)), c = canvas(Math.round(w * k), Math.round(h * k)), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); return c }
  function seeThrough(src, w, h) { const c = canvas(120, 120), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, w, h, 0, 0, 120, 120); const d = g.getImageData(0, 0, 120, 120).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true; return false }
  async function store(c, png) { const name = uid() + (png ? '.png' : '.jpg'); await keep(name, await toBlob(c, png ? 'image/png' : 'image/jpeg', .93)); return { src: name, w: c.width, h: c.height } }
  const lib = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('아이폰 사진을 바꾸는 도구를 불러오지 못했어요. 인터넷을 확인해 주세요')); document.head.append(s) })
  async function fromHeic(f) { if (!window.heic2any) await lib('lib/heic2any.min.js?' + V); try { const b = await heic2any({ blob: f, toType: 'image/jpeg', quality: .95 }); return Array.isArray(b) ? b[0] : b } catch { fail('이 아이폰 사진은 열지 못했어요. JPG로 바꿔서 넣어 주세요') } }
  async function openVideo(file) {
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = URL.createObjectURL(file)
    await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('이 영상은 브라우저가 열지 못해요. MP4(H.264)로 저장해서 다시 넣어 주세요')); setTimeout(() => no(new Error('영상을 여는 데 너무 오래 걸려요. 더 짧은 영상으로 해 보세요')), 30000) })
    if (!v.videoWidth) fail('이 영상은 화면을 읽지 못해요. MP4(H.264)로 저장해서 다시 넣어 주세요'); return v
  }
  let vid = null
  async function frame(id, t, max) {
    if (vid?.id !== id) { const f = files.get(id) || await get('videos', id); if (!f) fail('영상 파일이 없어요. 다시 넣어 주세요'); vid = { id, v: await openVideo(f) } }
    const v = vid.v; t = Math.min(t, Math.max(0, v.duration - .05))
    if (Math.abs(v.currentTime - t) > .001) await new Promise((ok, no) => { v.onseeked = ok; setTimeout(() => no(new Error('장면을 찾지 못했어요')), 15000); v.currentTime = t })
    return shrink(v, v.videoWidth, v.videoHeight, max)
  }
  async function bring(id) {
    const f = files.get(id) || fail('파일을 찾지 못했어요'), title = f.name.replace(/\.[^.]+$/, '')
    if (f.type.startsWith('video/') || /\.(mov|mp4|m4v|webm)$/i.test(f.name)) {
      const v = await openVideo(f); vid = { id, v }; const r = await store(await frame(id, v.duration / 2, 700), false)
      try { await put('videos', id, f) } catch {} // 너무 크면 이번에 열어 둔 동안만 쓴다
      return { ...r, video: id, dur: v.duration, name: title }
    }
    let b = f, im
    try { im = await createImageBitmap(b) } catch { if (!/hei[cf]/i.test(f.type + f.name)) fail('사진이나 영상 파일이 아니에요'); im = await createImageBitmap(await fromHeic(f)) }
    const png = !/jpe?g/i.test(b.type) && seeThrough(im, im.width, im.height)
    return { ...await store(shrink(im, im.width, im.height, MAXPX), png), name: title }
  }
  // 영상 배경: 원래 영상 파일 주소 (이 브라우저 안에서만)
  const vurls = new Map()
  async function vurl(id) { if (!vurls.has(id)) { const f = files.get(id) || await get('videos', id); if (!f) fail('영상 파일이 이 컴퓨터에 없어요. 영상을 다시 넣어 주세요'); vurls.set(id, URL.createObjectURL(f)) } return vurls.get(id) }
  const tokens = fs => [...fs].map(f => { const id = uid(); files.set(id, f); return id })
  const choose = (accept, multiple) => new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = multiple; i.onchange = () => ok([...i.files]); i.oncancel = () => ok([]); i.click() })

  /* 글씨체 추가: 각자 받은 글씨체 파일을 이 브라우저에만 보관한다 */
  const mine = new Map() // 이름 → { file, blob }
  const isFont = f => /\.(ttf|otf|woff2?|ttc|zip)$/i.test(f.name)
  function nameIn(buf) { // ttf·otf 안에 적힌 글씨체 이름 (한글 이름 먼저)
    try {
      const v = new DataView(buf); if (![0x00010000, 0x4F54544F, 0x74727565].includes(v.getUint32(0))) return ''
      for (let i = 0; i < v.getUint16(4); i++) {
        const e = 12 + i * 16; if (v.getUint32(e) !== 0x6E616D65) continue
        const o = v.getUint32(e + 8), base = o + v.getUint16(o + 4), got = {}
        for (let k = 0; k < v.getUint16(o + 2); k++) { const q = o + 6 + k * 12, lang = v.getUint16(q + 4); if (v.getUint16(q) === 3 && v.getUint16(q + 6) === 4) got[lang] = new TextDecoder('utf-16be').decode(new Uint8Array(buf, base + v.getUint16(q + 10), v.getUint16(q + 8))) }
        return got[0x412] || got[0x409] || Object.values(got)[0] || ''
      }
    } catch {} return ''
  }
  function mend(buf) { // 크롬이 거부하는 글씨체(예: 조선일보명조)에서 안 쓰는 세로쓰기 정보만 빼고 목차를 다시 쓴다
    const v = new DataView(buf), tb = []; if (![0x00010000, 0x4F54544F, 0x74727565].includes(v.getUint32(0))) return null
    for (let i = 0; i < v.getUint16(4); i++) { const e = 12 + i * 16, t = v.getUint32(e); if (![0x76686561, 0x766D7478, 0x564F5247].includes(t)) tb.push([t, v.getUint32(e + 4), v.getUint32(e + 8), v.getUint32(e + 12)]) }
    tb.sort((a, b) => a[0] - b[0]); const n = tb.length, lg = Math.floor(Math.log2(n)), sr = 16 << lg; let at = 12 + n * 16
    const out = new Uint8Array(tb.reduce((a, t) => a + (t[3] + 3 & ~3), at)), w = new DataView(out.buffer)
    w.setUint32(0, v.getUint32(0)); w.setUint16(4, n); w.setUint16(6, sr); w.setUint16(8, lg); w.setUint16(10, n * 16 - sr)
    tb.forEach(([t, c, o, l], i) => { const e = 12 + i * 16; w.setUint32(e, t); w.setUint32(e + 4, c); w.setUint32(e + 8, at); w.setUint32(e + 12, l); out.set(new Uint8Array(buf, o, l), at); at += l + 3 & ~3 })
    return out.buffer
  }
  const opens = b => new FontFace('jia-test', b.slice(0)).load().then(() => true, () => false)
  const tidy = t => t.replace(/["'`\\;,<>&{}\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)
  const asFont = (n, blob) => ({ f: n, n, ko: true, files: [{ i: URL.createObjectURL(blob), w: 400 }] })
  async function addFonts(list) {
    const done = [], bad = []
    for (const f of list) try {
      if (/\.zip$/i.test(f.name)) fail('압축 파일이에요. 압축을 풀고 안에 있는 ttf나 otf 파일을 골라 주세요')
      if (/\.ttc$/i.test(f.name)) fail('ttc는 여러 글씨체 묶음이라 못 넣어요. ttf나 otf 파일로 넣어 주세요')
      if (f.size > 40e6) fail('파일이 너무 커요(40MB까지)')
      let buf = await f.arrayBuffer(); const base = tidy(f.name.replace(/\.[^.]+$/, '')) || '내 글씨체'
      const named = nameIn(buf); if (!await opens(buf)) { let m = null; try { m = mend(buf) } catch {} if (!m || !await opens(m)) fail('이 글씨체는 브라우저가 열지 못해요. otf나 woff2 파일이 있으면 그걸로 넣어 보세요'); buf = m }
      let n = tidy(named) || base; if (mine.has(n) && mine.get(n).file !== f.name) n = base // 굵기가 달라도 이름이 같은 글씨체가 있다
      if (FONTS.some(([x]) => x === n)) fail('이미 들어 있는 글씨체예요')
      const blob = new Blob([buf]); await put('fonts', n, { file: f.name, blob }); dropFace(n); mine.set(n, { file: f.name, blob }); fonts.push(regFont(asFont(n, blob))); done.push(n)
    } catch (e) { bad.push(`${f.name}: ${e.message || e}`) }
    sortFonts(fonts); if (bad.length) toast(bad.join('\n'), 7000)
    return done
  }
  function dropFace(n) { const i = fonts.findIndex(f => f.f === n); if (i < 0) return; fonts[i].faces.forEach(x => document.fonts.delete(x)); fonts.splice(i, 1); memo.delete('f' + n) }
  const pickFonts = async () => addFonts(await choose('.ttf,.otf,.woff,.woff2,.ttc,.zip', true))
  // 글씨 칸에 붙는 버튼. 하나만 넣으면 고른 글에 바로 입힌다
  function fontTools(use) {
    const d = document.createElement('div'), g = document.createElement('div'), h = document.createElement('p'), b = (t, f) => { const e = document.createElement('button'); e.textContent = t; e.onmousedown = v => v.preventDefault(); e.onclick = f; g.append(e) }
    g.className = 'btns'; h.className = 'hint'; h.textContent = '눈누 같은 곳에서 받은 ttf·otf 파일을 넣어요. 이 컴퓨터에만 저장돼요.'
    b('글씨체 추가', async () => { const n = await pickFonts(); if (!n.length) return; if (n.length === 1) await use(n[0]); panel(); toast(n.length === 1 ? `‘${n[0]}’ 글씨체를 넣고 바로 입혔어요` : `글씨체 ${n.length}개를 넣었어요. ‘다른 글씨체’에서 골라 주세요`, 4000) })
    if (mine.size) b('넣은 글씨체 지우기', openFonts)
    d.className = 'fonttools'; d.append(g, h); return d
  }
  function openFonts() {
    const d = document.createElement('dialog'); d.id = 'dlgFonts'; d.innerHTML = '<div class="dhead"><h2>넣은 글씨체</h2><button>닫기</button></div><div class="flist"></div>'; d.querySelector('button').onclick = () => d.close(); d.onclose = () => { d.remove(); panel() }
    const draw = () => { const box = d.querySelector('.flist'); box.replaceChildren(); for (const n of mine.keys()) { const r = document.createElement('div'), t = document.createElement('span'), x = document.createElement('button'); t.textContent = n; t.style.fontFamily = `"${n}"`; x.textContent = '지우기'; x.className = 'warn'
      x.onclick = async () => { if (!await ask(`'${n}' 글씨체를 지울까요? 이 글씨체로 쓴 글은 기본 고딕으로 보여요.`)) return; await del('fonts', n); dropFace(n); mine.delete(n); all_(); mine.size ? draw() : d.close() }
      r.append(t, x); box.append(r) } }
    draw(); document.body.append(d); d.showModal()
  }
  const all_ = () => window.dispatchEvent(new Event('jia-redraw'))
  function missing(dc) { const used = new Set(); for (const s of dc.slides) for (const l of s.layers || []) if (l.t === 'text' && l.font) used.add(l.font); return [...used].filter(n => !fonts.some(f => f.f === n)) }

  /* 그림으로 저장: 화면과 같은 카드를 SVG에 담아 캔버스에 옮긴다 */
  const dataURL = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b) })
  const memo = new Map(), once = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k) }
  const cssText = () => once('css', async () => (await fetch('card.css?' + V)).text())
  const fontData = n => once('f' + n, async () => dataURL(await (await fetch(fontURL(n))).blob()))
  async function render(json) {
    const c = drawCard(JSON.parse(json)), pics = new Map()
    for (const im of c.querySelectorAll('img')) { const name = [...urls].find(([, u]) => u === im.src)?.[0] || fail('사진을 찾지 못했어요'); if (!pics.has(name)) pics.set(name, await dataURL(await get('images', name))); im.src = pics.get(name) }
    let css = await cssText(); for (const [f, n] of FONTS) if (json.includes(f) || f === FR) css += `@font-face{font-family:"${f}";src:url(${await fontData(n)}) format("woff2");font-weight:400}`
    for (const [f, { blob }] of mine) if (json.includes(f)) css += `@font-face{font-family:"${f}";src:url(${await once('f' + f, () => dataURL(blob))});font-weight:400}`
    const box = document.createElement('div'); box.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml'); const st = document.createElement('style'); st.textContent = css; box.append(st, c)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${PW}" height="${PH}"><foreignObject width="100%" height="100%">${new XMLSerializer().serializeToString(box)}</foreignObject></svg>`
    const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
    await im.decode().catch(() => fail('그림을 만들지 못했어요'))
    const cv = canvas(PW, PH), g = cv.getContext('2d', { willReadFrequently: true }); let last = ''
    for (let i = 0; i < 12; i++) { // 글씨체·사진이 다 들어와 그림이 더 안 바뀔 때까지
      g.clearRect(0, 0, PW, PH); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, PW, PH).data; let h = 0; for (let k = 0; k < d.length; k += 52) h = (h * 31 + d[k] + d[k + 1] * 7 + d[k + 2] * 13) | 0
      if (i > 1 && String(h) === last) break; last = String(h); await new Promise(r => setTimeout(r, 90))
    }
    return toBlob(cv, 'image/png')
  }
  /* 영상 배경인 장: 영상 위에 글·어둡게를 얹어 MP4로 녹화한다 (길이만큼 시간이 걸린다) */
  const MIMES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm']
  async function renderVideo(json, label) {
    if (!window.MediaRecorder) fail('이 브라우저는 영상 저장이 안 돼요. 크롬에서 열어 주세요')
    const sl = JSON.parse(json), b = sl.bg, top = { ...sl, bg: { color: 'transparent', dim: b.dim, gb: b.gb, gt: b.gt } }
    const over = await createImageBitmap(await render(JSON.stringify(top)))
    const v = document.createElement('video'); v.playsInline = true; v.preload = 'auto'; v.src = await vurl(b.video)
    await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('영상을 열지 못했어요. MP4(H.264)로 저장해서 다시 넣어 주세요')); setTimeout(() => no(new Error('영상을 여는 데 너무 오래 걸려요')), 30000) })
    const vs = Math.min(b.vs || 0, Math.max(0, v.duration - .5)), end = Math.min(v.duration, vs + Math.min(60, b.vd || 15))
    await new Promise(ok => { v.onseeked = ok; v.currentTime = vs })
    const cv = canvas(PW, PH), g = cv.getContext('2d'), bar = b.bar || 0, hh = PH - bar * 2
    const draw = () => {
      g.filter = 'none'; g.globalAlpha = 1; g.fillStyle = b.color || '#111'; g.fillRect(0, 0, PW, PH)
      const k = Math.max(PW / v.videoWidth, hh / v.videoHeight) * (b.z || 1), iw = v.videoWidth * k, ih = v.videoHeight * k, x = (PW - iw) * (b.x ?? .5), y = bar + (hh - ih) * (b.y ?? .5)
      g.save(); g.beginPath(); g.rect(0, bar, PW, hh); g.clip(); g.filter = `${b.blur ? `blur(${b.blur}px) ` : ''}saturate(${b.sat ?? 1}) brightness(${b.br ?? 1})`
      if (b.blur) { g.translate(x + iw / 2, y + ih / 2); g.scale(1.12, 1.12); g.translate(-(x + iw / 2), -(y + ih / 2)) }
      g.drawImage(v, x, y, iw, ih); g.restore(); g.filter = 'none'; g.drawImage(over, 0, 0)
    }
    draw()
    const st = cv.captureStream(30); let ac = null
    if (!b.mute) try { ac = new AudioContext(); const d = ac.createMediaStreamDestination(); ac.createMediaElementSource(v).connect(d); d.stream.getAudioTracks().forEach(t => st.addTrack(t)) } catch { ac = null }
    if (!ac) v.muted = true
    const mime = MIMES.find(m => MediaRecorder.isTypeSupported(m)) || '', rec = new MediaRecorder(st, { mimeType: mime, videoBitsPerSecond: 10e6, audioBitsPerSecond: 160e3 }), parts = []
    rec.ondataavailable = e => e.data.size && parts.push(e.data)
    const done = new Promise(ok => { rec.onstop = ok })
    rec.start(1000)
    try { await v.play() } catch { v.muted = true; await v.play().catch(() => fail('영상을 재생하지 못했어요')) }
    await new Promise(ok => {
      const left = () => toast(`${label} 영상 만드는 중… ${Math.max(0, Math.ceil(end - v.currentTime))}초 남았어요 (이 창을 띄워 두세요)`, 3000)
      let t0 = 0; const tick = () => { draw(); if (performance.now() - t0 > 900) { t0 = performance.now(); left() } if (v.currentTime >= end || v.ended) return ok(); v.requestVideoFrameCallback ? v.requestVideoFrameCallback(tick) : requestAnimationFrame(tick) }
      tick(); v.onended = ok
    })
    v.pause(); draw(); rec.stop(); await done; st.getTracks().forEach(t => t.stop()); ac?.close(); over.close(); v.removeAttribute('src'); v.load()
    return { blob: new Blob(parts, { type: mime.split(';')[0] || 'video/webm' }), ext: mime.startsWith('video/mp4') ? '.mp4' : '.webm' }
  }
  const CRC = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n })
  async function zip(list) {
    const out = [], dir = []; let at = 0; const enc = new TextEncoder(), now = new Date(), tm = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, dt = now.getFullYear() - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate()
    for (const [name, blob] of list) {
      const b = new Uint8Array(await blob.arrayBuffer()), n = enc.encode(name); let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); c = ~c >>> 0
      const core = v => { v.setUint16(0, 20, true); v.setUint16(2, 0x800, true); v.setUint16(6, tm, true); v.setUint16(8, dt, true); v.setUint32(10, c, true); v.setUint32(14, b.length, true); v.setUint32(18, b.length, true); v.setUint16(22, n.length, true) }
      const h = new Uint8Array(30), d = new Uint8Array(46); new DataView(h.buffer).setUint32(0, 0x04034b50, true); core(new DataView(h.buffer, 4))
      const dv = new DataView(d.buffer); dv.setUint32(0, 0x02014b50, true); dv.setUint16(4, 20, true); core(new DataView(d.buffer, 6)); dv.setUint32(42, at, true)
      out.push(h, n, b); dir.push(d, n); at += 30 + n.length + b.length
    }
    const e = new Uint8Array(22), v = new DataView(e.buffer), size = dir.reduce((a, b) => a + b.length, 0); v.setUint32(0, 0x06054b50, true); v.setUint16(8, list.length, true); v.setUint16(10, list.length, true); v.setUint32(12, size, true); v.setUint32(16, at, true)
    return new Blob([...out, ...dir, e], { type: 'application/zip' })
  }
  const safe = s => s.replace(/[\\/:*?"<>|]/g, '-').replace(/[. ]+$/, '') || '카드뉴스'
  function down(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000) }

  const CMD = {
    import: o => bring(o.path),
    frame: async o => { const c = await frame(o.path, o.t, o.keep ? MAXPX : 640); return o.keep ? store(c, false) : c.toDataURL('image/jpeg', .75) },
    save: o => put('docs', o.id, o.json),
    list: async () => { if (!localStorage.jiaSeeded) { if (!(await keys('docs')).length) for (const d of samples()) await put('docs', d.id, JSON.stringify(d)); localStorage.jiaSeeded = 1 }
      return (await all('docs')).map(j => /"id":"c-(guide|frame)"/.test(j) ? j.replace(/느좋체 [RB]|신야르체 [RB]/g, f => mine.has(f) ? f : OLD[f]) : j) },
    trash: o => del('docs', o.id),
    pref: () => localStorage.jiaPref || '{}', setPref: o => { localStorage.jiaPref = o.json },
    layerCopied: o => { lastCopy = o.text }, copyText: o => navigator.clipboard.writeText(o.text),
    fonts: async () => { const ks = await keys('fonts'), vs = await all('fonts'); ks.forEach((k, i) => mine.set(k, vs[i])); return [...FONTS.map(([f, n]) => ({ f, n: f, ko: true, files: [{ i: fontURL(n), w: 400 }] })), ...[...mine].map(([n, v]) => asFont(n, v.blob))] },
    pick: async () => tokens(await choose('image/*,video/*,.heic,.heif,.mov', true)),
    export: async o => {
      const out = []; for (let i = 0; i < o.slides.length; i++) {
        if (JSON.parse(o.slides[i]).bg?.video) { const r = await renderVideo(o.slides[i], `${i + 1}장`); out.push([safe(o.names[i]) + r.ext, r.blob]) } else out.push([safe(o.names[i]) + '.png', await render(o.slides[i])])
        exported(i + 1, o.slides.length) }
      if (out.length === 1) down(out[0][1], out[0][0]); else down(await zip(out), safe(o.name) + '.zip')
      return true
    }
  }
  // 홈페이지 안에 끼워 넣으면 브라우저 기본 확인창이 막힐 수 있어 직접 만든다
  const ask = m => new Promise(ok => { const d = document.createElement('dialog'); d.className = 'ask'; const p = document.createElement('p'), y = document.createElement('button'), n = document.createElement('button'); p.textContent = m; y.textContent = '지우기'; y.className = 'warn'; n.textContent = '그대로 두기'; y.onclick = () => d.close('y'); n.onclick = () => d.close(''); d.onclose = () => { ok(d.returnValue === 'y'); d.remove() }; d.append(p, n, y); document.body.append(d); d.showModal() })
  window.JIA_WEB = { base: FONTS.map(f => f[0]), ask, fontTools, addFonts, img: s => urls.get(s) || '', render, renderVideo, vurl, zip, tokens, get }
  const post = async m => { await ready; return (CMD[m.cmd] || (() => fail('모르는 명령: ' + m.cmd)))(m) }
  Object.defineProperty(window, 'webkit', { value: { messageHandlers: { app: { postMessage: post } } }, configurable: true })

  /* 단축키·복사·끌어다 놓기 (맥 앱에서는 메뉴가 하던 일) */
  let lastCopy = null
  const modal = () => document.querySelector('dialog[open]')
  addEventListener('keydown', e => {
    if (!opened || !(e.ctrlKey || e.metaKey) || e.altKey || modal()) return
    const f = { KeyZ: () => e.shiftKey ? redo() : undo(), KeyY: redo, KeyD: dupLayers, KeyS: () => e.shiftKey ? exportOne() : exportAll(), KeyO: openList }[e.code]
    if (f && !(/^(KeyZ|KeyY)$/.test(e.code) && !editing && /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName) && document.activeElement.type !== 'range')) { e.preventDefault(); f() }
  })
  addEventListener('copy', e => { if (!opened || modal() || !copyLayers()) return; e.preventDefault(); e.clipboardData.setData('text/plain', lastCopy = clip.filter(l => l.t === 'text').map(plain).join('\n') || ' ') })
  addEventListener('paste', e => { if (!opened || modal() || typing()) return; const fs = [...e.clipboardData.files].filter(f => /^(image|video)\//.test(f.type)); if (fs.length && e.clipboardData.getData('text/plain') === '') { e.preventDefault(); importPaths(tokens(fs), true) } else if (clip && e.clipboardData.getData('text/plain').replace(/\r\n/g, '\n') === lastCopy) { e.preventDefault(); pasteLayers() } })
  addEventListener('drop', e => { e.preventDefault(); if (!opened) return; const fs = [...e.dataTransfer.files], ft = fs.filter(isFont), rest = fs.filter(f => !isFont(f)); if (rest.length) importPaths(tokens(rest), true); if (ft.length) { document.querySelector('#drop').classList.remove('on'); addFonts(ft).then(n => { if (n.length) { panel(); toast(`글씨체 ${n.length}개를 넣었어요. ‘다른 글씨체’에서 골라 주세요`, 4000) } }) } })
  addEventListener('visibilitychange', () => { if (document.hidden && doc) flush() })

  /* 작업을 파일로 보관·불러오기 */
  async function saveFile() {
    endEdit(); await flush(); const txt = JSON.stringify(doc), images = {}; for (const k of urls.keys()) if (txt.includes(k)) images[k] = await dataURL(await get('images', k))
    down(new Blob([JSON.stringify({ jiaCardnews: 1, doc, images })], { type: 'application/json' }), safe(doc.name) + '.jiacard'); toast('내려받기 폴더에 작업 파일을 넣었어요')
  }
  async function loadFile() {
    const [f] = await choose('.jiacard,application/json', false); if (!f) return
    try { const o = JSON.parse(await f.text()); if (!o.jiaCardnews || !Array.isArray(o.doc?.slides)) throw 0
      let t = JSON.stringify(o.doc); for (const [k, u] of Object.entries(o.images || {})) { if (!/^[\w-]+\.(jpg|png)$/.test(k) || !/^data:image\/(jpeg|png);/.test(u)) continue; const n = uid() + k.slice(k.lastIndexOf('.')); await keep(n, await (await fetch(u)).blob()); t = t.split(k).join(n) }
      const d = JSON.parse(t); d.id = 'c' + Date.now(); document.querySelector('#dlgList').close(); await openDoc(d); await flush(); const no = missing(d); no.length ? toast(`불러왔어요. 이 컴퓨터에 없는 글씨체: ${no.join(', ')} — ‘글씨체 추가’로 넣어 주세요`, 8000) : toast('불러왔어요')
    } catch { toast('지아카드뉴스 작업 파일이 아니에요', 5000) }
  }

  /* 처음 온 사람에게 보이는 연습용 작업과 빈 틀 */
  function samples() {
    let n = 0; const [R, B, M] = FONTS.map(f => f[0]), id = () => 's' + (n++)
    const t = (y, html, o = {}) => ({ id: id(), t: 'text', st: 'text', html: html.replace(/\n/g, '<br>'), x: 80, y, font: R, size: 54, color: '#ffffff', lh: 1.34, ls: -.01, al: 'left', bg: '#ffffff', ba: 1, pv: .28, ph: .5, rad: 0, rot: 0, ...o })
    const box = (y, h, o) => t(y, h, { st: 'box', color: '#151515', ...o }), pop = (y, h, o) => box(y, h, { font: B, size: 60, bg: '#ffa01c', ...o }), big = (y, h, o) => t(y, h, { font: B, size: 140, lh: 1.14, ...o }), say = (y, h, o) => t(y, h, { font: M, size: 62, lh: 1.44, ...o })
    const s = (color, ...layers) => ({ id: id(), bg: { color }, layers }), or = x => `<span style="color:#ffa01c">${x}</span>`, now = Date.now()
    return [
      { id: 'c-guide', name: '사용법 (연습용)', updated: now, media: [], slides: [
        s('#1d2127', say(420, '처음이라면 여기부터'), big(530, `카드뉴스\n${or('직접')} 만들어 봐요`), t(900, '왼쪽에서 다음 장을 눌러 보세요', { size: 46, color: '#b9bec6' })),
        s('#1d2127', big(170, `글은\n${or('두 번')} 눌러요`), box(620, '지금 이 글을 두 번 눌러서\n내 말로 바꿔 보세요'), box(830, '글자 일부만 드래그하면\n그 부분만 색을 바꿀 수 있어요'), pop(1050, '다 쓰면 Esc를 눌러요')),
        s('#1d2127', big(170, `사진은\n${or('왼쪽')}에서`), box(620, '1. 왼쪽 위 ‘사진·영상’을 눌러요'), box(760, '2. ‘사진·영상 넣기’로 사진을 골라요'), box(900, '3. 사진에 마우스를 올리고 ‘배경으로’'), pop(1060, '글이 안 보이면 ‘어둡게’를 올려요')),
        s('#1d2127', big(170, `간격은\n${or('숫자')}로 맞춰요`), box(590, '저를 천천히 끌어 보세요'), box(735, '위아래 거리가 숫자로 떠요'), box(950, '똑같아지면 보라색이 되면서 착 붙어요'), t(1120, '여러 개는 Shift를 누른 채 골라서\n‘위아래 똑같이’를 눌러요', { size: 46, color: '#b9bec6' })),
        s('#1d2127', big(170, `다 만들면\n${or('저장')}해요`), box(590, '전체 저장: 모든 장을 압축 파일 하나로'), box(730, '이 장만 저장: 보고 있는 장만 사진으로'), pop(900, '작업은 이 컴퓨터에만 남아요'), t(1050, '중요한 작업은 ‘내 작업’을 열고\n‘파일로 보관’을 눌러 두세요', { size: 46, color: '#b9bec6' }))] },
      { id: 'c-frame', name: '빈 틀 — 내 이야기 6장', updated: now - 1000, media: [], slides: [
        s('#23262b', say(640, '누구에게 하는 말인지 한 줄'), big(757, `${or('제목')}을\n써 주세요`, { size: 168 })),
        s('#2b2622', box(300, '손님이나 내가\n요즘 자주 하는 고민'), box(560, '그때 드는 마음', { x: 340 }), pop(720, '한마디로 하면', { x: 220 })),
        s('#23262b', t(240, '나도 그랬던 때가 있었다면\n그날 있었던 일을 써 주세요'), big(560, `가장 힘들었던\n${or('한 장면')}`)),
        s('#2b2622', say(260, '그러다 알게 된 것'), big(400, `내가 찾은\n${or('답')} 한 줄`), box(820, '왜 그렇게 생각하게 됐는지\n두 줄로 써 주세요')),
        s('#23262b', big(200, `오늘\n해 볼 일 ${or('하나')}`), box(620, '바로 할 수 있는 것 하나만'), box(790, '어떻게 하는지 짧게')),
        s('#2b2622', say(330, '읽어 준 분에게 하는 말'), big(470, '마지막\n한 줄'), pop(900, '어디로 오면 되는지'))] }
    ]
  }

  /* 화면에 더하는 것: 사용법·파일 보관, 휴대폰·다른 브라우저 안내 */
  addEventListener('DOMContentLoaded', () => {
    const $$ = s => document.querySelector(s), b = (t, f) => { const e = document.createElement('button'); e.textContent = t; e.onclick = f; return e }, mac = /Mac/.test(navigator.platform), k = mac ? '⌘' : 'Ctrl+'
    $$('#bUndo').title = k + 'Z'; $$('#bRedo').title = mac ? '⇧⌘Z' : 'Ctrl+Y'
    const help = document.createElement('dialog'); help.id = 'dlgHelp'
    const keysL = [['글 고치기', '두 번 누르기'], ['되돌리기', k + 'Z'], ['복사·붙여넣기', `${k}C · ${k}V`], ['하나 더', k + 'D'], ['조금씩 옮기기', '화살표 (Shift와 같이 누르면 크게)'], ['여러 개 고르기', 'Shift 누른 채 누르기'], ['안 붙고 자유롭게 끌기', (mac ? '⌘' : 'Ctrl') + ' 누른 채 끌기']]
    help.innerHTML = `<div class="dhead"><h2>사용법</h2><button data-x>닫기</button></div><div class="help"><p>사진 위에 글만 얹으면 인스타에 올릴 크기(1080×1350)로 저장돼요.</p><ol><li><b>사진 넣기</b> 왼쪽 ‘사진·영상’에서 넣고 ‘배경으로’를 눌러요. 카드에 끌어다 놓아도 돼요.</li><li><b>영상 넣기</b> 영상을 ‘배경으로’ 넣으면 장면 고르는 창이 떠요. ‘영상 그대로 쓰기’를 누르면 카드 안에서 영상이 움직이고, 저장하면 그 장만 MP4 영상으로 나와요. 시작·길이·소리는 오른쪽 ‘배경’에서 정해요(60초까지).</li><li><b>글 넣기</b> 오른쪽에서 글상자 모양을 고르고 써요.</li><li><b>글씨체</b> 글을 고르고 ‘글씨체 추가’를 눌러 받은 ttf·otf 파일을 넣으면 내 글씨체를 쓸 수 있어요. 상업적으로 써도 되는 글씨체인지는 받은 곳에서 확인해 주세요.</li><li><b>맞추기</b> 끌면 간격이 숫자로 떠요. 오른쪽 ‘간격’ 칸에 숫자를 넣어도 돼요.</li><li><b>저장</b> 오른쪽 위 ‘전체 저장’. 압축 파일로 내려받아져요.</li></ol><table>${keysL.map(([a, c]) => `<tr><td>${a}</td><td>${c}</td></tr>`).join('')}</table><p class="warnbox"><b>작업과 사진, 넣은 글씨체는 이 컴퓨터의 이 브라우저에만 있어요.</b> 인터넷으로 보내지 않아요. 대신 방문 기록(쿠키·사이트 데이터)을 지우면 같이 사라지니, 중요한 작업은 ‘내 작업 → 파일로 보관’을 해 두세요. 넣은 글씨체는 그 파일에 안 들어가니 다른 컴퓨터에서는 한 번 더 넣어 주세요.</p><p class="hint">기본 글씨체: 프리텐다드 · 나눔명조 (<a href="fonts/OFL.txt" target="_blank">SIL Open Font License</a>)</p></div>`
    document.body.append(help); help.querySelector('[data-x]').onclick = () => help.close()
    $$('#bNew').after(b('사용법', () => help.showModal()))
    $$('#dlgList .dhead h2').after(b('파일 불러오기', loadFile), b('지금 작업 파일로 보관', saveFile))
    const note = t => { const d = document.createElement('div'); d.className = 'cover'; const p = document.createElement('p'); p.textContent = t; d.append(p, b('그래도 볼게요', () => d.remove())); document.body.append(d) }
    if (Math.min(screen.width, innerWidth) < 820) note('컴퓨터에서 열어 주세요. 화면이 작아서 휴대폰에서는 만들기 어려워요.')
    else if (!/Chrome\/|Edg\//.test(navigator.userAgent)) note('크롬이나 엣지에서 열어 주세요. 이 브라우저에서는 저장한 그림이 화면과 다를 수 있어요.')
  })
})()
