// LOT DL-THEME-03 — text contrast measure, shared by the Light checks (cahier § 6, M1 to M4).
// The LOT 2 check (scripts/check-theme-light-base.mjs, L2 / L3) is NOT changed: it keeps its own historical measure.
//
// M0 (historical, kept for comparison): ancestors climbed up to the first opaque colour or all-opaque gradient;
//     translucent gradients and pseudo-elements are ignored.
// M1: every background layer is composited, gradient stop by gradient stop (worst stop kept), translucent ones too.
// M2: ::before / ::after of every ancestor (content set, displayed, visible, opacity > 0, box covering the text) are
//     inserted as background layers, above their element's own background.
// M3: pixel arbitration (Node side, pixelArbitrate), only for cases M1 + M2 cannot settle: still under the threshold
//     with an uncertain background (gradient, pseudo-element, image, or no opaque layer reached). The element's text is
//     made transparent, its box captured, and the text colour compared with the 5th and 95th luminance percentiles.
//     A failure on a background made only of solid colours is never overturned.
// M4: attribution to LOTs 3 to 6 (global chrome only for LOT 3; a header or nav inside main belongs to the page).

export const LOT3_CHROME = ".navbar-frame, .navbar, #site-navigation, .footer, [class*='consent-'], .mobile-sticky-cta, .scroll-progress, .project-modal-overlay, .project-modal";

// In-page analysis. opts: { route, roots, exclude }. Returns one item per visible element that has its own text.
export function measureInPage({ route, roots = "body", exclude = ".hero--glass", chrome }) {
  const parse = (s) => { const m = s && s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return { r: v[0], g: v[1], b: v[2], a: v.length > 3 ? v[3] : 1 }; };
  const over = (t, b) => ({ r: t.r * t.a + b.r * (1 - t.a), g: t.g * t.a + b.g * (1 - t.a), b: t.b * t.a + b.b * (1 - t.a), a: 1 });
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  const cr = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const WHITE = { r: 255, g: 255, b: 255, a: 1 };
  const stopsOf = (img) => [...img.matchAll(/rgba?\([^)]+\)/g)].map((m) => parse(m[0]));

  // M0: the LOT 2 historical climb (copied from check-theme-light-base.mjs, unchanged).
  const m0 = (e) => {
    const layers = [];
    for (let x = e; x; x = x.parentElement) {
      const cs = getComputedStyle(x);
      if (/url\(/.test(cs.backgroundImage)) return { image: true };
      const stops = stopsOf(cs.backgroundImage);
      if (stops.length && stops.every((c) => c.a === 1)) return { bases: stops, layers };
      const c = parse(cs.backgroundColor);
      if (c && c.a === 1) return { bases: [c], layers };
      if (c && c.a > 0) layers.push(c);
    }
    return { bases: [WHITE], layers };
  };

  // M2: does a positioned pseudo-element of x cover the centre of the text box r?
  const pseudoCovers = (x, cs, r) => {
    if (!["absolute", "fixed"].includes(cs.position)) return true; // in-flow pseudo: treated as covering its element
    const xr = x.getBoundingClientRect();
    const px = (v) => (v === "auto" ? NaN : parseFloat(v));
    let left = px(cs.left), top = px(cs.top), w = px(cs.width), h = px(cs.height);
    const right = px(cs.right), bottom = px(cs.bottom);
    if (Number.isNaN(w) && !Number.isNaN(left) && !Number.isNaN(right)) w = xr.width - left - right;
    if (Number.isNaN(h) && !Number.isNaN(top) && !Number.isNaN(bottom)) h = xr.height - top - bottom;
    if (Number.isNaN(left) && !Number.isNaN(right) && !Number.isNaN(w)) left = xr.width - right - w;
    if (Number.isNaN(top) && !Number.isNaN(bottom) && !Number.isNaN(h)) top = xr.height - bottom - h;
    if ([left, top, w, h].some(Number.isNaN)) return false;
    const cx = r.left + r.width / 2 - xr.left, cy = r.top + r.height / 2 - xr.top;
    return cx >= left && cx <= left + w && cy >= top && cy <= top + h;
  };

  // M1 + M2: layers from the top down; each layer is a list of candidate colours (gradient stops) with its alpha.
  const m12 = (e, r) => {
    const layers = []; let uncertain = false; let image = false; let opaque = null;
    const push = (cands, opacity, kind) => {
      const list = cands.map((c) => ({ ...c, a: c.a * opacity })).filter((c) => c.a > 0.004);
      if (!list.length) return false;
      if (kind !== "color") uncertain = true;
      layers.push(list);
      return list.every((c) => c.a >= 0.999);
    };
    outer: for (let x = e; x; x = x.parentElement) {
      const cs = getComputedStyle(x);
      if (x !== e) {
        for (const p of ["::after", "::before"]) {
          const ps = getComputedStyle(x, p);
          if (ps.content === "none" || ps.content === "normal" || ps.display === "none" || ps.visibility !== "visible") continue;
          const po = parseFloat(ps.opacity); if (!(po > 0)) continue;
          if (!pseudoCovers(x, ps, r)) continue;
          if (/url\(/.test(ps.backgroundImage)) { image = true; uncertain = true; }
          const pstops = stopsOf(ps.backgroundImage);
          if (pstops.length && push(pstops, po, "pseudo")) { opaque = true; break outer; }
          const pc = parse(ps.backgroundColor);
          if (pc && pc.a > 0 && push([pc], po, "pseudo")) { opaque = true; break outer; }
        }
      }
      if (/url\(/.test(cs.backgroundImage)) { image = true; uncertain = true; }
      const stops = stopsOf(cs.backgroundImage);
      if (stops.length && push(stops, 1, "gradient")) { opaque = true; break; }
      const c = parse(cs.backgroundColor);
      if (c && c.a > 0 && push([c], 1, "color")) { opaque = true; break; }
    }
    if (!opaque) uncertain = true;
    // Compose bottom-up, keeping every candidate (capped).
    let bases = [WHITE];
    for (let i = layers.length - 1; i >= 0; i -= 1) {
      const next = [];
      for (const b of bases) for (const c of layers[i]) next.push(over(c, b));
      bases = next.length > 48 ? next.sort((p, q) => L(p) - L(q)).filter((_, k, arr) => k === 0 || k === arr.length - 1 || k % Math.ceil(arr.length / 46) === 0) : next;
    }
    return { bases, uncertain, image };
  };

  const owner = (e) => {
    if (e.closest(chrome)) return "LOT 3";
    if (e.closest("[class*='estimator'], [class*='unified-'], [class*='contact'], [class*='quote'], [class*='repair'], [class*='diagnostic'], form")) return "LOT 5";
    return route === "/" || route === "/en/" ? "LOT 4" : "LOT 6";
  };
  const ctx = (e) => { const s = e.closest("section"); const cls = (x) => [...(x?.classList ?? [])].filter((c) => !c.startsWith("reveal") && c !== "is-visible").slice(0, 3).join("."); const g = e.closest(".navbar-frame, .footer, [class*='consent-'], .mobile-sticky-cta, .project-modal"); return `${s ? cls(s) : g ? cls(g) || g.tagName.toLowerCase() : e.closest("header,footer,nav")?.tagName.toLowerCase() ?? "-"} › ${e.tagName.toLowerCase()}.${cls(e)}`; };
  const opacityOf = (e) => { let o = 1; for (let x = e; x; x = x.parentElement) o *= parseFloat(getComputedStyle(x).opacity); return o; };

  const items = []; let n = 0;
  for (const rootEl of document.querySelectorAll(roots)) for (const e of [rootEl, ...rootEl.querySelectorAll("*")]) {
    if ((exclude && e.closest(exclude)) || e.closest("video, canvas, svg, script, style, noscript")) continue;
    if (![...e.childNodes].some((nd) => nd.nodeType === 3 && nd.textContent.trim())) continue;
    const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
    if (r.width < 2 || r.height < 2 || cs.visibility !== "visible" || cs.display === "none") continue;
    if (cs.position === "absolute" && cs.clip !== "auto") continue; // visually hidden text
    let hidden = false; for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (parseFloat(s.opacity) < 0.05 || s.display === "none") { hidden = true; break; } } if (hidden) continue;
    const fg0 = parse(cs.color); if (!fg0) continue;
    const size = parseFloat(cs.fontSize); const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
    const min = large ? 3 : 4.5;
    // M0 (historical): text alpha only, no ancestor opacity, as in LOT 2.
    const old = m0(e);
    const oldRatio = old.image ? null : Math.min(...old.bases.map((b) => old.layers.slice().reverse().reduce((acc, l) => over(l, acc), b)).map((b) => cr(fg0.a < 1 ? over(fg0, b) : fg0, b)));
    // M1 + M2: ancestor opacity applied to the text too.
    const fg = { ...fg0, a: fg0.a * opacityOf(e) };
    const nb = m12(e, r);
    const newRatio = Math.min(...nb.bases.map((b) => cr(over(fg, b), b)));
    const id = `tc${n += 1}`;
    if (newRatio + 1e-6 < min || (oldRatio !== null && oldRatio + 1e-6 < min) || nb.image) e.setAttribute("data-tc", id);
    else continue; // passes with both measures: not reported
    items.push({
      id, route, where: ctx(e), owner: owner(e), text: e.textContent.trim().replace(/\s+/g, " ").slice(0, 40), color: cs.color, min,
      old: oldRatio === null ? null : Math.round(oldRatio * 100) / 100, oldImage: !!old.image,
      ratio: Math.round(newRatio * 100) / 100, uncertain: nb.uncertain, image: nb.image,
      fg: { r: fg.r, g: fg.g, b: fg.b, a: fg.a }, box: { x: r.left, y: r.top, w: r.width, h: r.height },
    });
  }
  return items;
}

// M3: pixel arbitration of the items that M1 + M2 leave under the threshold with an uncertain background.
// helper: a blank page used to decode PNGs. Returns the items with px (ratio) and verdict.
export async function pixelArbitrate(tab, helper, items, { maxShots = 400, hideOverlays = true } = {}) {
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  const cr = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const over = (t, b) => ({ r: t.r * t.a + b.r * (1 - t.a), g: t.g * t.a + b.g * (1 - t.a), b: t.b * t.a + b.b * (1 - t.a) });
  const sig = (i) => `${i.where}|${i.color}|${i.min}`;
  const done = new Map(); let shots = 0;
  for (const i of items) {
    const failsNew = i.ratio + 1e-6 < i.min;
    const oldFails = i.old !== null && i.old + 1e-6 < i.min;
    // Settled by M1 + M2: solid backgrounds only, or nothing to arbitrate.
    if (!failsNew && !i.image && (!oldFails || !i.uncertain)) { i.verdict = "pass"; i.method = "M1"; continue; }
    if (failsNew && !i.uncertain) { i.verdict = "confirmed"; i.method = "M1"; continue; }
    const key = sig(i);
    if (done.has(key)) { Object.assign(i, done.get(key)); continue; }
    if (shots >= maxShots) { i.verdict = "undetermined"; i.method = "M3 budget"; continue; }
    shots += 1;
    const res = { method: "M3" };
    try {
      const inChrome = await tab.evaluate((id) => !!document.querySelector(`[data-tc="${id}"]`)?.closest(".navbar-frame, .scroll-progress"), i.id);
      const box = await tab.evaluate(([id, hide, inChrome]) => {
        const e = document.querySelector(`[data-tc="${id}"]`); if (!e) return null;
        e.scrollIntoView({ block: "center" });
        const s = document.createElement("style"); s.id = "tc-style";
        s.textContent = `[data-tc="${id}"], [data-tc="${id}"] * { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; caret-color: transparent !important; }${hide && !inChrome ? " .navbar-frame, .navbar, .scroll-progress, .mobile-sticky-cta, .consent-banner { visibility: hidden !important; }" : ""}`;
        document.head.append(s);
        const r = e.getBoundingClientRect();
        return { x: Math.max(0, r.left), y: Math.max(0, r.top), width: Math.min(r.width, innerWidth - Math.max(0, r.left)), height: Math.min(r.height, innerHeight - Math.max(0, r.top)) };
      }, [i.id, hideOverlays, inChrome]);
      if (!box || box.width < 2 || box.height < 2) throw new Error("no box");
      const png = await tab.screenshot({ clip: box, animations: "disabled" });
      await tab.evaluate(() => document.getElementById("tc-style")?.remove());
      const pct = await helper.evaluate(async (b64) => {
        const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
        const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, img.width, img.height).data; const px = [];
        for (let k = 0; k < d.length; k += 4) px.push([d[k], d[k + 1], d[k + 2]]);
        const lum = (p) => 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];
        px.sort((a, b) => lum(a) - lum(b));
        const at = (q) => px[Math.min(px.length - 1, Math.floor(q * px.length))];
        return { lo: at(0.05), hi: at(0.95), n: px.length };
      }, png.toString("base64"));
      const toC = (p) => ({ r: p[0], g: p[1], b: p[2] });
      const ratio = Math.min(...[pct.lo, pct.hi].map(toC).map((bg) => cr(over(i.fg, bg), bg)));
      res.px = Math.round(ratio * 100) / 100;
      res.verdict = ratio + 1e-6 >= i.min ? "pass" : "confirmed";
    } catch (e) {
      await tab.evaluate(() => document.getElementById("tc-style")?.remove()).catch(() => {});
      res.verdict = "undetermined"; res.error = e.message;
    }
    done.set(key, res); Object.assign(i, res);
  }
  return { items, shots };
}
