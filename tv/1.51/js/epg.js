const Epg = (() => {
  const maps = /* @__PURE__ */ new Map();
  let current = null;
  const EMPTY = /* @__PURE__ */ new Map();
  const loading = /* @__PURE__ */ new Set();
  const listeners = [];
  function norm(s) {
    let r = norm.re;
    if (!r) {
      try {
        r = new RegExp("[^\\p{L}\\p{N}]+", "gu");
      } catch (e) {
        r = /[^0-9A-Za-z\u00AA\u00B5\u00BA\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02C1\u0370-\u03FF\u0400-\u052F\u0531-\u0587\u05D0-\u05EA\u0620-\u064A\u0660-\u0669\u066E-\u06D3\u06F0-\u06F9\u10A0-\u10FF\u0E01-\u0E30\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7A3]+/g;
      }
      norm.re = r;
    }
    return (s || "").toLowerCase().replace(/ё/g, "е").replace(/\b(hd|fhd|uhd|4k|sd|hevc|orig|\+\d+)\b/g, "").replace(r, "");
  }
  function time(v) {
    const m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?\s*([+-]\d{4})?/.exec(v || "");
    if (!m) return NaN;
    let ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
    if (m[7]) {
      const sign = m[7][0] === "-" ? -1 : 1;
      ms -= sign * (+m[7].slice(1, 3) * 60 + +m[7].slice(3, 5)) * 6e4;
    }
    return ms;
  }
  function unxml(s) {
    return (s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(x[0-9a-f]{1,6}|\d{1,7});/gi, (m, n) => {
      try {
        return String.fromCodePoint(/^x/i.test(n) ? parseInt(n.slice(1), 16) : +n);
      } catch (e) {
        return m;
      }
    }).replace(/&amp;/g, "&");
  }
  async function textChunks(url, onText) {
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    let gz = /\.gz(\?|$)/i.test(url) || /gzip/i.test(r.headers.get("content-type") || "");
    let src = r.body, whole = null;
    if (src && typeof ReadableStream !== "undefined") {
      const rd = src.getReader(), first = await rd.read();
      const b = first.value || new Uint8Array(0);
      if (b.length > 1) gz = b[0] === 31 && b[1] === 139;
      if (gz && typeof DecompressionStream === "undefined") {
        const parts = [b];
        let len = b.length;
        for (let x = first; !x.done; ) {
          x = await rd.read();
          if (x.value) {
            parts.push(x.value);
            len += x.value.length;
          }
        }
        whole = new Uint8Array(len);
        let at = 0;
        parts.forEach((q) => {
          whole.set(q, at);
          at += q.length;
        });
      } else src = new ReadableStream({
        start(c) {
          if (first.done) c.close();
          else c.enqueue(b);
        },
        async pull(c) {
          const x = await rd.read();
          if (x.done) c.close();
          else c.enqueue(x.value);
        },
        cancel(e) {
          return rd.cancel(e);
        }
      });
    }
    if (src && !whole && (!gz || typeof DecompressionStream !== "undefined")) {
      let stream = src;
      if (gz) stream = stream.pipeThrough(new DecompressionStream("gzip"));
      const reader = stream.getReader();
      const dec2 = new TextDecoder("utf-8");
      const main = typeof window !== "undefined";
      let since = Date.now();
      for (; ; ) {
        const { value, done: done2 } = await reader.read();
        if (done2) break;
        onText(dec2.decode(value, { stream: true }));
        if (main && Date.now() - since > 50) {
          await new Promise((r2) => setTimeout(r2, 0));
          since = Date.now();
        }
      }
      onText(dec2.decode());
      return;
    }
    const buf = whole || new Uint8Array(await r.arrayBuffer());
    const dec = new TextDecoder("utf-8");
    const pause = () => new Promise((r2) => setTimeout(r2, 0));
    const STEP = 32768;
    if (buf[0] === 31 && buf[1] === 139) {
      const inf = new pako.Inflate();
      inf.onData = (chunk) => onText(dec.decode(chunk, { stream: true }));
      for (let i = 0; i < buf.length; i += STEP) {
        inf.push(buf.subarray(i, i + STEP), i + STEP >= buf.length);
        if (inf.err) throw new Error("gzip: " + (inf.msg || inf.err));
        await pause();
      }
    } else {
      for (let i = 0; i < buf.length; i += STEP) {
        onText(dec.decode(buf.subarray(i, i + STEP), { stream: true }));
        await pause();
      }
    }
    onText(dec.decode());
  }
  function wanted(channels) {
    const ids = /* @__PURE__ */ new Map(), names = /* @__PURE__ */ new Map();
    channels.forEach((c) => {
      const k = keyOf(c), n = norm(c.name);
      if (c.epgId) ids.set(c.epgId, k), ids.set(c.epgId.toLowerCase(), k);
      if (!names.has(n)) names.set(n, [k]);
      else if (!names.get(n).includes(k)) names.get(n).push(k);
    });
    return { ids, names };
  }
  function keyOf(c) {
    return c.epgId ? "id:" + c.epgId : "n:" + norm(c.name);
  }
  const DESC = 300;
  function want(channels) {
    const { ids, names } = wanted(channels);
    const deep = /* @__PURE__ */ new Map();
    let archDays = 0;
    channels.forEach((c) => {
      if (typeof Catchup !== "undefined" && Catchup.has(c)) {
        const k = keyOf(c), d = Catchup.days(c), f = Date.now() - d * 864e5;
        deep.set(k, Math.min(f, deep.has(k) ? deep.get(k) : f));
        archDays = Math.max(archDays, d);
      }
    });
    const near = Date.now() - 3 * 36e5;
    const from = Math.min(near, Date.now() - archDays * 864e5), to = Date.now() + 4 * 864e5;
    return { ids, names, deep, near, from, to };
  }
  function noRepeats(list2) {
    const out = [];
    list2.forEach((p) => {
      if (!out.length || p.s >= out[out.length - 1].e - 6e4) out.push(p);
    });
    return out;
  }
  async function parseAll(urls, ctx) {
    const { ids, names, deep, near, from, to } = ctx;
    const map = /* @__PURE__ */ new Map(), report2 = [];
    for (const url of urls) {
      const t0 = Date.now();
      let found = 0;
      const idToKeys = /* @__PURE__ */ new Map();
      let rest = "";
      try {
        await textChunks(url, (text) => {
          rest += text;
          let pos = 0;
          for (; ; ) {
            const ci = rest.indexOf("<channel", pos), pi = rest.indexOf("<programme", pos);
            if (ci < 0 && pi < 0) {
              pos = rest.length;
              break;
            }
            const isCh = ci >= 0 && (pi < 0 || ci < pi);
            const start = isCh ? ci : pi;
            const endTag = isCh ? "</channel>" : "</programme>";
            const end = rest.indexOf(endTag, start);
            if (end < 0) {
              pos = start;
              break;
            }
            const block = rest.slice(start, end + endTag.length);
            pos = end + endTag.length;
            if (isCh) {
              const id = (/id="([^"]*)"/.exec(block) || [])[1];
              if (!id) continue;
              const keys = /* @__PURE__ */ new Set();
              if (ids.has(id)) keys.add(ids.get(id));
              if (ids.has(id.toLowerCase())) keys.add(ids.get(id.toLowerCase()));
              block.replace(/<display-name[^>]*>([\s\S]*?)<\/display-name>/g, (_, n) => {
                const k = names.get(norm(unxml(n)));
                if (k) k.forEach((x) => keys.add(x));
                return "";
              });
              if (keys.size) {
                idToKeys.set(id, [...keys]);
                found++;
              }
            } else {
              const ch = (/channel="([^"]*)"/.exec(block) || [])[1];
              let keys = idToKeys.get(ch);
              if (!keys && ids.has(ch)) keys = [ids.get(ch)];
              if (!keys) continue;
              const s = time((/start="([^"]*)"/.exec(block) || [])[1]);
              let e = time((/stop="([^"]*)"/.exec(block) || [])[1]);
              const open2 = s > 0 && !e;
              if (open2) e = s + 4 * 36e5;
              if (!(e > from && s < to)) continue;
              const t = unxml((/<title[^>]*>([\s\S]*?)<\/title>/.exec(block) || [])[1]).trim();
              const d = e <= near ? "" : unxml((/<desc[^>]*>([\s\S]*?)<\/desc>/.exec(block) || [])[1]).trim().slice(0, DESC);
              const item = JSON.parse(JSON.stringify({ s, e, t, d }));
              if (open2) item.o = 1;
              keys.forEach((k) => {
                if (e <= near && !(deep.has(k) && e > deep.get(k))) return;
                if (!map.has(k)) map.set(k, []);
                map.get(k).push(item);
              });
            }
          }
          rest = rest.slice(pos);
          if (rest.length > 4e6) rest = rest.slice(-1e6);
        });
        report2.push({ url, ok: true, n: found, sec: Math.round((Date.now() - t0) / 1e3) });
      } catch (e) {
        console.warn("EPG", url, e);
        report2.push({ url, ok: false, err: e && (e.message || e.name) || String(e) });
      }
    }
    map.forEach((list2) => {
      list2.sort((a, b) => a.s - b.s);
      let next = 0;
      for (let i = list2.length - 1; i >= 0; i--) {
        const p = list2[i], after = list2[i + 1];
        if (after && after.s > p.s) next = after.s;
        if (p.o && next > p.s && next < p.e) p.e = next;
      }
    });
    map.forEach((list2) => list2.forEach((p) => {
      if (p.o) delete p.o;
    }));
    map.forEach((list2, k) => map.set(k, noRepeats(list2)));
    return { map, report: report2 };
  }
  let workerSrc = null;
  function inWorker(urls, ctx) {
    return new Promise((res, rej) => {
      if (typeof Worker === "undefined" || typeof Blob === "undefined") return rej(new Error("no worker"));
      if (!workerSrc) {
        workerSrc = URL.createObjectURL(new Blob([
          "const DESC = " + DESC + ";\n",
          [norm, time, unxml, textChunks, noRepeats, parseAll].map((f) => f.toString()).join("\n"),
          "\nself.onmessage = async e => { try { const r = await parseAll(e.data.urls, e.data.ctx); self.postMessage({ ok: true, list: [...r.map], report: r.report }); } catch (x) { self.postMessage({ ok: false, err: String((x && (x.message || x.name)) || x) }); } };"
        ], { type: "text/javascript" }));
      }
      let w;
      try {
        w = new Worker(workerSrc);
      } catch (e) {
        return rej(e);
      }
      const timer = setTimeout(() => {
        w.terminate();
        rej(new Error("worker timeout"));
      }, 10 * 6e4);
      const done2 = () => {
        clearTimeout(timer);
        w.terminate();
      };
      w.onmessage = (e) => {
        done2();
        e.data.ok ? res({ map: new Map(e.data.list), report: e.data.report }) : rej(new Error(e.data.err));
      };
      w.onerror = (e) => {
        done2();
        e.preventDefault && e.preventDefault();
        rej(new Error(e && e.message || "worker error"));
      };
      w.postMessage({ urls: urls.map((u) => {
        try {
          return new URL(u, location.href).href;
        } catch (e) {
          return u;
        }
      }), ctx });
    });
  }
  async function loadOne(url, ctx) {
    if (typeof DecompressionStream === "undefined" && /\.gz(\?|$)/i.test(url)) return parseAll([url], ctx);
    try {
      const r = await inWorker([url], ctx);
      return r.report.every((x) => x.ok) ? r : parseAll([url], ctx);
    } catch (e) {
      console.warn("EPG worker", e);
      return parseAll([url], ctx);
    }
  }
  async function load(urls, channels, onPart) {
    const ctx = want(channels), map = /* @__PURE__ */ new Map();
    let rep = [];
    for (let i = 0; i < urls.length; i++) {
      const r = await loadOne(urls[i], ctx);
      rep = rep.concat(r.report);
      r.map.forEach((list2, k) => {
        const had = map.get(k);
        map.set(k, had ? noRepeats(had.concat(list2).sort((a, b) => a.s - b.s)) : list2);
      });
      if (onPart && r.map.size && i < urls.length - 1) onPart(map);
    }
    report = rep;
    lastLoad = { time: Date.now(), report };
    return map;
  }
  function db() {
    return new Promise((res, rej) => {
      const r = indexedDB.open("lupo", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("epg");
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  let tight = false;
  async function saveCache(id, map, sig) {
    if (tight && id !== current) return;
    try {
      const from = Date.now() - 3 * 36e5, to = Date.now() + 36 * 36e5;
      const data = [];
      map.forEach((list2, k) => {
        const l = list2.filter((p) => p.s < to).map((p) => p.e > from ? { s: p.s, e: p.e, t: p.t, d: (p.d || "").slice(0, 200) } : { s: p.s, e: p.e, t: p.t, d: "" });
        if (l.length) data.push([k, l]);
      });
      const d = await db();
      d.transaction("epg", "readwrite").objectStore("epg").put({ time: Date.now(), data, v: 2, src: sig }, id);
    } catch (e) {
    }
  }
  async function prune(ids) {
    try {
      const d = await db();
      const st = d.transaction("epg", "readwrite").objectStore("epg");
      const r = st.getAllKeys();
      r.onsuccess = () => (r.result || []).forEach((k) => {
        if (!ids.includes(k)) st.delete(k);
      });
    } catch (e) {
    }
  }
  async function readCache(id) {
    try {
      const d = await db();
      return await new Promise((res) => {
        const r = d.transaction("epg").objectStore("epg").get(id);
        r.onsuccess = () => res(r.result || null);
        r.onerror = () => res(null);
      });
    } catch (e) {
      return null;
    }
  }
  let report = [], lastLoad = null;
  let queue = Promise.resolve();
  function queued(fn) {
    const p = queue.then(fn, fn);
    queue = p.catch(() => {
    });
    return p;
  }
  const KEEP_OTHERS = 2;
  function put(id, map) {
    maps.delete(id);
    maps.set(id, map);
    const others = [...maps.keys()].filter((k) => k !== current);
    while (others.length > KEEP_OTHERS) {
      const k = others.shift();
      maps.delete(k);
      fetched.delete(k);
      sigs.delete(k);
    }
  }
  const MARK = "lupo.epgLoading";
  function log(line) {
    try {
      if (typeof Store !== "undefined") Store.addNote((/* @__PURE__ */ new Date()).toLocaleString() + " — " + line);
    } catch (e) {
    }
  }
  (function lastRun() {
    try {
      const m = JSON.parse(localStorage.getItem(MARK) || "null");
      if (m && !m.logged) {
        m.logged = true;
        localStorage.setItem(MARK, JSON.stringify(m));
        setTimeout(() => log("EPG: Lupo closed while loading the TV guide (" + m.id + ", " + m.n + "x)"), 5e3);
      }
    } catch (e) {
    }
  })();
  function blocked(id) {
    try {
      const m = JSON.parse(localStorage.getItem(MARK) || "null");
      return !!(m && m.id === id && m.n >= 2 && Date.now() - m.at < 6 * 36e5);
    } catch (e) {
      return false;
    }
  }
  function mark(id) {
    try {
      const m = JSON.parse(localStorage.getItem(MARK) || "null");
      localStorage.setItem(MARK, JSON.stringify({ id, n: m && m.id === id ? m.n + 1 : 1, at: Date.now() }));
    } catch (e) {
    }
  }
  function unmark() {
    try {
      localStorage.removeItem(MARK);
    } catch (e) {
    }
  }
  const sigs = /* @__PURE__ */ new Map();
  const sigOf = (urls) => urls.join("\n");
  function withOld(id, map) {
    const old = maps.get(id);
    if (!old) return new Map(map);
    const m = new Map(old);
    map.forEach((list2, k) => m.set(k, list2));
    return m;
  }
  function done(playlistId, urls, fresh) {
    try {
      localStorage.setItem("epgrep." + playlistId, JSON.stringify(lastLoad));
    } catch (e) {
    }
    if (!fresh.size) return false;
    const map = lastLoad.report.every((x) => x.ok) ? fresh : withOld(playlistId, fresh);
    put(playlistId, map);
    fetched.set(playlistId, Date.now());
    sigs.set(playlistId, sigOf(urls));
    saveCache(playlistId, map, sigOf(urls));
    listeners.forEach((f) => f());
    return true;
  }
  async function fetchFresh(playlistId, urls, channels) {
    if (blocked(playlistId)) {
      log("EPG: TV guide download skipped for 6 h (" + playlistId + ")");
      return null;
    }
    mark(playlistId);
    try {
      return await load(urls, channels, (part) => {
        put(playlistId, withOld(playlistId, part));
        listeners.forEach((f) => f());
      });
    } finally {
      unmark();
    }
  }
  async function reload(playlistId, urls, channels) {
    if (!urls.length) return;
    try {
      localStorage.removeItem(MARK);
    } catch (e) {
    }
    const fresh = await queued(() => fetchFresh(playlistId, urls, channels));
    if (fresh) done(playlistId, urls, fresh);
  }
  function lastReport(playlistId) {
    try {
      return JSON.parse(localStorage.getItem("epgrep." + playlistId));
    } catch (e) {
      return null;
    }
  }
  const fetched = /* @__PURE__ */ new Map();
  const later = /* @__PURE__ */ new Map();
  const skipped = /* @__PURE__ */ new Set();
  async function ensure(playlistId, urls, channels) {
    const sig = sigOf(urls);
    if (loading.has(playlistId)) {
      if (urls.length) later.set(playlistId, [urls, channels]);
      return;
    }
    if (maps.has(playlistId) && Date.now() - (fetched.get(playlistId) || 0) < 6 * 36e5 && (sigs.get(playlistId) === sig || !urls.length || skipped.has(playlistId) && playlistId !== current)) return;
    loading.add(playlistId);
    try {
      const cached = await readCache(playlistId);
      if (cached && !maps.has(playlistId)) {
        put(playlistId, new Map(cached.data));
        fetched.set(playlistId, cached.time);
        sigs.set(playlistId, cached.src);
        listeners.forEach((f) => f());
      }
      if (!urls.length || cached && cached.v === 2 && cached.src === sig && Date.now() - cached.time < 6 * 36e5) return;
      if (tight && playlistId !== current) {
        if (!maps.has(playlistId)) put(playlistId, /* @__PURE__ */ new Map());
        fetched.set(playlistId, Date.now());
        skipped.add(playlistId);
        return;
      }
      skipped.delete(playlistId);
      const fresh = await queued(() => fetchFresh(playlistId, urls, channels));
      if (!fresh || !done(playlistId, urls, fresh)) {
        if (!maps.has(playlistId)) put(playlistId, /* @__PURE__ */ new Map());
        fetched.set(playlistId, Date.now() - 6 * 36e5 + 6e5);
        sigs.set(playlistId, sig);
      }
    } finally {
      loading.delete(playlistId);
      const ask = later.get(playlistId);
      later.delete(playlistId);
      if (ask && sigOf(ask[0]) !== sig) ensure(playlistId, ask[0], ask[1]);
    }
  }
  async function open(playlistId, urls, channels) {
    current = playlistId;
    return ensure(playlistId, urls, channels);
  }
  function list(c) {
    return (maps.get(c && c._pl || current) || EMPTY).get(keyOf(c)) || [];
  }
  function now(c, at) {
    at = at || Date.now();
    const l = list(c);
    const i = l.findIndex((p) => p.s <= at && p.e > at);
    return i < 0 ? null : { cur: l[i], next: l[i + 1] || null };
  }
  async function forget(id) {
    maps.delete(id);
    fetched.delete(id);
    sigs.delete(id);
    skipped.delete(id);
    try {
      const d = await db();
      d.transaction("epg", "readwrite").objectStore("epg").delete(id);
    } catch (e) {
    }
  }
  return { prune, forget, setTight: (on) => {
    tight = !!on;
  }, open, ensure, reload, lastReport, list, now, onChange: (f) => listeners.push(f) };
})();
