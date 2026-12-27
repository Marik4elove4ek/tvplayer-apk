var __defProp = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b)) {
      if (__propIsEnum.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    }
  return a;
};
var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
const DvbSub = /* @__PURE__ */ (() => {
  function pmt(u) {
    let pmtPid = -1;
    for (let p = 0; p + 188 <= u.length; p += 188) {
      if (u[p] !== 71) return null;
      const pid = (u[p + 1] & 31) << 8 | u[p + 2], afc = u[p + 3] >> 4 & 3;
      let o = p + 4;
      if (afc & 2) o += 1 + u[o];
      if (!(afc & 1) || !(u[p + 1] & 64) || o >= p + 180) continue;
      o += 1 + u[o];
      const sl = (u[o + 1] & 15) << 8 | u[o + 2], end = Math.min(o + 3 + sl - 4, p + 188);
      if (pid === 0 && pmtPid < 0) {
        for (let k = o + 8; k + 4 <= end; k += 4) if (u[k] << 8 | u[k + 1]) {
          pmtPid = (u[k + 2] & 31) << 8 | u[k + 3];
          break;
        }
      } else if (pid === pmtPid && u[o] === 2) {
        const r = { video: -1, subs: [] };
        let k = o + 12 + ((u[o + 10] & 15) << 8 | u[o + 11]);
        while (k + 5 <= end) {
          const st = u[k], epid = (u[k + 1] & 31) << 8 | u[k + 2], il = (u[k + 3] & 15) << 8 | u[k + 4];
          if ((st === 27 || st === 36 || st === 2) && r.video < 0) r.video = epid;
          for (let d = k + 5; d + 2 <= Math.min(k + 5 + il, end); d += 2 + u[d + 1]) {
            if (st === 6 && u[d] === 89 && u[d + 1] >= 8)
              r.subs.push({ pid: epid, lang: String.fromCharCode(u[d + 2], u[d + 3], u[d + 4]), page: u[d + 6] << 8 | u[d + 7] });
          }
          k += 5 + il;
        }
        return r;
      }
    }
    return null;
  }
  function ptsOf(u, o) {
    return (u[o] & 14) * 536870912 + (u[o + 1] << 22 | (u[o + 2] & 254) << 14 | u[o + 3] << 7 | u[o + 4] >> 1);
  }
  function firstPts(u, pid) {
    for (let p = 0; p + 188 <= u.length; p += 188) {
      if (u[p] !== 71 || ((u[p + 1] & 31) << 8 | u[p + 2]) !== pid || !(u[p + 1] & 64)) continue;
      const afc = u[p + 3] >> 4 & 3;
      let o = p + 4;
      if (afc & 2) o += 1 + u[o];
      if (!(afc & 1) || o + 14 > p + 188) continue;
      if (u[o] === 0 && u[o + 1] === 0 && u[o + 2] === 1 && u[o + 7] & 128) return ptsOf(u, o + 9);
    }
    return -1;
  }
  function demuxer(pid) {
    let cur = null;
    const done = (out) => {
      if (!cur || !cur.n) {
        cur = null;
        return;
      }
      const d = new Uint8Array(cur.n);
      let o = 0;
      cur.parts.forEach((x) => {
        d.set(x, o);
        o += x.length;
      });
      out.push({ pts: cur.pts, data: d });
      cur = null;
    };
    return {
      push(u) {
        const out = [];
        for (let p = 0; p + 188 <= u.length; p += 188) {
          if (u[p] !== 71 || ((u[p + 1] & 31) << 8 | u[p + 2]) !== pid) continue;
          const afc = u[p + 3] >> 4 & 3;
          let o = p + 4;
          if (afc & 2) o += 1 + u[o];
          if (!(afc & 1) || o >= p + 188) continue;
          if (u[p + 1] & 64) {
            done(out);
            if (u[o] !== 0 || u[o + 1] !== 0 || u[o + 2] !== 1) continue;
            const len = u[o + 4] << 8 | u[o + 5], hl = u[o + 8];
            cur = { pts: u[o + 7] & 128 ? ptsOf(u, o + 9) : -1, parts: [], n: 0, need: len ? len - 3 - hl : 0 };
            o += 9 + hl;
          }
          if (!cur || o >= p + 188) continue;
          const part = u.subarray(o, p + 188);
          cur.parts.push(part);
          cur.n += part.length;
          if (cur.need && cur.n >= cur.need) done(out);
        }
        return out;
      }
    };
  }
  function bits(u, o, end) {
    let bit = 0;
    return {
      read(n) {
        let v = 0;
        while (n-- > 0) {
          if (o >= end) return v << n + 1;
          v = v << 1 | u[o] >> 7 - bit & 1;
          if (++bit === 8) {
            bit = 0;
            o++;
          }
        }
        return v;
      },
      align() {
        if (bit) {
          bit = 0;
          o++;
        }
        return o;
      },
      pos() {
        return o;
      }
    };
  }
  function colour(y, cr, cb, t) {
    if (!y) return [0, 0, 0, 0];
    const c = 1.164 * (y - 16), r = c + 1.596 * (cr - 128), g = c - 0.813 * (cr - 128) - 0.392 * (cb - 128), b = c + 2.017 * (cb - 128);
    const k = (x) => x < 0 ? 0 : x > 255 ? 255 : Math.round(x);
    return [k(r), k(g), k(b), 255 - t];
  }
  function defaultClut() {
    const c = { 2: [], 4: [], 8: [] };
    for (let i = 0; i < 256; i++) {
      const v = i ? [i & 1 ? 255 : 0, i & 2 ? 255 : 0, i & 4 ? 255 : 0, 255] : [0, 0, 0, 0];
      if (i < 4) c[2][i] = i ? [[255, 255, 255, 255], [0, 0, 0, 255], [127, 127, 127, 255]][i - 1] : v;
      if (i < 16) c[4][i] = i & 8 && i !== 8 ? [v[0] >> 1, v[1] >> 1, v[2] >> 1, 255] : v;
      c[8][i] = v;
    }
    return c;
  }
  function decoder() {
    let regions = {}, cluts = {}, objects = {}, page = null, disp = { w: 720, h: 576 }, pagePts = -1;
    function line(u, o, end, type, reg, x, y, map, skip0) {
      const b = bits(u, o, end), row = y * reg.w;
      const put = (n, c) => {
        if (map) c = map[c];
        if (y >= 0 && y < reg.h && !(skip0 && c === 1)) {
          for (let i = 0; i < n && x + i < reg.w; i++) if (x + i >= 0) reg.px[row + x + i] = c;
        }
        x += n;
      };
      if (type === 16) {
        for (; ; ) {
          const v = b.read(2);
          if (v) {
            put(1, v);
            continue;
          }
          if (b.read(1)) {
            const n = b.read(3) + 3;
            put(n, b.read(2));
            continue;
          }
          if (b.read(1)) {
            put(1, 0);
            continue;
          }
          const s = b.read(2);
          if (s === 0) break;
          if (s === 1) put(2, 0);
          else if (s === 2) {
            const n = b.read(4) + 12;
            put(n, b.read(2));
          } else {
            const n = b.read(8) + 29;
            put(n, b.read(2));
          }
          if (b.pos() >= end) break;
        }
      } else if (type === 17) {
        for (; ; ) {
          const v = b.read(4);
          if (v) {
            put(1, v);
            continue;
          }
          if (!b.read(1)) {
            const n = b.read(3);
            if (!n) break;
            put(n + 2, 0);
          } else if (!b.read(1)) {
            const n = b.read(2) + 4;
            put(n, b.read(4));
          } else {
            const s = b.read(2);
            if (s === 0) put(1, 0);
            else if (s === 1) put(2, 0);
            else if (s === 2) {
              const n = b.read(4) + 9;
              put(n, b.read(4));
            } else {
              const n = b.read(8) + 25;
              put(n, b.read(4));
            }
          }
          if (b.pos() >= end) break;
        }
      } else {
        for (; ; ) {
          const v = b.read(8);
          if (v) {
            put(1, v);
            continue;
          }
          if (!b.read(1)) {
            const n = b.read(7);
            if (!n) break;
            put(n, 0);
          } else {
            const n = b.read(7);
            put(n, b.read(8));
          }
          if (b.pos() >= end) break;
        }
      }
      return { o: b.align(), x };
    }
    function field(u, o, end, reg, x0, y, skip0) {
      let x = x0, map2to4 = null, map2to8 = null, map4to8 = null;
      while (o < end) {
        const type = u[o++];
        if (type === 16 || type === 17 || type === 18) {
          const map = type === 16 ? reg.depth === 8 ? map2to8 : reg.depth === 4 ? map2to4 : null : type === 17 ? reg.depth === 8 ? map4to8 : null : null;
          const r = line(u, o, end, type, reg, x, y, map, skip0);
          o = r.o;
          x = r.x;
        } else if (type === 32) {
          map2to4 = [u[o] >> 4, u[o] & 15, u[o + 1] >> 4, u[o + 1] & 15];
          o += 2;
        } else if (type === 33) {
          map2to8 = [u[o], u[o + 1], u[o + 2], u[o + 3]];
          o += 4;
        } else if (type === 34) {
          map4to8 = Array.from(u.subarray(o, o + 16));
          o += 16;
        } else if (type === 240) {
          x = x0;
          y += 2;
        } else break;
      }
    }
    function drawObject(obj) {
      Object.keys(regions).forEach((id) => {
        const reg = regions[id];
        reg.objs.forEach((ref) => {
          if (ref.id !== obj.id) return;
          const u = obj.data;
          field(u, obj.top, obj.top + obj.topLen, reg, ref.x, ref.y, obj.skip0);
          if (obj.botLen) field(u, obj.top + obj.topLen, obj.top + obj.topLen + obj.botLen, reg, ref.x, ref.y + 1, obj.skip0);
          else field(u, obj.top, obj.top + obj.topLen, reg, ref.x, ref.y + 1, obj.skip0);
        });
      });
    }
    function compose() {
      if (!page) return null;
      const rects = [];
      page.regions.forEach((pr) => {
        const reg = regions[pr.id];
        if (!reg) return;
        const cl = (cluts[reg.clut] || defaultClut())[reg.depth] || [], data = new Uint8ClampedArray(reg.w * reg.h * 4);
        let any = false;
        for (let i = 0, n = reg.w * reg.h; i < n; i++) {
          const c = cl[reg.px[i]];
          if (!c || !c[3]) continue;
          data[i * 4] = c[0];
          data[i * 4 + 1] = c[1];
          data[i * 4 + 2] = c[2];
          data[i * 4 + 3] = c[3];
          any = true;
        }
        if (any) rects.push({ x: pr.x, y: pr.y, w: reg.w, h: reg.h, data });
      });
      return { pts: pagePts, timeout: page.timeout, w: disp.w, h: disp.h, rects };
    }
    return {
      // Кусок PES целиком (data) и его время показа → готовые картинки (обычно одна или ни одной)
      feed(u, pts) {
        const out = [];
        if (u.length < 3 || u[0] !== 32) return out;
        let o = 2, got = false;
        while (o + 6 <= u.length && u[o] === 15) {
          const type = u[o + 1], len = u[o + 4] << 8 | u[o + 5], s = o + 6, e = Math.min(s + len, u.length);
          o = s + len;
          if (type === 16) {
            const state = u[s + 1] >> 2 & 3;
            if (state) {
              regions = {};
              cluts = {};
              objects = {};
            }
            page = { timeout: u[s], regions: [] };
            pagePts = pts;
            for (let k = s + 2; k + 6 <= e; k += 6) page.regions.push({ id: u[k], x: u[k + 2] << 8 | u[k + 3], y: u[k + 4] << 8 | u[k + 5] });
            got = true;
          } else if (type === 17) {
            const id = u[s], fill = u[s + 1] & 8, w = u[s + 2] << 8 | u[s + 3], h = u[s + 4] << 8 | u[s + 5];
            const depth = [0, 2, 4, 8][u[s + 6] >> 2 & 7] || 4;
            let reg = regions[id];
            if (!reg || reg.w !== w || reg.h !== h) reg = regions[id] = { w, h, px: new Uint8Array(w * h) };
            reg.depth = depth;
            reg.clut = u[s + 7];
            if (fill) reg.px.fill(depth === 8 ? u[s + 8] : depth === 4 ? u[s + 9] >> 4 : u[s + 9] >> 2 & 3);
            reg.objs = [];
            for (let k = s + 10; k + 6 <= e; ) {
              const ot = u[k + 2] >> 6;
              reg.objs.push({ id: u[k] << 8 | u[k + 1], x: (u[k + 2] & 15) << 8 | u[k + 3], y: (u[k + 4] & 15) << 8 | u[k + 5] });
              k += ot === 1 || ot === 2 ? 8 : 6;
            }
          } else if (type === 18) {
            const id = u[s], c = cluts[id] || (cluts[id] = defaultClut());
            for (let k = s + 2; k + 4 <= e; ) {
              const n = u[k], f = u[k + 1];
              let col;
              if (f & 1) {
                col = colour(u[k + 2], u[k + 3], u[k + 4], u[k + 5]);
                k += 6;
              } else {
                const a = u[k + 2], b = u[k + 3];
                col = colour(a & 252, ((a & 3) << 2 | b >> 6) << 4, (b >> 2 & 15) << 4, (b & 3) << 6);
                k += 4;
              }
              if (f & 128 && n < 4) c[2][n] = col;
              if (f & 64 && n < 16) c[4][n] = col;
              if (f & 32) c[8][n] = col;
            }
          } else if (type === 19) {
            const id = u[s] << 8 | u[s + 1], coding = u[s + 2] >> 2 & 3;
            if (coding === 0) {
              const obj = { id, data: u, topLen: u[s + 3] << 8 | u[s + 4], botLen: u[s + 5] << 8 | u[s + 6], top: s + 7, skip0: !!(u[s + 2] & 2) };
              if (obj.top + obj.topLen + obj.botLen <= e + 1) {
                objects[id] = obj;
                drawObject(obj);
              }
            }
          } else if (type === 20) {
            disp = { w: (u[s + 1] << 8 | u[s + 2]) + 1, h: (u[s + 3] << 8 | u[s + 4]) + 1 };
          } else if (type === 128) {
            if (got) {
              const f = compose();
              if (f) out.push(f);
              got = false;
            }
          }
        }
        if (got) {
          const f = compose();
          if (f) out.push(f);
        }
        return out;
      }
    };
  }
  return { pmt, firstPts, demuxer, decoder };
})();
(() => {
  const $ = (id) => document.getElementById(id);
  const sys = (navigator.language || "en").toLowerCase().slice(0, 2);
  const LANG = Store.lang() || ({ iw: "he" }[sys] || (STRINGS[sys] ? sys : "en"));
  function t(key, ...args) {
    let s = STRINGS[LANG] && STRINGS[LANG][key] || STRINGS.en[key] || key;
    args.forEach((a) => {
      s = s.replace("{}", a);
    });
    return s;
  }
  document.documentElement.lang = LANG;
  document.documentElement.dir = "ltr";
  document.querySelectorAll("[data-t]").forEach((e) => {
    e.textContent = t(e.dataset.t);
  });
  document.querySelectorAll("[data-ph]").forEach((e) => {
    e.placeholder = t(e.dataset.ph);
  });
  function errorText(e) {
    if (e instanceof LupoError) return t(e.key, e.arg == null ? "" : e.arg);
    return t("err_generic", e && e.message ? e.message : "");
  }
  const ALPHA = [0.97, 0.88, 0.75, 0.6];
  function applyLook() {
    document.documentElement.style.setProperty("--panel-alpha", ALPHA[Store.transp()] || ALPHA[1]);
    Player.setBuffer(Store.buffer());
    Player.setLeveler(Store.leveler());
  }
  applyLook();
  const screens = ["playlists", "add", "code", "settings", "player", "vod"];
  let screen = "playlists";
  function show(name) {
    screen = name;
    Player.hideVideo(name !== "player");
    if (name !== "player") wantAuto = false;
    if (name !== "player") {
      const w = document.getElementById("weakbar");
      if (w) w.style.display = "none";
    }
    screens.forEach((s) => $("scr-" + s).classList.toggle("hidden", s !== name));
  }
  function renderPlaylists(focusId) {
    const list = Store.playlists();
    const box = $("playlists");
    box.innerHTML = "";
    $("playlists-empty").classList.toggle("hidden", list.length > 0);
    let focusEl = null;
    list.forEach((p) => {
      const row = document.createElement("div");
      row.className = "row-item focusable" + (p.off ? " off" : "");
      row.tabIndex = 0;
      row.innerHTML = '<div class="ri-name"></div><div class="ri-sub"></div>';
      row.querySelector(".ri-name").textContent = p.name + (p.off ? " · " + t("playlist_off") : "");
      row.querySelector(".ri-sub").textContent = p.type === "xtream" ? "Xtream Codes · " + p.server : isPersonalUrl(p.url) ? HIDDEN_URL : p.url;
      row.onclick = () => playlistMenu(p);
      box.appendChild(row);
      if (p.id === focusId) focusEl = row;
    });
    return focusEl;
  }
  function playlistMenu(p) {
    const items = [
      { label: t("edit"), act: () => openAdd(p) },
      { label: t(p.off ? "playlist_enable" : "playlist_disable"), act: () => {
        setOff(p, !p.off);
        openPlaylists(p.id);
      } },
      { label: t("delete"), act: () => {
        ask(t("delete_playlist_q", p.name), t("delete"), () => {
          Store.savePlaylists(Store.playlists().filter((x) => x.id !== p.id));
          Store.dropChannels(p.id);
          if (pl && pl.id === p.id) {
            pl = null;
            cancelPending();
            Player.stop();
            cur = -1;
          }
          openPlaylists();
        }, () => openPlaylists(p.id));
      } }
    ];
    pick(p.name, items.map((i) => ({ label: i.label })), (i) => items[i].act(), () => openPlaylists(p.id));
  }
  function setOff(p, off) {
    Store.savePlaylists(Store.playlists().map((x) => x.id === p.id ? Object.assign({}, x, { off }) : x));
    p.off = off;
  }
  let playlistsBack = null;
  function openPlaylists(focusId, back) {
    if (back !== void 0) playlistsBack = back;
    show("playlists");
    const f = renderPlaylists(focusId);
    Nav.setScope($("scr-playlists"), () => {
      if (playlistsBack) return playlistsBack();
      if (pl && Store.playlists().some((x) => x.id === pl.id && !x.off)) openGuide(pl);
      else askExit();
    });
    Nav.focus(f || $("playlists").firstChild || $("btn-add"));
  }
  function ask(question, yesLabel, onYes, onNo) {
    const back = Nav.state();
    $("pick").classList.add("center");
    pick(question, [{ label: yesLabel }, { label: t("cancel") }], (i) => i === 0 ? onYes() : onNo ? onNo() : back(), () => onNo ? onNo() : back());
  }
  function askExit(onNo) {
    ask(t("exit_q"), t("exit_app"), () => {
      Player.stop();
      try {
        if (window.tizen) tizen.application.getCurrentApplication().exit();
      } catch (e) {
      }
      try {
        if (window.webOS) webOS.platformBack();
      } catch (e) {
      }
      try {
        window.close();
      } catch (e) {
      }
    }, onNo);
  }
  let addType = "m3u";
  function setType(type) {
    addType = type;
    document.querySelectorAll("#scr-add .tab").forEach((b) => b.classList.toggle("on", b.dataset.type === type));
    $("f-m3u").classList.toggle("hidden", type !== "m3u");
    $("f-xtream").classList.toggle("hidden", type !== "xtream");
    $("f-name").dataset.next = type === "xtream" ? "f-server" : "f-url";
    $("f-url").dataset.next = "f-epg";
    $("f-server").dataset.next = "f-user";
    $("f-user").dataset.next = "f-pass";
    $("f-pass").dataset.next = "f-epg";
    $("f-epg").dataset.next = "btn-check";
  }
  document.querySelectorAll("#scr-add .tab[data-type]").forEach((b) => {
    b.onclick = () => {
      setType(b.dataset.type);
      Nav.focus($("f-name").closest(".fbox"));
    };
  });
  const HIDDEN_URL = "••••••••••";
  const isPersonalUrl = (u) => /^https:\/\/lupoplayer\.com\/p\//i.test(String(u || ""));
  let editing = null;
  function openAdd(p) {
    editing = p || null;
    show("add");
    $("add-title").textContent = t(editing ? "edit_playlist" : "new_playlist");
    const v = { "f-name": "name", "f-url": "url", "f-server": "server", "f-user": "user", "f-pass": "pass", "f-epg": "epg" };
    Object.keys(v).forEach((id) => {
      $(id).value = editing ? editing[v[id]] || "" : "";
    });
    if (editing && isPersonalUrl(editing.url)) $("f-url").value = HIDDEN_URL;
    $("add-error").textContent = "";
    $("add-ok").classList.add("hidden");
    setType(editing ? editing.type : "m3u");
    epgHint();
    Nav.setScope($("scr-add"), openPlaylists);
    Nav.focus(document.querySelector("#scr-add .tab.on"));
  }
  function epgHint(urls) {
    if (!urls && editing) {
      const d = Store.channels(editing.id);
      urls = d && (d.epgPlaylist || !editing.epg && d.epg);
    }
    $("f-epg").placeholder = urls && urls.length ? urls.join(", ") : t("hint_epg");
  }
  ["f-url", "f-server", "f-user", "f-pass"].forEach((id) => {
    $(id).addEventListener("input", () => {
      $("f-epg").placeholder = t("hint_epg");
    });
  });
  $("btn-add").onclick = () => openAdd();
  $("btn-cancel").onclick = openPlaylists;
  function formPlaylist() {
    return {
      id: editing ? editing.id : Date.now().toString(36),
      name: $("f-name").value.trim() || t("default_playlist_name"),
      type: addType,
      url: $("f-url").value.trim() === HIDDEN_URL && editing ? editing.url : $("f-url").value.trim(),
      server: $("f-server").value.trim(),
      user: $("f-user").value.trim(),
      pass: $("f-pass").value.trim(),
      epg: $("f-epg").value.trim()
    };
  }
  function formError(p) {
    if (p.type === "m3u" && !p.url) return t("fill_url");
    if (p.type === "xtream" && (!p.server || !p.user || !p.pass)) return t("fill_xtream");
    return "";
  }
  let checkedOk = false;
  $("btn-check").onclick = async () => {
    checkedOk = false;
    const p = formPlaylist();
    $("add-ok").classList.add("hidden");
    $("add-error").textContent = formError(p);
    if ($("add-error").textContent) return;
    $("btn-check").disabled = true;
    $("add-ok").textContent = t("checking");
    $("add-ok").classList.remove("hidden");
    try {
      const data = await M3U.load(p, t("no_group"), (n) => t("channel_n", n));
      $("add-ok").textContent = t("check_ok", data.channels.length);
      if (!p.epg) epgHint(data.epgPlaylist);
      checkedOk = true;
    } catch (e) {
      $("add-ok").classList.add("hidden");
      $("add-error").textContent = t("check_fail", errorText(e));
    } finally {
      $("btn-check").disabled = false;
      Nav.focus(checkedOk ? $("btn-save") : $("btn-check"));
    }
  };
  $("btn-save").onclick = async () => {
    const p = formPlaylist();
    $("add-error").textContent = formError(p);
    if ($("add-error").textContent) return;
    $("add-ok").classList.add("hidden");
    $("btn-save").disabled = true;
    try {
      const data = await M3U.load(p, t("no_group"), (n) => t("channel_n", n));
      const list = Store.playlists();
      Store.savePlaylists(list.some((x) => x.id === p.id) ? list.map((x) => x.id === p.id ? p : x) : [...list, p]);
      Store.saveChannels(p.id, data);
      Epg.forget(p.id);
      editing = null;
      openGuide(p, data);
    } catch (e) {
      $("add-error").textContent = errorText(e);
    } finally {
      $("btn-save").disabled = false;
    }
  };
  const CODE_URL = "https://lupoplayer.com/code";
  let codeBusy = false;
  function openCode() {
    show("code");
    $("code-login").value = "";
    $("code-pass").value = "";
    $("code-error").textContent = "";
    $("code-ok").classList.add("hidden");
    $("code-login").dataset.next = "code-pass";
    $("code-pass").dataset.next = "btn-code-go";
    Nav.setScope($("scr-code"), () => {
      if (!codeBusy) openAdd();
    }, codeKey);
    Nav.focus($("code-login").closest(".fbox"));
  }
  function codeKey(e) {
    const el = document.activeElement;
    const input = el && el.classList && el.classList.contains("fbox") && el.querySelector("input");
    if (!input) return false;
    const k = e.keyCode;
    if (k === 13) {
      if (!e.repeat) codePad(input.id);
      return true;
    }
    let d = -1;
    if (k >= 48 && k <= 57) d = k - 48;
    else if (k >= 96 && k <= 105) d = k - 96;
    if (d >= 0) {
      if (input.value.length < 6) input.value += d;
      if (input.value.length === 6) Nav.focus(input.id === "code-login" ? $("code-pass").closest(".fbox") : $("btn-code-go"));
      return true;
    }
    if (k === 8 && input.value) {
      input.value = input.value.slice(0, -1);
      return true;
    }
    return false;
  }
  ["code-login", "code-pass"].forEach((id) => {
    $(id).addEventListener("input", () => {
      $(id).value = $(id).value.replace(/\D/g, "").slice(0, 6);
    });
  });
  function codePad(id) {
    const back = Nav.state();
    const title = t(id === "code-login" ? "code_login_hint" : "code_pass_hint");
    inputDialog(title, "", "pin", (v) => {
      $(id).value = v.replace(/\D/g, "").slice(0, 6);
      back();
      Nav.focus(id === "code-login" ? $("code-pass").closest(".fbox") : $("btn-code-go"));
    }, back, 6, true);
  }
  $("btn-code-tab").onclick = openCode;
  let qrGen = 0;
  async function qrGet(url) {
    const ac = new AbortController();
    const tm = setTimeout(() => ac.abort(), 15e3);
    try {
      const r = await fetch(url, { cache: "no-store", signal: ac.signal });
      return r.ok ? await r.json() : null;
    } catch (e) {
      return null;
    } finally {
      clearTimeout(tm);
    }
  }
  function qrCanvas(rows, px) {
    const n = rows.length, quiet = 4, cells = n + quiet * 2, sc = Math.max(1, Math.floor(px / cells));
    const cv = document.createElement("canvas");
    cv.width = cv.height = cells * sc;
    cv.style.cssText = "display:block;margin:0 auto 18px;width:" + cells * sc + "px;height:" + cells * sc + "px;border-radius:12px";
    const g = cv.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = "#000";
    rows.forEach((line, r) => {
      for (let c = 0; c < line.length; c++) if (line[c] === "1") g.fillRect((c + quiet) * sc, (r + quiet) * sc, sc, sc);
    });
    return cv;
  }
  async function openQrAdd() {
    const gen = ++qrGen;
    const back = () => {
      qrGen++;
      openAdd(editing);
    };
    doc(t("qr_add"), t("checking"), back, [[t("cancel"), back]]);
    while (gen === qrGen) {
      const st = await qrGet("https://lupoplayer.com/qr/new");
      if (gen !== qrGen) return;
      if (!st || !/^\d{6}$/.test(st.code || "") || !Array.isArray(st.matrix)) {
        $("doc-text").textContent = t("code_err_net");
        return;
      }
      const box = $("doc-text");
      box.textContent = "";
      box.appendChild(qrCanvas(st.matrix, 300));
      const code2 = document.createElement("div");
      code2.style.cssText = "text-align:center;font-size:46px;letter-spacing:10px;font-weight:700;direction:ltr";
      code2.textContent = st.code.slice(0, 3) + " " + st.code.slice(3);
      box.appendChild(code2);
      const hint = document.createElement("div");
      hint.style.cssText = "text-align:center;margin-top:10px";
      hint.textContent = t("qr_hint") + "\n\n" + t("qr_waiting");
      box.appendChild(hint);
      const until = Date.now() + 14 * 6e4;
      let expired = false;
      while (gen === qrGen && Date.now() < until) {
        await new Promise((r2) => setTimeout(r2, 2e3));
        if (gen !== qrGen) return;
        const r = await qrGet("https://lupoplayer.com/qr/poll?c=" + st.code + "&s=" + encodeURIComponent(st.secret));
        if (gen !== qrGen) return;
        if (r && r.state === "done" && r.data) {
          qrGen++;
          $("doc").classList.add("hidden");
          qrFill(r.data);
          return;
        }
        if (r && r.state === "expired") {
          expired = true;
          break;
        }
      }
      if (!expired && gen !== qrGen) return;
    }
  }
  function qrFill(d) {
    openAdd(editing);
    if (d.name) $("f-name").value = String(d.name);
    if (d.type === "xtream") {
      setType("xtream");
      $("f-server").value = String(d.server || "");
      $("f-user").value = String(d.user || "");
      $("f-pass").value = String(d.pass || "");
    } else {
      setType("m3u");
      $("f-url").value = String(d.url || "");
      if (d.epg) $("f-epg").value = String(d.epg);
    }
    $("btn-save").click();
  }
  $("btn-qr-tab").onclick = openQrAdd;
  $("btn-code-cancel").onclick = () => {
    if (!codeBusy) openAdd();
  };
  function devId() {
    try {
      let v = localStorage.getItem("lupo.devid");
      if (!v || !/^[\w-]{8,40}$/.test(v)) {
        v = "tv";
        for (let i = 0; i < 16; i++) v += Math.floor(Math.random() * 36).toString(36);
        localStorage.setItem("lupo.devid", v);
      }
      return v;
    } catch (e) {
      return "tvnoid0000000000";
    }
  }
  function codeFetch(l, p) {
    const ctl = typeof AbortController === "function" ? new AbortController() : null;
    let timer;
    const to = new Promise((_, rej) => {
      timer = setTimeout(() => {
        if (ctl) ctl.abort();
        rej(new Error("timeout"));
      }, 15e3);
    });
    const rq = fetch(CODE_URL + "?l=" + encodeURIComponent(l) + "&p=" + encodeURIComponent(p) + "&d=" + devId(), ctl ? { signal: ctl.signal } : void 0).then((r) => r.json());
    return Promise.race([rq, to]).then((v) => {
      clearTimeout(timer);
      return v;
    }, (e) => {
      clearTimeout(timer);
      throw e;
    });
  }
  $("btn-code-go").onclick = async () => {
    if (codeBusy) return;
    const l = $("code-login").value.trim(), pw = $("code-pass").value.trim();
    $("code-ok").classList.add("hidden");
    if (!/^\d{6}$/.test(l) || !/^\d{6}$/.test(pw)) {
      $("code-error").textContent = t("code_err_fill");
      return;
    }
    $("code-error").textContent = "";
    codeBusy = true;
    $("btn-code-go").disabled = true;
    $("code-ok").textContent = t("code_checking");
    $("code-ok").classList.remove("hidden");
    let res;
    try {
      res = await codeFetch(l, pw);
    } catch (e) {
      res = null;
    }
    $("code-ok").classList.add("hidden");
    try {
      if (!res) {
        $("code-error").textContent = t("code_err_net");
        return;
      }
      if (!res.ok || !res.url) {
        const map = { bad: "code_err_bad", off: "code_err_off", expired: "code_err_expired", limit: "code_err_limit", devices: "code_err_devices" };
        $("code-error").textContent = t(map[res.error] || "code_err_generic");
        return;
      }
      const list = Store.playlists();
      const same = editing ? list.find((x) => x.id === editing.id) : list.find((x) => x.type === "m3u" && x.url === res.url);
      const p = {
        id: same ? same.id : Date.now().toString(36),
        name: String(res.name || "").trim() || t("default_playlist_name"),
        type: "m3u",
        url: res.url,
        server: "",
        user: "",
        pass: "",
        epg: same ? same.epg || "" : ""
      };
      $("code-ok").textContent = t("checking");
      $("code-ok").classList.remove("hidden");
      const data = await M3U.load(p, t("no_group"), (n) => t("channel_n", n));
      Store.savePlaylists(same ? list.map((x) => x.id === p.id ? p : x) : [...list, p]);
      Store.saveChannels(p.id, data);
      Epg.forget(p.id);
      editing = null;
      codeBusy = false;
      openGuide(p, data);
    } catch (e) {
      $("code-ok").classList.add("hidden");
      $("code-error").textContent = t("check_fail", errorText(e));
    } finally {
      codeBusy = false;
      $("btn-code-go").disabled = false;
    }
  };
  function ghostOut(id) {
    const el = $(id);
    if (!el || el.classList.contains("hidden")) return;
    const g = el.cloneNode(true);
    g.removeAttribute("id");
    g.querySelectorAll("[id]").forEach((x) => x.removeAttribute("id"));
    g.querySelectorAll("[tabindex]").forEach((x) => x.removeAttribute("tabindex"));
    g.classList.add("ghost");
    g.style.pointerEvents = "none";
    el.parentNode.insertBefore(g, el.nextSibling);
    const sc = el.querySelector(".list");
    if (sc && g.querySelector(".list")) g.querySelector(".list").scrollTop = sc.scrollTop;
    setTimeout(() => {
      if (g.parentNode) g.parentNode.removeChild(g);
    }, 200);
  }
  function pick(title, items, onPick, back, onHover) {
    $("pick-title").textContent = title;
    const box = $("pick-list");
    box.innerHTML = "";
    let focusEl = null;
    items.forEach((it, i) => {
      const el = document.createElement("div");
      el.className = "pick-item focusable" + (it.on ? " on" : "");
      el.tabIndex = 0;
      el.textContent = (it.on ? "✓  " : "") + it.label;
      el.onclick = () => {
        ghostOut("pick");
        $("pick").classList.add("hidden");
        $("pick").classList.remove("center");
        onPick(i);
      };
      if (onHover) el.addEventListener("focus", () => onHover(i));
      box.appendChild(el);
      if (it.on && !focusEl) focusEl = el;
    });
    $("pick").classList.remove("hidden");
    Nav.setScope($("pick"), () => {
      ghostOut("pick");
      $("pick").classList.add("hidden");
      $("pick").classList.remove("center");
      back();
    });
    Nav.focus(focusEl || box.firstChild);
  }
  function doc(title, text, back, buttons) {
    const box = $("doc-btns");
    box.innerHTML = "";
    (buttons || []).forEach(([label, act], i) => {
      const b = document.createElement("button");
      b.className = "btn" + (i === buttons.length - 1 ? " primary" : "");
      b.textContent = label;
      b.onclick = () => {
        $("doc").classList.add("hidden");
        act();
      };
      box.appendChild(b);
    });
    box.classList.toggle("hidden", !box.children.length);
    $("doc-title").textContent = title;
    $("doc-text").textContent = text;
    $("doc-text").scrollTop = 0;
    $("doc").classList.remove("hidden");
    Nav.setScope($("doc"), () => {
      $("doc").classList.add("hidden");
      back();
    }, box.children.length ? (e) => {
      if (e.keyCode !== 38 && e.keyCode !== 40) return false;
      const tx = $("doc-text");
      tx.scrollTop += (e.keyCode === 40 ? 1 : -1) * tx.clientHeight * 0.8;
      return true;
    } : null);
    if (box.lastChild) sayWith(box.lastChild, [title, text]);
    Nav.focus(box.lastChild || $("doc-text"));
  }
  const LANGS = [
    ["en", "English"],
    ["ru", "Русский"],
    ["he", "עברית"],
    ["fr", "Français"],
    ["ar", "العربية"],
    ["it", "Italiano"],
    ["ja", "日本語"],
    ["ko", "한국어"],
    ["zh", "中文"],
    ["uk", "Українська"],
    ["bg", "Български"],
    ["cs", "Čeština"],
    ["pl", "Polski"],
    ["kk", "Қазақша"],
    ["uz", "Oʻzbekcha"]
  ];
  const VERSION = '1.51';
  const DESK = window.lupoDesktop || null;
  if (DESK && DESK.onPip) {
    const inPip = () => document.documentElement.classList.contains("pip");
    DESK.onPip((on) => {
      document.documentElement.classList.toggle("pip", on);
      try {
        window.dispatchEvent(new Event("resize"));
      } catch (e) {
      }
    });
    const eat = (ev) => {
      ev.stopImmediatePropagation();
      ev.preventDefault();
    };
    ["mousedown", "mouseup", "dblclick", "contextmenu", "wheel", "keyup", "keypress"].forEach((n) => window.addEventListener(n, (ev) => {
      if (inPip()) eat(ev);
    }, { capture: true, passive: false }));
    ["click", "keydown"].forEach((n) => window.addEventListener(n, (ev) => {
      if (inPip()) {
        eat(ev);
        if (!ev.repeat) DESK.pip();
      }
    }, true));
  }
  const SHOWN_VERSION = DESK && DESK.version ? DESK.version : VERSION;
  const SUPPORT_EMAIL = "support@lupoplayer.com";
  (function flexGap() {
    try {
      const d = document.createElement("div");
      d.style.cssText = "display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden";
      d.appendChild(document.createElement("div"));
      d.appendChild(document.createElement("div"));
      document.body.appendChild(d);
      if (d.scrollHeight !== 1) document.documentElement.classList.add("no-gap");
      d.remove();
    } catch (e) {
    }
  })();
  (function fitScreen() {
    const k = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    if (k > 0 && Math.abs(k - 1) > 0.02) {
      const b = document.body.style;
      b.width = "1920px";
      b.height = "1080px";
      b.transformOrigin = "0 0";
      b.transform = "scale(" + k + ")";
    }
  })();
  function langLabel(c) {
    const l = LANGS.find((x) => x[0] === c);
    return l ? l[1] : c;
  }
  function noColon(s) {
    return s.replace(/[:：]\s*$/, "");
  }
  let settingsBack = null;
  function openSettings(focusIdx, back) {
    if (back) settingsBack = back;
    show("settings");
    const box = $("settings-list");
    box.innerHTML = "";
    const again = (k) => () => openSettings(k);
    const audioName = Store.audio() ? langLabel(Store.audio()) : t("audio_auto");
    const subName = Store.subs() ? langLabel(Store.subs()) : t("off");
    const tr = [t("tr_none"), t("tr_light"), t("tr_medium"), t("tr_strong")];
    const buf = { small: t("buffer_small"), medium: t("buffer_medium"), large: t("buffer_large") };
    const secs = [3, 5, 8, 10, 15];
    const rows = [
      ["pl", t("add_playlist"), t("st_playlists_value", Store.playlists().length), () => openPlaylists(null, again("pl"))],
      ["epg", t("st_epg"), t("st_playlists_value", Store.playlists().length), () => epgSettings(again("epg"))],
      // 12.12 (Марк): «Обновление ПО» — сразу после «Телепрограммы»
      ["update", t("st_check_update"), t("settings_version", SHOWN_VERSION), () => checkUpdate(again("update"))],
      ["lang", t("st_language"), t("st_language_value", langLabel(LANG), audioName, subName), () => pick(t("st_language"), [
        { label: t("set_language", langLabel(LANG)) },
        { label: t("set_audio", audioName) },
        { label: t("set_subtitles", subName) }
      ], (i) => {
        if (i === 0) pick(
          t("choose_language"),
          LANGS.map((l) => ({ label: l[1], on: l[0] === LANG })),
          (j) => {
            Store.saveLang(LANGS[j][0]);
            location.reload();
          },
          again("lang")
        );
        else if (i === 1) pick(
          noColon(t("set_audio", "")),
          [{ label: t("audio_auto"), on: !Store.audio() }, ...LANGS.map((l) => ({ label: l[1], on: l[0] === Store.audio() }))],
          (j) => {
            Store.saveAudio(j ? LANGS[j - 1][0] : null);
            openSettings("lang");
          },
          again("lang")
        );
        else pick(
          t("choose_subtitles"),
          [{ label: t("subs_off"), on: !Store.subs() }, ...LANGS.map((l) => ({ label: l[1], on: l[0] === Store.subs() }))],
          (j) => {
            Store.saveSubs(j ? LANGS[j - 1][0] : null);
            openSettings("lang");
          },
          again("lang")
        );
      }, again("lang"))],
      ["view", t("st_channel_view"), t(Store.view() === "tiles" ? "view_tiles" : "view_rows"), () => {
        Store.saveView(Store.view() === "tiles" ? "rows" : "tiles");
        openSettings("view");
      }],
      ["clock", t("st_clock"), clockValue(), () => chooseClock(again("clock"))],
      ["bar", t("st_overlay_time"), t("seconds_value", Store.barSec()), () => pick(
        t("st_overlay_time"),
        secs.map((s) => ({ label: t("seconds_value", s), on: s === Store.barSec() })),
        (j) => {
          Store.saveBarSec(secs[j]);
          openSettings("bar");
        },
        again("bar")
      )],
      ["nbanner", t("st_next_banner"), t(Store.nextBanner() ? "on" : "off"), () => {
        Store.saveNextBanner(!Store.nextBanner());
        openSettings("nbanner");
      }],
      ["tr", t("st_transparency"), tr[Store.transp()] || tr[1], () => pick(
        t("st_transparency"),
        tr.map((x, i) => ({ label: x, on: i === Store.transp() })),
        (j) => {
          Store.saveTransp(j);
          applyLook();
          openSettings("tr");
        },
        again("tr")
      )],
      ["buf", t("st_buffer"), buf[Store.buffer()], () => pick(
        t("choose_buffer"),
        Object.keys(buf).map((k) => ({ label: buf[k], on: k === Store.buffer() })),
        (j) => {
          Store.saveBuffer(Object.keys(buf)[j]);
          applyLook();
          openSettings("buf");
        },
        again("buf")
      )],
      // На Samsung громкость выравнивает сам телевизор (Звук → Автогромкость), поэтому строки там нет
      // На Samsung звук выводит сам телевизор — строка объясняет, где включить «Автогромкость»
      // Samsung (Марк, 30.11): выравнивания в программе там нет — строки в настройках тоже нет
      ...Player.native && !Player.lg ? [] : [Player.native ? ["vol", t("st_volume_level"), t("legal_open"), () => doc(t("st_volume_level"), t(Player.lg ? "volume_lg_note" : "volume_tv_note"), again("vol"))] : ["vol", t("st_volume_level"), t(Store.leveler() ? "on" : "off"), () => {
        Store.saveLeveler(!Store.leveler());
        applyLook();
        openSettings("vol");
      }]],
      ["parental", t("st_parental"), t(Store.parental() ? "on" : "off"), () => chooseParental(again("parental"))],
      ["profile", t("st_profile"), profileName(activeProfile()), () => chooseProfile(again("profile"))],
      ["backup", t("set_backup"), t("st_backup_value"), () => pick(
        t("set_backup"),
        [{ label: t("backup_save") }, { label: t("backup_restore") }, { label: t("backup_send") }, { label: t("backup_receive") }],
        // LG не даёт программам доступ к файлам — честно говорим об этом, а не «сохраняем» в никуда
        // 26.12: передача по коду через lupoplayer.com файлов не требует — работает и на LG
        (i) => i === 2 ? sendBackup() : i === 3 ? receiveBackup() : Player.lg ? doc(t("set_backup"), t("backup_tv_none"), again("backup")) : i === 0 ? saveBackup() : restoreBackup(),
        again("backup")
      )],
      // 10.12 (Марк): проверка каналов — здесь, а не на папке
      ["chkf", t("check_folder"), t(chkRunning() ? "check_stop" : "check_folder_value"), () => {
        if (chkRunning()) {
          chkStop();
          toast(t("check_stopped"));
          return openSettings("chkf");
        }
        const fs = chkFolders();
        if (!fs.length) {
          toast(t("check_none"));
          return openSettings("chkf");
        }
        pick(t("check_pick_folder"), fs.map((g) => ({ label: groupLabel(g) })), (j) => {
          const g = fs[j];
          checkGroup(g, pl && pl.id, (bad, warn) => {
            if (screen !== "settings") return;
            let m = "";
            if (!bad.length && !warn.length) m = t("check_all_ok");
            if (bad.length) m += t("check_bad_list") + "\n" + bad.map((c) => "● " + dispName(c)).join("\n");
            if (warn.length) m += (m ? "\n\n" : "") + t("check_warn_list") + "\n" + warn.map((c) => "● " + dispName(c)).join("\n");
            doc(groupLabel(g), m, again("chkf"));
          });
          openSettings("chkf");
        }, again("chkf"));
      }],
      // 12.12 (Марк): «Проверка канала» убрана из настроек — она есть в меню самого канала (удерживать OK), это удобнее
      ["log", t("log_title"), t("st_exo_log_value", Store.log().length), () => {
        const l = Store.log();
        try {
          navigator.storage.estimate().then((u) => {
            $("doc-title").textContent = t("log_title") + "   ·   " + Math.round(u.usage / 1e6) + " / " + Math.round(u.quota / 1e6) + " MB";
          });
        } catch (e) {
        }
        doc(
          t("log_title"),
          l.length ? l.join("\n\n") : t("log_empty"),
          again("log"),
          [[t("exo_log_clear"), () => {
            Store.clearLog();
            toast(t("log_empty"));
            openSettings("log");
          }], [t("ok"), again("log")]]
        );
      }],
      ["features", t("features_title"), t("legal_open"), () => doc(t("features_title"), t("features_text"), again("features"))],
      ["guide", t("guide_title"), t("legal_open"), () => doc(t("guide_title"), t("guide_text"), again("guide"))],
      ["privacy", t("legal_privacy"), t("legal_open"), () => doc(t("legal_privacy"), t("legal_privacy_text") + "\n\n" + t("legal_privacy_extra") + "\n\n" + t("legal_privacy_extra2") + "\n\n" + t("legal_privacy_tv"), again("privacy"))],
      ["terms", t("legal_terms"), t("legal_open"), () => doc(t("legal_terms"), t("legal_terms_text") + "\n\n" + t("legal_terms_extra") + "\n\n" + t("legal_terms_extra2"), again("terms"))],
      ["lic", t("legal_licenses"), t("legal_open"), () => doc(t("legal_licenses"), t("legal_licenses_text") + "\n\n• hls.js — Apache License 2.0.\n• mpegts.js — Apache License 2.0.\n• pako — MIT License.", again("lic"))],
      // Почта поддержки (письма приходят Марку), 3.12
      ["support", t("st_support"), SUPPORT_EMAIL, () => doc(t("st_support"), t("st_support_msg", SUPPORT_EMAIL), again("support"))]
    ];
    if (typeof focusIdx === "string") focusIdx = Math.max(0, rows.findIndex((r) => r[0] === focusIdx));
    rows.forEach(([key, name, value, act]) => {
      const row = document.createElement("div");
      row.className = "row-item focusable";
      row.tabIndex = 0;
      row.innerHTML = '<div class="ri-name"></div><div class="ri-sub"></div>';
      row.querySelector(".ri-name").textContent = noColon(name);
      row.querySelector(".ri-sub").textContent = value;
      row.onclick = act;
      box.appendChild(row);
    });
    Nav.setScope($("scr-settings"), () => (settingsBack || toPlaylists)());
    Nav.focus(box.children[focusIdx || 0]);
  }
  function toPlaylists() {
    openPlaylists(void 0, null);
  }
  $("btn-settings").onclick = () => settingsGuard(() => openSettings(0, toPlaylists), () => openPlaylists());
  let settingsPassed = false;
  function settingsGuard(then, back) {
    if (!Store.parental() || settingsPassed) return then();
    checkPin(() => {
      settingsPassed = true;
      then();
    }, back);
  }
  const WEB_PREFS = ["fav", "audio", "subs", "view", "barSec", "transp", "buffer"];
  const AUTO = "Lupo-Player-autosave.tvpb";
  let autoTimer = null;
  function autoKeys() {
    const out = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith("lupo.") && !/^lupo\.(ch\.|log$|last$)/.test(k) || k === "size") out[k] = localStorage.getItem(k);
    }
    return out;
  }
  async function autosaveNow() {
    clearTimeout(autoTimer);
    if (!Backup.onTv) return;
    try {
      Backup.save(AUTO, await Backup.pack({ app: "lupo-auto", ls: autoKeys() }));
    } catch (e) {
      Store.addLog((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — autosave\n" + (e && (e.message || e.name) || e));
    }
  }
  window.LupoAutosave = () => {
    if (!Backup.onTv) return;
    clearTimeout(autoTimer);
    autoTimer = setTimeout(autosaveNow, 4e3);
  };
  function putAuto(d) {
    Object.keys(d.ls || {}).forEach((k) => {
      try {
        localStorage.setItem(k, d.ls[k]);
      } catch (e) {
      }
    });
  }
  async function autoRestore() {
    if (!Backup.onTv || Store.playlists().length) return false;
    try {
      const d = await Backup.unpack(new TextDecoder().decode(Backup.read("downloads/" + AUTO)));
      if (!d || d.app !== "lupo-auto") return false;
      putAuto(d);
      return true;
    } catch (e) {
      return false;
    }
  }
  const DEVICE_KEYS = /^lupo\.(webEngine|noVariant|noSplit|webReset|tight|playlists|avOpen|noWeb|noTrack|legal|legalAt|pinFails|pinLock|devid)$/;
  function backupKeys() {
    const o = autoKeys();
    Object.keys(o).forEach((k) => {
      if (DEVICE_KEYS.test(k)) delete o[k];
    });
    return o;
  }
  function collectBackup() {
    const web = {};
    const getters = { fav: Store.favorites, audio: Store.audio, subs: Store.subs, view: Store.view, barSec: Store.barSec, transp: Store.transp, buffer: Store.buffer };
    WEB_PREFS.forEach((k) => {
      web[k] = getters[k]();
    });
    return {
      playlists: Store.playlists().filter((p) => !isPersonalUrl(p.url)).map((p) => ({
        id: p.id,
        name: p.name,
        type: p.type,
        url: p.url || "",
        server: p.server || "",
        user: p.user || "",
        pass: p.pass || "",
        epg: p.epg || "",
        vod: false
      })),
      // lupo_all — все настройки Лупо на телевизоре (свои названия, PIN-коды, замки, отключённые плейлисты, часы…);
      // Android-версия эту запись не читает и берёт только плейлисты
      prefs: { lupo_web: web, lupo_all: backupKeys(), lupo_off: Store.playlists().filter((p) => p.off).map((p) => p.id) },
      language: LANG
    };
  }
  async function saveBackup() {
    try {
      const name = Backup.save(Backup.fileName(), await Backup.pack(collectBackup()));
      toast(t("backup_saved", name));
    } catch (e) {
      toast(t("backup_failed"));
      Store.addLog((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — backup\n" + (e && (e.message || e.name) || e));
    }
    openSettings("backup");
  }
  let bkGen = 0;
  async function bkPost(act, body) {
    const ac = new AbortController();
    const tm = setTimeout(() => ac.abort(), 3e4);
    try {
      return await (await fetch("https://lupoplayer.com/bk/" + act, { method: "POST", body, cache: "no-store", signal: ac.signal })).json();
    } catch (e) {
      return null;
    } finally {
      clearTimeout(tm);
    }
  }
  async function sendBackup() {
    const gen = ++bkGen;
    const back = () => {
      bkGen++;
      openSettings("backup");
    };
    doc(t("backup_send"), t("checking"), back, [[t("cancel"), back]]);
    let text = null;
    try {
      text = await Backup.pack(collectBackup());
    } catch (e) {
      Store.addLog((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — backup\n" + (e && (e.message || e.name) || e));
    }
    const r = text && await bkPost("put", text);
    if (gen !== bkGen) return;
    const box = $("doc-text");
    if (!r || !/^\d{8}$/.test(r.code || "")) {
      box.textContent = t(!text ? "backup_failed" : r && r.error === "many" ? "code_err_limit" : "code_err_net");
      return;
    }
    box.textContent = "";
    const code2 = document.createElement("div");
    code2.style.cssText = "text-align:center;font-size:64px;letter-spacing:10px;font-weight:700;direction:ltr;margin:10px 0 24px";
    code2.textContent = r.code.slice(0, 4) + " " + r.code.slice(4);
    box.appendChild(code2);
    const hint = document.createElement("div");
    hint.textContent = t("backup_send_hint", t("set_backup"), t("backup_receive"));
    box.appendChild(hint);
  }
  function receiveBackup() {
    const back = () => {
      bkGen++;
      openSettings("backup");
    };
    inputDialog(t("backup_code_title"), "", "pin", async (v) => {
      const gen = ++bkGen;
      doc(t("backup_receive"), t("checking"), back, [[t("cancel"), back]]);
      const r = /^\d{8}$/.test(v) ? await bkPost("get", v) : { error: "bad" };
      if (gen !== bkGen) return;
      if (!r || !r.data) {
        $("doc-text").textContent = t(!r ? "code_err_net" : r.error === "many" ? "code_err_limit" : "backup_code_bad");
        return;
      }
      $("doc").classList.add("hidden");
      restoreText(String(r.data), true);
    }, back, 8, true);
  }
  function foreignRestore(bytes) {
    const back = () => openSettings("backup");
    const f = Foreign.read(bytes);
    if (!f.playlists.length) {
      doc(t("set_backup"), t(f.encrypted ? "foreign_encrypted" : "foreign_nothing"), back);
      return;
    }
    const favCount = f.favByUrl.size ? [...f.favByUrl.values()].reduce((n, l) => n + l.length, 0) : f.favorites.length;
    $("pick").classList.add("center");
    pick(t("foreign_found_title") + "\n" + t("foreign_found", f.playlists.length, favCount), [{ label: t("foreign_add") }, { label: t("cancel") }], (i) => {
      if (i !== 0) return back();
      const all = Store.playlists();
      let fav = Store.favorites();
      f.playlists.forEach((p) => {
        const src = p._src;
        delete p._src;
        all.push(p);
        const names = f.favByUrl.size ? f.favByUrl.get(src) || [] : f.favorites;
        fav = fav.concat(names.map((n) => p.id + "|" + n).filter((k) => !fav.includes(k)));
      });
      Store.savePlaylists(all);
      Store.saveFavorites(fav);
      toast(t("backup_restored"));
      autosaveNow().then(() => setTimeout(() => location.reload(), 1200));
    }, back);
  }
  function importAndroid(prefs, list) {
    if (!prefs) return;
    const v = (k) => prefs[k] ? prefs[k].v : void 0;
    const arr = (k) => {
      const x = v(k);
      if (Array.isArray(x)) return x;
      try {
        return JSON.parse(x || "[]");
      } catch (e) {
        return [];
      }
    };
    const ids = list.map((p) => p.id);
    let fav = arr("favlist_all");
    if (!fav.length) ids.forEach((id) => arr("favlist_" + id).forEach((n) => fav.push(id + "|" + n)));
    if (fav.length) Store.saveFavorites([...new Set(fav)]);
    const names = {};
    ids.forEach((id) => {
      try {
        const m = JSON.parse(v("names_" + id) || "{}");
        Object.keys(m).forEach((n) => {
          names[id + "|" + n] = m[n];
        });
      } catch (e) {
      }
    });
    if (Object.keys(names).length) Store.saveRenames(names);
    const locked = [];
    ids.forEach((id) => (v("locked_" + id) || []).forEach((n) => locked.push(id + "|" + n)));
    if (locked.length) Store.saveLocked(locked);
    const lg = (v("locked_groups") || []).map((k) => k.replace("", "|"));
    if (lg.length) Store.saveLockedGroups(lg);
    const off = v("disabled_playlists") || [];
    if (off.length) Store.savePlaylists(list.map((p) => Object.assign(p, { off: off.includes(p.id) })));
    if (v("parental") !== void 0) Store.saveParental(!!v("parental"));
    if (["off", "right", "left"].includes(v("clock_pos"))) Store.saveClock(v("clock_pos"));
    if (v("clock_rainbow") !== void 0) Store.saveClockRainbow(!!v("clock_rainbow"));
    if (v("overlay_seconds")) Store.saveBarSec(+v("overlay_seconds"));
    if (v("transparency") !== void 0) Store.saveTransp(Math.max(0, Math.min(3, +v("transparency"))));
    if (v("channel_tiles") !== void 0) Store.saveView(v("channel_tiles") ? "tiles" : "rows");
    if (["small", "medium", "large"].includes(v("buffer"))) Store.saveBuffer(v("buffer"));
    if (v("audio_lang")) Store.saveAudio(v("audio_lang"));
    if (v("sub_lang")) Store.saveSubs(v("sub_lang"));
  }
  async function restoreBackup() {
    let bytes = null;
    if (Backup.onTv) {
      const files = await Backup.find();
      if (!files.length) {
        doc(t("set_backup"), t("backup_not_found"), () => openSettings("backup"));
        return;
      }
      const idx = await new Promise((res) => pick(t("backup_choose_file"), files.map((f) => ({ label: f.replace(/^downloads\//, "") })), res, () => res(-1)));
      if (idx < 0) {
        openSettings("backup");
        return;
      }
      try {
        bytes = Backup.read(files[idx]);
      } catch (e) {
        bytes = null;
      }
    } else bytes = await Backup.pickFile();
    if (!bytes || !bytes.length) {
      openSettings("backup");
      return;
    }
    const text = new TextDecoder().decode(bytes);
    let own = false;
    try {
      own = !!JSON.parse(text.replace(/^[\ufeff\s]+/, "")).data;
    } catch (e) {
    }
    if (!own) return foreignRestore(bytes);
    return restoreText(text);
  }
  async function restoreText(text, byCode) {
    if (!await new Promise((res) => ask(t("backup_replace_q"), t("backup_restore"), () => res(true), () => res(false)))) {
      openSettings("backup");
      return;
    }
    try {
      let pass = "";
      if (Backup.needsPassword(text)) {
        pass = await new Promise((res) => inputDialog(t("backup_password"), "", true, (x) => {
          setTimeout(() => res(x), 0);
        }, () => res(null)));
        if (pass === null) {
          openSettings("backup");
          return;
        }
      }
      const data = await Backup.unpack(text, pass);
      if (data && data.app === "lupo-auto") {
        putAuto(data);
        toast(t("backup_restored"));
        autosaveNow().then(() => setTimeout(() => location.reload(), 1200));
        return;
      }
      const list = (data.playlists || []).map((o) => ({
        id: String(o.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 5)),
        name: o.name || t("default_playlist_name"),
        type: o.type === "xtream" ? "xtream" : "m3u",
        url: o.url || "",
        server: o.server || "",
        user: o.user || "",
        pass: o.pass || "",
        epg: o.epg || ""
      }));
      const mine = byCode ? Store.playlists().filter((p) => isPersonalUrl(p.url) && !list.some((x) => x.id === p.id)) : [];
      const mineFav = Store.favorites().filter((f) => mine.some((p) => f.startsWith(p.id + "|")));
      const all = data.prefs && data.prefs.lupo_all;
      Object.keys(backupKeys()).forEach((k) => {
        if (!/^(size|lupo\.(lang|pin|appPin|parental))$/.test(k)) {
          try {
            localStorage.removeItem(k);
          } catch (e) {
          }
        }
      });
      if (all) putAuto({ ls: all });
      const offIds = data.prefs && data.prefs.lupo_off || [];
      list.forEach((p) => {
        if (offIds.includes(p.id)) p.off = true;
      });
      list.push(...mine);
      Store.savePlaylists(list);
      importAndroid(data.prefs && data.prefs.playlists, list);
      const web = data.prefs && data.prefs.lupo_web;
      if (web) {
        const setters = { fav: Store.saveFavorites, audio: Store.saveAudio, subs: Store.saveSubs, view: Store.saveView, barSec: Store.saveBarSec, transp: Store.saveTransp, buffer: Store.saveBuffer };
        WEB_PREFS.forEach((k) => {
          if (k in web) setters[k](web[k]);
        });
      }
      if (mineFav.length) Store.saveFavorites([...new Set(Store.favorites().concat(mineFav))]);
      const lang = (data.language || "").toLowerCase().split(/[-_,]/)[0].replace("iw", "he");
      if (LANGS.some((l) => l[0] === lang)) Store.saveLang(lang);
      Store.saveLast(null);
      toast(t("backup_restored"));
      autosaveNow().then(() => setTimeout(() => location.reload(), 1200));
    } catch (e) {
      toast(t("backup_failed"));
      Store.addLog((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — restore\n" + (e && (e.message || e.name) || e));
      openSettings("backup");
    }
  }
  const ALL = "all", FAV = "fav", GFAV = "gfav";
  const GLOBAL = (g) => g === GFAV;
  let pl = null, channels = [], group = ALL, shown = [];
  function favKey(c) {
    return (c._pl || pl.id) + "|" + c.name;
  }
  let playingCh = null;
  function setShown(list) {
    shown = list;
    cur = playingCh ? shown.indexOf(playingCh) : -1;
    if (cur < 0 && playingCh) cur = shown.findIndex((c) => c.name === playingCh.name && c.url === playingCh.url);
    if (cur < 0 && playingCh) cur = shown.findIndex((c) => c.name === playingCh.name);
  }
  window.addEventListener("click", (ev) => {
    if (!$("pin-cover").classList.contains("hidden")) return;
    const open = ["pick", "sched", "search", "input", "side"].filter((id) => !$(id).classList.contains("hidden"));
    const tg = ev.target;
    if (pressMenu || window.__lupoLongPress) return;
    if (!open.length || !tg || open.some((id) => $(id).contains(tg) && !(id === "side" && tg === $("side")))) return;
    if (tg.closest && tg.closest("#remcard, #toast")) return;
    ev.stopImmediatePropagation();
    ev.preventDefault();
    const e = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Escape" });
    try {
      Object.defineProperty(e, "keyCode", { get: () => 27 });
      Object.defineProperty(e, "which", { get: () => 27 });
    } catch (x) {
    }
    (document.activeElement || document).dispatchEvent(e);
  }, true);
  function isFav(c) {
    return Store.favorites().includes(favKey(c));
  }
  const ADULT = /18\+|\+18|xxx|adult|porn|erotic|eroti[ck]|playboy|brazzers|hustler|penthouse|dorcel|redlight|private\s?tv|эрот|порно|для взрослых|ночной клуб 18|eromania|extasy|o-la-la|ола-ла/i;
  function isAdultName(n) {
    return ADULT.test(n || "");
  }
  function noAdult(list) {
    return Store.parental() ? (list || []).filter((c) => !isAdultName(c.group) && !isAdultName(c.name)) : list || [];
  }
  function groupKey(g, pid) {
    return (pid || (pl ? pl.id : "")) + "|" + g;
  }
  function isAdultFolder(g) {
    return g !== FAV && g !== ALL && g !== GFAV && !!Store.pin() && isAdultName(g);
  }
  function isGroupLocked(g, pid) {
    return g !== FAV && g !== ALL && g !== GFAV && (Store.lockedGroups().includes(groupKey(g, pid)) || isAdultFolder(g));
  }
  const OPEN_MS = 10 * 60 * 1e3;
  function timedSet() {
    const m = /* @__PURE__ */ new Map();
    return {
      add(k) {
        m.set(k, Date.now());
      },
      has(k) {
        const at = m.get(k);
        if (at === void 0) return false;
        if (Date.now() - at < OPEN_MS) return true;
        m.delete(k);
        return false;
      },
      delete(k) {
        m.delete(k);
      },
      clear() {
        m.clear();
      }
    };
  }
  const unlockedGroups = timedSet();
  function relockFolders() {
    unlockedGroups.clear();
  }
  function openLockedGroup(g, pid, then, back) {
    if (!isGroupLocked(g, pid)) {
      relockFolders();
      return then();
    }
    if (unlockedGroups.has(groupKey(g, pid))) return then();
    checkPin(() => {
      unlockedGroups.add(groupKey(g, pid));
      then();
    }, back);
  }
  function groupMenu(g, pid, back) {
    const items = [], acts = [];
    if (!(g === FAV || g === ALL || g === GFAV || isAdultFolder(g))) {
      const k = groupKey(g, pid);
      const on = isGroupLocked(g, pid);
      items.push({ label: t(on ? "unlock_group" : "lock_group") });
      acts.push(() => {
        if (on) checkPin(() => {
          Store.saveLockedGroups(Store.lockedGroups().filter((x) => x !== k));
          toast(t("group_unlocked"));
          back();
        }, back);
        else ensurePin(() => {
          Store.saveLockedGroups([...Store.lockedGroups(), k]);
          toast(t("group_locked_on"));
          back();
        }, back);
      });
    }
    if (!items.length) return back();
    pick(groupLabel(g), items, (i) => acts[i](), back);
  }
  const CHK = /* @__PURE__ */ new Map();
  let chkRun = 0;
  function markChk(el, c) {
    el.dataset.ck = favKey(c);
    const v = CHK.get(el.dataset.ck);
    if (v) el.dataset.chk = v;
    else delete el.dataset.chk;
  }
  function chkPaint(k) {
    document.querySelectorAll("[data-ck]").forEach((el) => {
      if (el.dataset.ck === k) {
        const v = CHK.get(k);
        if (v) el.dataset.chk = v;
        else delete el.dataset.chk;
      }
    });
  }
  function xget(url, ms, head, bin) {
    return new Promise((res) => {
      let done = false;
      const x = new XMLHttpRequest();
      const end = (r) => {
        if (done) return;
        done = true;
        clearTimeout(tm);
        try {
          if (head) x.abort();
        } catch (e) {
        }
        res(r);
      };
      const tm = setTimeout(() => {
        try {
          x.abort();
        } catch (e) {
        }
        end({ st: 0, to: true });
      }, ms);
      try {
        x.open("GET", url, true);
      } catch (e) {
        end({ st: 0 });
        return;
      }
      if (bin) try {
        x.responseType = "arraybuffer";
      } catch (e) {
      }
      x.onreadystatechange = () => {
        if (x.readyState === 2 && head) end({ st: x.status, ct: x.getResponseHeader("content-type") || "", url: x.responseURL || url });
        else if (x.readyState === 4) end({ st: x.status, ct: x.getResponseHeader("content-type") || "", url: x.responseURL || url, text: head || bin ? "" : x.responseText });
      };
      x.onerror = () => end({ st: 0 });
      try {
        x.send();
      } catch (e) {
        end({ st: 0 });
      }
    });
  }
  async function probeChannel(url) {
    url = String(url || "").split("|")[0];
    if (OkLive.embedQuery(url)) return "ok";
    if (OkLive.viaProxy(url)) url = OkLive.proxyUrl(url);
    if (!/^https?:\/\//i.test(url)) return "bad";
    const t0 = Date.now();
    const hls = /\.m3u8?(\?|$)/i.test(url) || /m3u/i.test(url);
    const left = () => Math.max(1e3, 35e3 - (Date.now() - t0));
    const dead = (x) => x.to ? "warn" : "bad";
    let r = await xget(url, Math.min(2e4, left()), !hls);
    if (!(r.st >= 200 && r.st < 400)) return dead(r);
    if (!hls) {
      if (!/mpegurl/i.test(r.ct)) return Date.now() - t0 > 6e3 ? "warn" : "ok";
      r = await xget(url, Math.min(2e4, left()), false);
      if (!(r.st >= 200 && r.st < 400)) return dead(r);
    }
    let txt = r.text || "", base = r.url || url;
    if (txt.indexOf("#EXTM3U") < 0) return /video|mp2t|octet/i.test(r.ct) ? "ok" : "bad";
    if (txt.indexOf("#EXTINF") < 0) {
      const v = (txt.match(/^[^#\s].*$/m) || [])[0];
      if (!v) return "bad";
      r = await xget(new URL(v.trim(), base).href, Math.min(2e4, left()), false);
      if (!(r.st >= 200 && r.st < 400)) return dead(r);
      txt = r.text || "";
      base = r.url || base;
    }
    const segs = txt.split("\n").map((l) => l.trim()).filter((l) => l && l[0] !== "#");
    if (!segs.length) return "bad";
    const durs = (txt.match(/#EXTINF:([\d.]+)/g) || []).map((x) => parseFloat(x.slice(8)) || 0);
    const segDur = durs[durs.length - 1] || 6;
    const ts = Date.now();
    const sr = await xget(new URL(segs[segs.length - 1], base).href, Math.min(Math.max(8e3, segDur * 2e3), left()), false, true);
    if (!(sr.st >= 200 && sr.st < 400)) return sr.to ? "warn" : "bad";
    const slow = (Date.now() - ts) / 1e3 / segDur;
    if (slow > 0.8) return "warn";
    const win = durs.reduce((a, b) => a + b, 0);
    if (txt.indexOf("#EXT-X-ENDLIST") < 0 && win < 20) return "warn";
    if (Date.now() - t0 > 6e3) return "warn";
    return "ok";
  }
  function groupChannels(g, pid) {
    if (g === FAV || g === GFAV) return g === GFAV ? allFavorites() : channels.filter((c) => isFav(c));
    const other = pid && pl && pid !== pl.id;
    const list = other ? ((Store.channels(pid) || {}).channels || []).map((c) => Object.assign({ _pl: pid }, c)) : channels;
    return list.filter((c) => c.group === g);
  }
  let chkBarTm = 0;
  function chkBar(name, done, total, n, fin) {
    let el = document.getElementById("chkbar");
    if (!el) {
      el = document.createElement("div");
      el.id = "chkbar";
      document.body.appendChild(el);
    }
    el.textContent = "";
    const line = (txt, cls) => {
      const d = document.createElement("div");
      if (cls) d.className = cls;
      d.textContent = txt;
      el.appendChild(d);
    };
    line((fin ? "✓ " : "⟳ ") + t("check_channels") + ": " + name);
    line(done + " / " + total);
    line("● " + n.ok + "   ● " + n.warn + "   ● " + n.bad, "chk-n");
    const sp = el.querySelector(".chk-n");
    sp.innerHTML = '<span style="color:#3c3">● ' + n.ok + '</span>   <span style="color:#fb3">● ' + n.warn + '</span>   <span style="color:#f44">● ' + n.bad + "</span>";
    el.style.display = "block";
    clearTimeout(chkBarTm);
    if (fin) chkBarTm = setTimeout(() => {
      el.style.display = "none";
    }, 15e3);
  }
  let chkActive = 0;
  function chkRunning() {
    return chkActive !== 0 && chkActive === chkRun;
  }
  function chkStop() {
    chkRun++;
    chkActive = 0;
    CHK.forEach((v, k) => {
      if (v === "run") {
        CHK.delete(k);
        chkPaint(k);
      }
    });
    clearTimeout(chkBarTm);
    const el = document.getElementById("chkbar");
    if (el) el.style.display = "none";
  }
  function chkFolders() {
    return groupsOf(channels).filter((g) => g !== ALL && !isGroupLocked(g, pl && pl.id) && !(Store.parental() && isAdultName(g)) && groupChannels(g).some((c) => c.url));
  }
  async function checkGroup(g, pid, onDone) {
    const list = groupChannels(g, pid).filter((c) => c.url);
    if (!list.length) return;
    const run = ++chkRun;
    chkActive = run;
    list.forEach((c) => {
      CHK.set(favKey(c), "run");
      chkPaint(favKey(c));
    });
    const n = { ok: 0, warn: 0, bad: 0 };
    chkBar(groupLabel(g), 0, list.length, n);
    let i = 0;
    const worker = async () => {
      while (i < list.length && run === chkRun) {
        const c = list[i++], k = favKey(c);
        let v = "bad";
        try {
          v = await probeChannel(c.url);
        } catch (e) {
        }
        if (run !== chkRun) return;
        CHK.set(k, v);
        n[v]++;
        chkPaint(k);
        chkBar(groupLabel(g), n.ok + n.warn + n.bad, list.length, n);
      }
    };
    await Promise.all([worker(), worker()]);
    if (run === chkRun) {
      chkActive = 0;
      toast(t("check_done", n.ok, n.warn, n.bad));
      chkBar(groupLabel(g), list.length, list.length, n, true);
      if (onDone) onDone(list.filter((c) => CHK.get(favKey(c)) === "bad"), list.filter((c) => CHK.get(favKey(c)) === "warn"));
    }
  }
  function groupsOf(list) {
    return [FAV, ALL, ...new Set(list.map((c) => c.group))];
  }
  function groupLabel(g) {
    return g === ALL ? t("group_all") : g === FAV ? t("group_fav") : g === GFAV ? t("group_fav") + " · " + t("all_playlists") : g;
  }
  let gfavCache = null;
  function allFavorites() {
    const f = Store.favorites();
    const want = new Set(f);
    const byKey = /* @__PURE__ */ new Map();
    Store.playlists().filter((p) => !p.off).forEach((p) => {
      const mine = p.id === (pl && pl.id);
      const d = mine ? { channels } : Store.channels(p.id);
      (d && d.channels || []).forEach((c) => {
        const k = p.id + "|" + c.name;
        if (!want.has(k) || byKey.has(k)) return;
        if (Store.parental() && (isAdultName(c.group) || isAdultName(c.name))) return;
        byKey.set(k, mine ? c : Object.assign({ _pl: p.id }, c));
      });
    });
    const out = f.map((k) => byKey.get(k)).filter(Boolean);
    new Set(out.map((c) => c._pl).filter(Boolean)).forEach((pid) => {
      const d = Store.channels(pid);
      if (d) Epg.ensure(pid, d.epg || [], d.channels);
    });
    return out;
  }
  let nameMap = null, nameMapOf = null;
  function byName(list) {
    if (nameMapOf !== list) {
      nameMap = /* @__PURE__ */ new Map();
      list.forEach((c) => {
        if (!nameMap.has(c.name)) nameMap.set(c.name, c);
      });
      nameMapOf = list;
    }
    return nameMap;
  }
  function inGroup(g) {
    if (g === GFAV) return gfavCache = allFavorites();
    if (g === ALL) return channels;
    if (g === FAV) {
      const pre = pl.id + "|", m = byName(channels);
      return Store.favorites().filter((k) => k.startsWith(pre)).map((k) => m.get(k.slice(pre.length))).filter(Boolean);
    }
    return channels.filter((c) => c.group === g);
  }
  function logoEl(c) {
    const box = document.createElement("div");
    box.className = "ch-logo";
    if (c.logo) {
      const img = document.createElement("img");
      img.src = c.logo;
      img.onerror = () => {
        img.remove();
        box.textContent = (c.name || "?").slice(0, 1);
      };
      box.appendChild(img);
    } else box.textContent = (c.name || "?").slice(0, 1);
    return box;
  }
  function dispName(c) {
    return c && Store.renames()[favKey(c)] || (c ? c.name : "");
  }
  function chName(c) {
    return (isFav(c) ? "★ " : "") + (isLocked(c) ? "🔒 " : "") + dispName(c);
  }
  function groupName(g, pid) {
    return (isGroupLocked(g, pid) ? "🔒 " : "") + groupLabel(g);
  }
  function isLocked(c) {
    return Store.locked().includes(favKey(c));
  }
  function channelRow(c, i) {
    const el = document.createElement("div");
    el.className = "ch focusable";
    el.tabIndex = 0;
    const num = document.createElement("div");
    num.className = "ch-num";
    num.textContent = i + 1;
    const name = document.createElement("div");
    name.className = "ch-name";
    name.textContent = chName(c);
    markChk(name, c);
    const text = document.createElement("div");
    text.className = "ch-text";
    const prog = document.createElement("div");
    prog.className = "ch-prog";
    text.append(name, prog);
    fillProg(prog, c);
    el.append(num, logoEl(c), text);
    return el;
  }
  function fillProg(box, c) {
    const n = Epg.now(c);
    box.innerHTML = "";
    if (!n) return;
    const s = document.createElement("span");
    s.textContent = n.cur.t;
    const bar = document.createElement("i");
    bar.style.width = Math.round(100 * (Date.now() - n.cur.s) / (n.cur.e - n.cur.s)) + "%";
    const line = document.createElement("b");
    line.appendChild(bar);
    box.append(s, line);
  }
  function refreshProgs() {
    if (!$("side").classList.contains("hidden")) [...$("side-list").children].forEach((el) => {
      const p = el.querySelector(".ch-prog"), c = sideShown[el._i];
      if (p && c) fillProg(p, c);
    });
    if (!$("bar").classList.contains("hidden") && cur >= 0) fillBar();
    if (!$("guide").classList.contains("hidden")) renderGuide();
  }
  let progsTimer = null;
  Epg.onChange(() => {
    if (!progsTimer) progsTimer = setTimeout(() => {
      progsTimer = null;
      refreshProgs();
    }, 2e3);
  });
  setInterval(refreshProgs, 6e4);
  async function loadPlaylist(p, data) {
    pl = p;
    data = data || Store.channels(p.id);
    if (data) setChannels(data);
    else {
      channels = [];
      shown = [];
    }
    if (plLoading.has(p.id)) return;
    plLoading.add(p.id);
    try {
      const fresh = await M3U.load(p, t("no_group"), (n) => t("channel_n", n));
      Store.saveChannels(p.id, fresh);
      plFreshAt = Date.now();
      if (!pl || pl.id !== p.id) return;
      if (!data && !channels.length) {
        setChannels(fresh);
        const li = lastIndex();
        if (wantAuto && li >= 0 && screen === "player" && !needsPin(shown[li])) {
          wantAuto = false;
          play(li);
        } else if (!$("guide").classList.contains("hidden")) {
          gi = Math.max(0, li);
          renderGuide();
          if (!crashHold && (jumped ? !Player.isPlaying() : cur < 0 || !Player.isPlaying())) previewInGuide(gi);
        }
      } else {
        channels = noAdult(fresh.channels);
        keepGroup();
        setShown(inGroup(group));
        Epg.open(pl.id, fresh.epg || [], channels);
      }
    } catch (e) {
      if (!data && pl && pl.id === p.id) toast(t("load_error", errorText(e)).split("\n")[0]);
      Store.addLog((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — " + p.name + "\n" + errorText(e));
    } finally {
      plLoading.delete(p.id);
    }
  }
  const plLoading = /* @__PURE__ */ new Set();
  async function staleRefresh(p) {
    if (plLoading.has(p.id)) return;
    plLoading.add(p.id);
    plFreshAt = Date.now();
    try {
      const fresh = await M3U.load(p, t("no_group"), (n) => t("channel_n", n));
      Store.saveChannels(p.id, fresh);
      if (!pl || pl.id !== p.id) return;
      channels = noAdult(fresh.channels);
      keepGroup();
      setShown(inGroup(group));
      Epg.open(pl.id, fresh.epg || [], channels);
    } catch (e) {
    } finally {
      plLoading.delete(p.id);
    }
  }
  let plFreshAt = Date.now();
  let wantAuto = false;
  let crashHold = false;
  function lastIndex() {
    const last = Store.last();
    if (!last || !pl || last.pl !== pl.id || !last.name) return -1;
    let i = shown.findIndex((c) => c.name === last.name && (!last.url || c.url === last.url));
    if (i < 0) i = shown.findIndex((c) => c.name === last.name);
    return i;
  }
  function keepGroup() {
    if (group === ALL || group === GFAV || group === FAV) return;
    if (!groupsOf(channels).includes(group)) group = ALL;
  }
  function setChannels(data) {
    channels = noAdult(data.channels);
    Epg.open(pl.id, data.epg || [], channels);
    const last = Store.last();
    if (wantGroup && wantGroup.pl === pl.id) {
      group = wantGroup.g === GFAV || wantGroup.g === FAV || wantGroup.g === ALL || groupsOf(channels).includes(wantGroup.g) ? wantGroup.g : ALL;
      wantGroup = null;
      if (group === FAV && !inGroup(FAV).length) group = ALL;
      setShown(inGroup(group));
      return;
    }
    group = last && last.pl === pl.id && (last.group === GFAV || groupsOf(channels).includes(last.group)) ? last.group : ALL;
    if (last && last.pl === pl.id && last.name && group !== ALL && !inGroup(group).some((c) => c.name === last.name)) group = ALL;
    if (group === FAV && !inGroup(FAV).length) group = ALL;
    if (isGroupLocked(group) && !unlockedGroups.has(groupKey(group))) group = ALL;
    setShown(inGroup(group));
  }
  const VIDEO_RECT = { x: 40, y: 30, w: 720, h: 405 };
  const ROWS = 7, WIN_MIN = 150, HALF = 30 * 6e4;
  let gi = 0, gt = Date.now(), winStart = 0;
  function floorHalf(ms) {
    return Math.floor(ms / HALF) * HALF;
  }
  function openGuide(p, data, autoplay) {
    if (!p) return openPlaylists(void 0, null);
    show("player");
    const fresh = !pl || pl.id !== p.id || data || !channels.length;
    if (fresh) loadPlaylist(p, data);
    if (fresh && pl && pl.id !== p.id) {
      if (!jumped) {
        cancelPending();
        Player.stop();
      }
      cur = -1;
    }
    const lastIdx = lastIndex();
    if (autoplay && lastIdx >= 0 && !needsPin(shown[lastIdx])) {
      play(lastIdx);
      return;
    }
    wantAuto = !!autoplay && !channels.length;
    if (playingCh && cur < 0 && !jumped) {
      const g = groupsOf(channels).find((x) => x !== FAV && x !== ALL && x === playingCh.group);
      if (g && !GLOBAL(group)) {
        group = g;
        setShown(inGroup(g));
      }
    }
    gi = cur >= 0 ? cur : Math.max(0, lastIdx);
    gt = Date.now();
    winStart = floorHalf(Date.now()) - HALF;
    closeSide();
    $("bar").classList.add("hidden");
    $("guide").classList.remove("hidden");
    Radio.visible(false);
    $("drawer").classList.add("hidden");
    Player.setRect(VIDEO_RECT);
    renderGuide();
    guideScope();
    if (!crashHold && (jumped ? !Player.isPlaying() : cur < 0 || !Player.isPlaying()) && shown.length) previewInGuide(gi);
  }
  function closeGuide() {
    Radio.visible(true);
    $("guide").classList.add("hidden");
    $("drawer").classList.add("hidden");
    Player.setRect(null);
  }
  function guideScope() {
    if (Store.view() === "tiles") {
      Nav.setScope($("g-tiles"), guideBack, tileKeys);
      if (!$("g-tiles").contains(document.activeElement)) Nav.focus(tileEl(gi));
    } else {
      Nav.setScope($("guide"), guideBack, guideKeys);
      saidGuide = "";
      sayGuide();
    }
  }
  let saidGuide = "";
  function sayGuide() {
    const c = shown[gi], p = focusedProg();
    if (!c) return;
    const parts = [dispName(c), p ? p.t : t("no_epg"), p && hm(p.s) + " – " + hm(p.e)], key = parts.join("|");
    if (key === saidGuide) return;
    saidGuide = key;
    say(parts);
  }
  function guideBack() {
    openDrawer();
  }
  function renderGuide() {
    const tiles = Store.view() === "tiles";
    $("guide").classList.toggle("tiles", tiles);
    $("guide").classList.toggle("playing", (cur >= 0 || !!playingCh) && Player.isPlaying());
    $("g-group").textContent = (pl ? pl.name + " · " : "") + groupLabel(group);
    if (tiles) return renderTiles();
    const rows = $("g-rows");
    rows.innerHTML = "";
    const line = $("g-times");
    line.innerHTML = "";
    if (!shown.length) {
      rows.textContent = t("panel_empty");
      fillInfo(null, null);
      return;
    }
    gi = Math.max(0, Math.min(gi, shown.length - 1));
    const width = rows.clientWidth - 360;
    const px = width / WIN_MIN;
    for (let m = 0; m <= WIN_MIN; m += 30) {
      const s = document.createElement("span");
      s.style.left = m * px + "px";
      s.textContent = hm(winStart + m * 6e4);
      if (m < WIN_MIN) line.appendChild(s);
    }
    const winEnd = winStart + WIN_MIN * 6e4;
    const top = Math.max(0, Math.min(gi - 3, shown.length - ROWS));
    let focused = null;
    for (let r = top; r < Math.min(shown.length, top + ROWS); r++) {
      const c = shown[r];
      const row = document.createElement("div");
      row.className = "g-row" + (r === cur ? " cur" : "");
      const ch = document.createElement("div");
      ch.className = "g-ch";
      const num = document.createElement("div");
      num.className = "ch-num";
      num.textContent = r + 1;
      const name = document.createElement("div");
      name.className = "ch-name";
      name.textContent = chName(c);
      markChk(name, c);
      ch.append(num, logoEl(c), name);
      ch.dataset.r = r;
      const lineEl = document.createElement("div");
      lineEl.className = "g-line";
      const progs = Epg.list(c).filter((p) => p.e > winStart && p.s < winEnd);
      if (!progs.length) {
        const cell = document.createElement("div");
        cell.className = "g-p";
        cell.style.left = "0";
        cell.style.width = "100%";
        cell.innerHTML = "<b></b>";
        cell.firstChild.textContent = t("no_epg");
        cell.dataset.r = r;
        if (r === gi) {
          cell.classList.add("focus");
          focused = { c, p: null };
        }
        lineEl.appendChild(cell);
      }
      if (progs.length) {
        const gaps = [];
        let pos = winStart;
        progs.forEach((p) => {
          if (p.s - pos > 6e4) gaps.push([pos, p.s]);
          pos = Math.max(pos, p.e);
        });
        if (winEnd - pos > 6e4) gaps.push([pos, winEnd]);
        gaps.forEach(([s, e]) => {
          const cell = document.createElement("div");
          cell.className = "g-p";
          cell.style.left = (s - winStart) / 6e4 * px + "px";
          cell.style.width = Math.max(4, (e - s) / 6e4 * px) + "px";
          cell.innerHTML = "<b></b>";
          cell.firstChild.textContent = t("no_epg");
          cell.dataset.r = r;
          cell.dataset.s = s;
          if (r === gi && s <= gt && e > gt) {
            cell.classList.add("focus");
            focused = { c, p: null };
          }
          lineEl.appendChild(cell);
        });
      }
      progs.forEach((p) => {
        const cell = document.createElement("div");
        cell.className = "g-p" + (p.s <= Date.now() && p.e > Date.now() ? " live" : "");
        const l = Math.max(0, (p.s - winStart) / 6e4 * px);
        const rr = Math.min(width, (p.e - winStart) / 6e4 * px);
        cell.style.left = l + "px";
        cell.style.width = Math.max(4, rr - l) + "px";
        cell.innerHTML = "<b></b><span></span>";
        const bell = p.s > Date.now() && remHas(c, p);
        cell.firstChild.textContent = (bell ? "🔔 " : "") + p.t;
        if (bell) cell.style.color = "#ffc04d";
        cell.dataset.r = r;
        cell.dataset.s = p.s;
        cell.lastChild.textContent = hm(p.s) + "–" + hm(p.e);
        if (r === gi && p.s <= gt && p.e > gt) {
          cell.classList.add("focus");
          focused = { c, p };
        }
        lineEl.appendChild(cell);
      });
      if (r === gi && !focused && progs.length) {
        const first = lineEl.querySelector(".g-p");
        first.classList.add("focus");
        focused = { c, p: progs[0] };
        gt = Math.max(progs[0].s, winStart);
      }
      if (Date.now() > winStart && Date.now() < winEnd) {
        const now = document.createElement("div");
        now.className = "g-now";
        now.style.left = (Date.now() - winStart) / 6e4 * px + "px";
        lineEl.appendChild(now);
      }
      row.append(ch, lineEl);
      rows.appendChild(row);
    }
    fillInfo(focused && focused.c, focused && focused.p);
    if (Nav.scope() === $("guide")) sayGuide();
  }
  window.addEventListener("click", (ev) => {
    const el = ev.target && ev.target.closest ? ev.target.closest("#g-rows [data-r]") : null;
    if (!el || $("guide").classList.contains("hidden")) return;
    if (window.__lupoLongPress) {
      window.__lupoLongPress = false;
      ev.stopPropagation();
      return;
    }
    ev.stopPropagation();
    gi = +el.dataset.r;
    gt = el.dataset.s ? Math.max(+el.dataset.s, winStart) + 1 : Date.now();
    renderGuide();
    playFromGuide(gi);
  }, true);
  function fillInfo(c, p) {
    $("g-chan").textContent = c ? shown.indexOf(c) + 1 + "  " + dispName(c) : "";
    $("g-title").textContent = p ? p.t : c ? t("no_epg") : "";
    $("g-time").textContent = p ? hm(p.s) + "–" + hm(p.e) + "   " + new Date(p.s).toLocaleDateString(LANG, { weekday: "long", day: "numeric", month: "long" }) : "";
    $("g-desc").textContent = p ? p.d || t("info_no_desc") : "";
  }
  function focusedProg() {
    const c = shown[gi];
    return c ? Epg.list(c).find((p) => p.s <= gt && p.e > gt) : null;
  }
  function focusedCell() {
    const p = focusedProg();
    if (p || !shown[gi]) return p;
    const list = Epg.list(shown[gi]);
    if (!list.length) return null;
    let s = -Infinity, e = Infinity;
    list.forEach((x) => {
      if (x.e <= gt) s = Math.max(s, x.e);
      if (x.s > gt) e = Math.min(e, x.s);
    });
    return { s, e };
  }
  function guideKeys(e) {
    const k = e.keyCode;
    if (digitKey(e)) return true;
    if (k === 13) return holdOk(e, () => playFromGuide(gi), () => shown[gi] && chMenu(shown[gi], () => {
      guideScope();
      renderGuide();
    }));
    if (k === 38 || k === 40) {
      if (shown.length) gi = (gi + (k === 40 ? 1 : -1) + shown.length) % shown.length;
      renderGuide();
      return true;
    }
    if (k === 427 || k === 428 || k === 33 || k === 34) {
      gi = Math.max(0, Math.min(shown.length - 1, gi + (k === 428 || k === 34 ? ROWS : -ROWS)));
      renderGuide();
      return true;
    }
    if (k === 39) {
      const p = focusedCell();
      if (!p || !isFinite(p.e)) return true;
      gt = p.e + 1;
      while (gt >= winStart + (WIN_MIN - 30) * 6e4) winStart += HALF;
      renderGuide();
      return true;
    }
    if (k === 37) {
      const p = focusedCell();
      const floor = Catchup.has(shown[gi]) ? floorHalf(Date.now() - Catchup.days(shown[gi]) * 864e5) : floorHalf(Date.now()) - HALF;
      if (!p || p.s <= winStart) {
        if (winStart > floor) {
          winStart -= HALF;
          gt = Math.max(winStart, (p && isFinite(p.s) ? p.s : gt) - 1);
          renderGuide();
        } else openDrawer();
        return true;
      }
      gt = p.s - 1;
      renderGuide();
      return true;
    }
    if (k === 70 || k === 404 || k === 405) {
      toggleFav(shown[gi]);
      renderGuide();
      return true;
    }
    if (GUIDE_KEYS.includes(k) && shown[gi]) {
      openSchedule(shown[gi], guideScope);
      return true;
    }
    return false;
  }
  function previewInGuide(i) {
    const c = shown[i];
    if (!c || needsPin(c)) return;
    if (c !== playingCh) {
      reconnects = [];
      clearTimeout(stallTimer);
    }
    if (i !== cur) prev = cur;
    cur = i;
    jumped = false;
    playingCh = c;
    notePlay(c);
    arch = null;
    if (Radio.looks(c)) {
      Radio.show(c, dispName(c));
      Radio.visible(false);
    } else Radio.hide();
    startChannel(c, c.url);
    armRetry(c, c.url);
    Store.saveLast({ pl: pl.id, group, name: c.name, url: c.url });
  }
  function playFromGuide(i) {
    const p = focusedProg();
    if (p && p.e <= Date.now()) {
      playArchive(i, p);
      return;
    }
    if (p && p.s > Date.now()) {
      if (shown[i]) {
        remToggle(shown[i], p);
        renderGuide();
      }
      return;
    }
    if (!shown[i]) return;
    if (i === cur && Player.isPlaying() && !arch) {
      closeGuide();
      playerScope();
      showBar();
      return;
    }
    play(i);
  }
  function renderTiles() {
    const box = $("g-tiles");
    gi = Math.max(0, Math.min(gi, shown.length - 1));
    if (gi < tileFrom + 12 || gi >= tileFrom + TILE_WIN - 12 || tileFrom >= shown.length) tileFrom = Math.max(0, Math.floor((gi - TILE_WIN / 2) / 30) * 30);
    const was = document.activeElement;
    const off = was && was.parentNode === box ? was.offsetTop - box.scrollTop : null;
    box.innerHTML = "";
    $("g-tiles").classList.remove("hidden");
    shown.slice(tileFrom, tileFrom + TILE_WIN).forEach((c, k) => {
      const i = tileFrom + k;
      const el2 = document.createElement("div");
      el2._i = i;
      el2.className = "tile focusable";
      el2.tabIndex = 0;
      const num = document.createElement("div");
      num.className = "tile-num";
      num.textContent = i + 1;
      const name = document.createElement("div");
      name.className = "tile-name";
      name.textContent = chName(c);
      markChk(name, c);
      el2.append(num, logoEl(c), name);
      el2.onclick = () => playFromGuide(i);
      el2.addEventListener("focus", () => {
        gi = i;
        const n = Epg.now(c);
        fillInfo(c, n && n.cur);
        const edge = i < tileFrom + 12 && tileFrom > 0 || i >= tileFrom + TILE_WIN - 12 && tileFrom + TILE_WIN < shown.length;
        if (edge) setTimeout(() => {
          if (document.activeElement === el2) renderTiles();
        }, 0);
      });
      box.appendChild(el2);
    });
    if (!shown.length) box.textContent = t("panel_empty");
    if (Nav.scope() !== box) return;
    const el = tileEl(gi);
    Nav.focus(el);
    if (el && off != null) box.scrollTop = el.offsetTop - off;
  }
  const TILE_WIN = 240;
  let tileFrom = 0;
  function tileEl(i) {
    return $("g-tiles").children[i - tileFrom];
  }
  function tileKeys(e) {
    const el = document.activeElement;
    const box = $("g-tiles");
    const idx = el && el.parentNode === box ? el._i : -1;
    if (digitKey(e)) return true;
    if (e.keyCode === 13 && idx >= 0) return holdOk(e, () => playFromGuide(idx), () => chMenu(shown[idx], () => {
      guideScope();
      renderTiles();
    }));
    if (e.keyCode === 37 && idx >= 0 && el.offsetLeft <= Math.min(...[...box.children].slice(0, 6).map((x) => x.offsetLeft))) {
      gi = idx;
      openDrawer();
      return true;
    }
    if ((e.keyCode === 70 || e.keyCode === 404 || e.keyCode === 405) && idx >= 0) {
      toggleFav(shown[idx]);
      el.querySelector(".tile-name").textContent = chName(shown[idx]);
      return true;
    }
    if (GUIDE_KEYS.includes(e.keyCode) && idx >= 0) {
      gi = idx;
      openSchedule(shown[idx], () => {
        guideScope();
        renderTiles();
      });
      return true;
    }
    return false;
  }
  function groupTree(box, expanded, onToggle, onPick, isOn) {
    box.innerHTML = "";
    const item = (label, cls, on, act, g, pid) => {
      const el = document.createElement("div");
      el.className = "grp focusable" + (cls ? " " + cls : "") + (on ? " on" : "");
      el.tabIndex = 0;
      el.textContent = label;
      el.onclick = act;
      el._g = g;
      el._pid = pid;
      box.appendChild(el);
      return el;
    };
    item("★ " + t("group_fav").replace(/^★\s*/, "") + " · " + t("all_playlists"), "", isOn(null, GFAV), () => onPick(null, GFAV), GFAV, null);
    Store.playlists().filter((p) => !p.off).forEach((p) => {
      const open = p.id === expanded;
      item((open ? "▾  " : "▸  ") + "📺 " + p.name, "pl-head", false, () => onToggle(open ? null : p.id, p.id));
      if (!open) return;
      const mine = pl && p.id === pl.id;
      const list = noAdult(mine ? channels : (Store.channels(p.id) || {}).channels || []);
      const gs = [...new Set(list.map((c) => c.group))];
      [FAV, ALL, ...gs.filter((g) => !Store.parental() || !isAdultName(g))].forEach((g) => item(groupName(g, p.id), "sub", isOn(p.id, g), () => onPick(p, g), g, p.id));
    });
  }
  let jumped = false;
  let wantGroup = null;
  function openOtherPlaylist(p, g) {
    cur = -1;
    jumped = true;
    wantGroup = { pl: p.id, g };
    openGuide(p);
  }
  function focusGroup(boxId, g, pid) {
    const el = [...$(boxId).querySelectorAll(".grp")].find((x) => x._g === g && x._pid === pid);
    if (el) Nav.focus(el);
  }
  let drExpanded = null;
  function renderDrGroups(focusPid) {
    const box = $("dr-groups");
    groupTree(
      box,
      drExpanded,
      (id, pid) => {
        drExpanded = id;
        renderDrGroups(pid);
      },
      (p, g) => {
        if (!p) {
          relockFolders();
          group = GFAV;
          setShown(inGroup(GFAV));
          gi = Math.max(0, cur);
          closeDrawer();
          renderGuide();
          return;
        }
        openLockedGroup(g, p.id, () => {
          closeDrawer();
          if (pl && p.id === pl.id) {
            group = g;
            setShown(inGroup(g));
            gi = Math.max(0, cur);
            renderGuide();
            return;
          }
          openOtherPlaylist(p, g);
        }, () => {
          Nav.setScope($("drawer"), drawerBack, drawerKeys);
          openDrawer();
        });
      },
      (pid, g) => pid === null ? group === GFAV : pl && pid === pl.id && g === group
    );
    if (focusPid !== void 0) {
      const heads = [...box.querySelectorAll(".pl-head")];
      const idx = Store.playlists().filter((p) => !p.off).findIndex((p) => p.id === focusPid);
      if (heads[idx]) Nav.focus(heads[idx]);
    }
  }
  function openDrawer() {
    if ($("guide").classList.contains("hidden")) return;
    const box = $("dr-groups");
    drExpanded = pl ? pl.id : null;
    renderDrGroups();
    const menu = $("dr-menu");
    menu.innerHTML = "";
    [
      ["🔍  " + t("search_title"), () => {
        closeDrawer();
        openSearch();
      }],
      ["📡  " + t("menu_tv"), () => {
        $("dr-menu").classList.add("hidden");
        $("guide").classList.remove("with-menu");
        shiftVideo();
        Nav.focus($("dr-groups").querySelector(".grp.on") || $("dr-groups").querySelector(".grp"));
      }, "tv"],
      ["🎬  " + t("vod_movies"), () => openVod("movie"), "movie"],
      ["📺  " + t("vod_series"), () => openVod("series"), "series"],
      ["⟳  " + t("refresh"), () => {
        closeDrawer();
        refreshAll();
      }],
      ["⏱  " + t("speed_test"), () => {
        closeDrawer();
        speedTest();
      }],
      [t("settings"), () => settingsGuard(() => {
        closeDrawer();
        closeGuide();
        openSettings(0, () => openGuide(pl));
      }, () => openDrawer())]
    ].forEach(([label, act, mark]) => {
      const el = document.createElement("div");
      el.className = "grp focusable";
      el.tabIndex = 0;
      el._m = mark || "";
      el.textContent = label;
      el.onclick = act;
      menu.appendChild(el);
    });
    const ver = document.createElement("div");
    ver.className = "version dr-version";
    ver.textContent = t("settings_version", SHOWN_VERSION);
    menu.appendChild(ver);
    menu.classList.add("hidden");
    $("guide").classList.remove("with-menu");
    shiftVideo();
    $("drawer").classList.remove("hidden");
    $("guide").classList.add("with-drawer");
    shiftVideo();
    Nav.setScope($("drawer"), drawerBack, drawerKeys);
    Nav.focus(box.querySelector(".grp.on") || box.querySelector(".grp"));
  }
  function drawerKeys(e) {
    const el = document.activeElement;
    if ((e.keyCode === 38 || e.keyCode === 40) && el && el.closest("#dr-groups")) {
      const list = [...$("dr-groups").querySelectorAll(".focusable")].filter((x) => x.offsetParent !== null);
      const i = list.indexOf(el);
      const j = i + (e.keyCode === 40 ? 1 : -1);
      if (i >= 0) {
        if (j >= 0 && j < list.length) Nav.focus(list[j]);
        return true;
      }
    }
    const inMenu = el && el.closest("#dr-menu");
    if (inMenu && (e.keyCode === 38 || e.keyCode === 40)) {
      const list = [...$("dr-menu").querySelectorAll(".grp")];
      const i = list.indexOf(el);
      const j = i + (e.keyCode === 40 ? 1 : -1);
      if (j >= 0 && j < list.length) Nav.focus(list[j]);
      return true;
    }
    if (e.keyCode === 13 && el && el._g !== void 0 && el.closest("#dr-groups")) {
      const g = el._g, pid = el._pid;
      return holdOk(e, () => el.click(), () => groupMenu(g, pid, () => {
        openDrawer();
        $("dr-menu").classList.add("hidden");
        $("guide").classList.remove("with-menu");
        shiftVideo();
        focusGroup("dr-groups", g, pid);
      }));
    }
    if (e.keyCode === 37 && !inMenu) {
      menuFocus("tv");
      return true;
    }
    if (e.keyCode === 39 && inMenu) {
      $("dr-menu").classList.add("hidden");
      $("guide").classList.remove("with-menu");
      shiftVideo();
      Nav.focus($("dr-groups").querySelector(".grp.on") || $("dr-groups").querySelector(".grp"));
      return true;
    }
    if (e.keyCode === 39 && !inMenu) {
      closeDrawer();
      return true;
    }
    return false;
  }
  function shiftVideo() {
    const g = $("guide");
    const dx = !g.classList.contains("with-drawer") ? 0 : g.classList.contains("with-menu") ? 860 : 440;
    if (true) Player.setRect({ x: VIDEO_RECT.x + dx, y: VIDEO_RECT.y, w: VIDEO_RECT.w, h: VIDEO_RECT.h });
    setTimeout(renderGuide, 220);
  }
  function drawerBack() {
    const el = document.activeElement;
    if (el && el.closest("#dr-menu")) {
      askExit();
      return;
    }
    menuFocus("tv");
  }
  function menuFocus(mark) {
    $("dr-menu").classList.remove("hidden");
    $("guide").classList.add("with-menu");
    shiftVideo();
    Nav.focus([...$("dr-menu").querySelectorAll(".grp")].find((x) => x._m === mark) || $("dr-menu").firstChild);
  }
  function closeDrawer() {
    $("drawer").classList.add("hidden");
    $("guide").classList.remove("with-drawer");
    $("guide").classList.remove("with-menu");
    shiftVideo();
    shiftVideo();
    if (!$("guide").classList.contains("hidden")) {
      guideScope();
      if (Store.view() === "tiles") renderTiles();
    }
  }
  async function refreshAll() {
    if (!pl) return;
    const p0 = pl;
    toast(t("refreshing"));
    try {
      const fresh = await M3U.load(p0, t("no_group"), (n) => t("channel_n", n));
      Store.saveChannels(p0.id, fresh);
      if (!pl || pl.id !== p0.id) {
        toast(t("refreshed"));
        return;
      }
      channels = noAdult(fresh.channels);
      setShown(inGroup(group));
      Epg.reload(p0.id, fresh.epg || [], channels);
      toast(t("refreshed"));
    } catch (e) {
      toast(t("refresh_failed", errorText(e)));
    }
    if (!pl || pl.id !== p0.id) return;
    if ($("guide").classList.contains("hidden") || Nav.scope() !== $("guide") && Nav.scope() !== $("g-tiles")) return;
    renderGuide();
    guideScope();
  }
  function openSearch() {
    $("search-title").textContent = t("search_title");
    const input = $("search-input");
    input.placeholder = t("search_hint");
    input.value = "";
    $("search-list").innerHTML = "";
    $("search").classList.remove("hidden");
    const close = () => {
      $("search").classList.add("hidden");
      guideScope();
      if (Store.view() === "tiles") renderTiles();
    };
    Nav.setScope($("search"), close);
    Nav.focus($("search").querySelector(".fbox"));
  }
  $("search-input").addEventListener("input", () => {
    const q = $("search-input").value.trim().toLowerCase();
    const box = $("search-list");
    box.innerHTML = "";
    if (!q) return;
    channels.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 80).forEach((c) => {
      const i = channels.indexOf(c);
      const el = channelRow(c, i);
      el.onclick = () => {
        const go = () => {
          $("search").classList.add("hidden");
          group = ALL;
          setShown(channels);
          prev = -1;
          play(i);
        };
        if (!needsPin(c)) return go();
        const back = Nav.state();
        checkPin(() => {
          unlocked.add(favKey(c));
          unlockedGroups.add(groupKey(c.group));
          go();
        }, back);
      };
      box.appendChild(el);
    });
  });
  function xhr(url, onProgress, timeout) {
    return new Promise((res, rej) => {
      const x = new XMLHttpRequest();
      x.open("GET", url + (url.includes("?") ? "&" : "?") + "r=" + Math.random());
      x.responseType = "arraybuffer";
      x.timeout = timeout || 6e4;
      if (onProgress) x.onprogress = (e) => onProgress(e.loaded);
      x.onload = () => x.status >= 200 && x.status < 400 ? res(x.response ? x.response.byteLength : 0) : rej(new Error("HTTP " + x.status));
      x.onerror = () => rej(new Error("network"));
      x.ontimeout = () => rej(new Error("timeout"));
      x.send();
    });
  }
  function tget(u, ms, bin) {
    const ctl = window.AbortController ? new AbortController() : null;
    const lim = ms || 6e3;
    let tm = null;
    const late = new Promise((_, rej) => {
      tm = setTimeout(() => {
        try {
          if (ctl) ctl.abort();
        } catch (e) {
        }
        rej(new Error("timeout"));
      }, lim);
    });
    const work = fetch(u, ctl ? { cache: "no-store", signal: ctl.signal } : { cache: "no-store" }).then((r) => {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return bin ? r : r.text().then((x) => ({ text: x, url: r.url }));
    });
    return Promise.race([work, late]).then((v) => {
      if (!bin) clearTimeout(tm);
      return v;
    }, (e) => {
      clearTimeout(tm);
      try {
        if (ctl) ctl.abort();
      } catch (e2) {
      }
      throw e;
    });
  }
  async function hlsSegments(url) {
    let r = await tget(url, 6e3);
    let base = r.url || url, text = r.text;
    if (/#EXT-X-STREAM-INF/.test(text)) {
      const lines = text.split(/\r?\n/);
      const i = lines.findIndex((l) => l.startsWith("#EXT-X-STREAM-INF"));
      const uri = lines.slice(i + 1).find((x) => x && !x.startsWith("#"));
      if (!uri) return null;
      base = new URL(uri.trim(), base).href;
      r = await tget(base, 6e3);
      base = r.url || base;
      text = r.text;
    }
    const segs = text.split(/\r?\n/).filter((l) => l && !l.startsWith("#")).map((l) => new URL(l.trim(), base).href);
    return segs.length ? { list: base, segs } : null;
  }
  async function findServers(stop) {
    const found = /* @__PURE__ */ new Map();
    const t0 = Date.now();
    for (const p of Store.playlists().filter((x) => !x.off)) {
      const d = pl && pl.id === p.id ? { channels } : Store.channels(p.id);
      const live = (d && d.channels || []).filter((c) => /^http/i.test(c.url) && !/\.(mp3|aac|mp4|mkv)(\?|$)/i.test(c.url));
      if (!live.length) continue;
      const samples = [], hosts = /* @__PURE__ */ new Set(), domains = /* @__PURE__ */ new Set();
      live.forEach((c) => {
        try {
          const h = new URL(c.url).host;
          if (!hosts.has(h) && samples.length < 6) {
            hosts.add(h);
            samples.push(c);
          }
        } catch (e) {
        }
      });
      live.slice(0, 400).forEach((c) => {
        try {
          domains.add(new URL(c.url).host.split(".").slice(-2).join("."));
        } catch (e) {
        }
      });
      const mixed = domains.size > 8;
      const step = Math.max(1, Math.floor(live.length / 8));
      for (let i = Math.floor(step / 2); i < live.length && samples.length < 12; i += step) if (!samples.includes(live[i])) samples.push(live[i]);
      let perList = 0;
      for (const c of samples) {
        if (stop() || found.size >= 8 || perList >= (mixed ? 1 : 4) || Date.now() - t0 > 25e3) break;
        try {
          let srv = null;
          if (/m3u8/i.test(c.url)) {
            const seg = await hlsSegments(c.url);
            if (seg) srv = { host: new URL(seg.segs[seg.segs.length - 1]).host, url: seg.list, hls: true };
          }
          if (!srv) {
            const ctl = new AbortController();
            const r = await Promise.race([fetch(c.url, { signal: ctl.signal }), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 5e3))]);
            try {
              ctl.abort();
            } catch (e) {
            }
            srv = { host: new URL(r.url || c.url).host, url: r.url || c.url, hls: false };
          }
          if (!found.has(srv.host)) {
            found.set(srv.host, Object.assign(srv, { playlist: p.name }));
            perList++;
          }
        } catch (e) {
        }
      }
    }
    return [...found.values()];
  }
  const where = /* @__PURE__ */ new Map();
  async function serverPlace(host) {
    if (where.has(host)) return where.get(host);
    let out = { place: "", owner: "" };
    try {
      let ip = host.replace(/:\d+$/, "");
      if (!/^[\d.]+$/.test(ip)) {
        const dns = JSON.parse((await tget("https://dns.google/resolve?name=" + encodeURIComponent(ip) + "&type=A", 5e3)).text);
        const a = (dns.Answer || []).find((x) => x.type === 1);
        ip = a ? a.data : "";
      }
      if (ip) {
        const o = JSON.parse((await tget("https://ipwho.is/" + ip + "?fields=success,country_code,city,connection", 5e3)).text);
        const code2 = (o.country_code || "").toUpperCase();
        if (/^[A-Z]{2}$/.test(code2)) {
          const flag = String.fromCodePoint(127462 + code2.charCodeAt(0) - 65, 127462 + code2.charCodeAt(1) - 65);
          let name = code2;
          try {
            name = new Intl.DisplayNames([LANG], { type: "region" }).of(code2);
          } catch (e) {
          }
          out.place = flag + " " + name + (o.city ? ", " + o.city : "");
        }
        const c = o.connection || {};
        out.owner = String(c.org || c.isp || "").slice(0, 40);
      }
    } catch (e) {
    }
    where.set(host, out);
    return out;
  }
  async function measureServer(sv, stop) {
    const times = [];
    for (let j = 0; j < 3; j++) {
      const s0 = performance.now();
      try {
        await tget(sv.hls ? sv.url : "http://" + sv.host + "/", 6e3);
      } catch (e) {
      }
      times.push(performance.now() - s0);
    }
    times.sort((a, b) => a - b);
    let bytes = 0, ms = 0, atLeast = false;
    const t0 = performance.now();
    try {
      if (sv.hls) {
        const done = /* @__PURE__ */ new Set();
        while (!stop() && performance.now() - t0 < 12e3 && ms < 8e3) {
          const seg = await hlsSegments(sv.url);
          const fresh = seg ? seg.segs.slice(-6).filter((u) => !done.has(u)) : [];
          if (!fresh.length) {
            await new Promise((r) => setTimeout(r, 700));
            if (!seg) break;
            continue;
          }
          for (const u of fresh) {
            if (stop() || performance.now() - t0 > 12e3) break;
            done.add(u);
            const s0 = performance.now();
            const r = await tget(u, 1e4, true);
            bytes += (await r.arrayBuffer()).byteLength;
            ms += performance.now() - s0;
            gauge(bytes * 8 / (ms / 1e3) / 1e6);
          }
        }
      } else {
        const ctl = new AbortController();
        const guard = setTimeout(() => {
          try {
            ctl.abort();
          } catch (e) {
          }
        }, 12e3);
        const r = await fetch(sv.url, { signal: ctl.signal });
        const rd = r.body.getReader();
        const s0 = performance.now();
        while (!stop() && performance.now() - s0 < 5e3) {
          const { done, value } = await rd.read();
          if (done) break;
          bytes += value.byteLength;
          gauge(bytes * 8 / ((performance.now() - s0) / 1e3) / 1e6);
        }
        ms = performance.now() - s0;
        clearTimeout(guard);
        try {
          ctl.abort();
        } catch (e) {
        }
        atLeast = true;
      }
    } catch (e) {
    }
    return {
      ping: times[0] > 5900 ? 0 : Math.round(times[0]),
      jitter: Math.round(times[2] - times[0]),
      mbps: ms > 0 && bytes > 0 ? bytes * 8 / (ms / 1e3) / 1e6 : 0,
      atLeast
    };
  }
  const SP_COL = { good: "#3EE08F", mid: "#FFC94D", bad: "#FF5A5F" };
  function speedGrade(mbps) {
    return mbps >= 70 ? "good" : mbps >= 50 ? "mid" : "bad";
  }
  function pingGrade(ms) {
    return ms <= 50 ? "good" : ms <= 100 ? "mid" : "bad";
  }
  function jitGrade(ms) {
    return ms <= 10 ? "good" : ms <= 30 ? "mid" : "bad";
  }
  function grade(el, g) {
    el.classList.remove("sp-good", "sp-mid", "sp-bad");
    if (g) el.classList.add("sp-" + g);
  }
  function gauge(mbps) {
    const max = mbps > 1e3 ? 2500 : mbps > 500 ? 1e3 : 500;
    const f = Math.min(1, mbps / max);
    $("sp-num").textContent = Math.round(mbps);
    $("sp-max").textContent = max + "+";
    $("sp-arc").style.strokeDashoffset = 960 * (1 - f);
    $("sp-needle").setAttribute("transform", "rotate(" + (239.2 * f).toFixed(1) + " 320 306)");
    $("speed").style.setProperty("--sp-c", mbps > 0 ? SP_COL[speedGrade(mbps)] : "#7B5CFF");
  }
  async function speedTest() {
    const back = Nav.state();
    $("speed").classList.remove("hidden");
    $("sp-ping-l").textContent = t("speed_ping", "").replace(/[\d\s]*мс|ms/i, "").trim() || "ping";
    $("sp-jit-l").textContent = t("speed_jitter", "").replace(/[\d\s]*мс|ms/i, "").trim() || "jitter";
    $("sp-status").textContent = t("speed_hint");
    ["sp-ping", "sp-jit", "sp-hd"].forEach((id) => grade($(id), null));
    gauge(0);
    const box = $("sp-servers");
    box.innerHTML = "";
    let run = 0;
    const close = () => {
      $("speed").classList.add("hidden");
      back();
    };
    Nav.setScope($("speed"), close);
    Nav.focus($("sp-btn"));
    $("sp-btn").onclick = async () => {
      $("sp-btn").disabled = true;
      try {
        $("sp-status").textContent = t("speed_measuring", "Cloudflare");
        const pings = [];
        for (let i = 0; i < 6; i++) {
          const t02 = performance.now();
          await xhr("https://speed.cloudflare.com/__down?bytes=0");
          pings.push(performance.now() - t02);
        }
        const jit = pings.slice(1).reduce((a, p, i) => a + Math.abs(p - pings[i]), 0) / (pings.length - 1);
        const pingMs = Math.round(Math.min(...pings)), jitMs = Math.round(jit);
        $("sp-ping").textContent = pingMs + " ms";
        $("sp-jit").textContent = jitMs + " ms";
        grade($("sp-ping"), pingGrade(pingMs));
        grade($("sp-jit"), jitGrade(jitMs));
        $("sp-status").textContent = t("speed_heavy");
        const t0 = performance.now();
        let total = 0, mb = 0;
        const STREAMS = 4, inFlight = new Array(STREAMS).fill(0);
        const rate = () => (total + inFlight.reduce((a, b) => a + b, 0)) * 8 / ((performance.now() - t0) / 1e3) / 1e6;
        await Promise.all(inFlight.map((_, w) => (async () => {
          for (let part = 0; part < 20 && performance.now() - t0 < 1e4; part++) {
            try {
              const got = await xhr("https://speed.cloudflare.com/__down?bytes=10000000", (n) => {
                inFlight[w] = n;
                gauge(rate());
              }, 2e4);
              inFlight[w] = 0;
              total += got;
            } catch (e) {
              inFlight[w] = 0;
              if (w === 0 && !total) throw e;
              break;
            }
          }
        })()));
        mb = rate();
        gauge(mb);
        $("sp-hd").textContent = mb >= 25 ? "✓ 4K" : mb >= 8 ? "✓ HD" : "✗";
        grade($("sp-hd"), mb >= 25 ? "good" : mb >= 8 ? "mid" : "bad");
        const my = ++run;
        const stop = () => my !== run || $("speed").classList.contains("hidden");
        gauge(0);
        $("sp-status").textContent = t("speed_finding");
        box.innerHTML = "";
        const servers = await findServers(stop);
        if (!servers.length) box.textContent = t("speed_no_servers");
        $("speed").classList.toggle("sp-wide", servers.length > 2);
        const rows = servers.map((sv) => {
          const row = document.createElement("div");
          row.className = "sp-row focusable";
          row.tabIndex = 0;
          row.innerHTML = '<div><div class="n"></div><div class="h"></div></div><div class="v"></div><div class="h"></div><div class="h"></div>';
          row.querySelector(".n").textContent = sv.playlist;
          row.querySelector(".h").textContent = sv.host;
          row.children[1].textContent = t("speed_wait");
          box.appendChild(row);
          return row;
        });
        let bestName = "", bestSpeed = 0;
        for (let i = 0; i < servers.length && !stop(); i++) {
          const sv = servers[i], row = rows[i];
          const pl2 = await serverPlace(sv.host);
          const label = pl2.place ? sv.playlist + " — " + pl2.place : sv.playlist;
          row.querySelector(".n").textContent = label;
          row.querySelector(".h").textContent = pl2.owner ? pl2.owner + "  ·  " + sv.host : sv.host;
          $("sp-status").textContent = t("speed_measuring", label);
          gauge(0);
          const r = await measureServer(sv, stop);
          row.children[1].textContent = r.mbps > 0 ? (r.atLeast ? "≥ " : "") + (r.mbps >= 10 ? Math.round(r.mbps) : r.mbps.toFixed(1)) + " " + t("speed_unit") : t("speed_failed");
          row.children[2].textContent = r.ping ? t("speed_ping", r.ping) : "";
          row.children[3].textContent = r.ping ? t("speed_jitter", r.jitter) : "";
          grade(row.children[1], r.mbps > 0 && !r.atLeast ? speedGrade(r.mbps) : r.atLeast && r.mbps >= 70 ? "good" : null);
          grade(row.children[2], r.ping ? pingGrade(r.ping) : null);
          grade(row.children[3], r.ping ? jitGrade(r.jitter) : null);
          if (!r.atLeast && r.mbps > bestSpeed) {
            bestSpeed = r.mbps;
            bestName = label;
          }
          if (!(r.mbps > 0)) Store.addLog((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — speed test\n" + sv.playlist + " (" + sv.host + ")");
        }
        gauge(mb);
        if (servers.length > 1 && bestSpeed > 0) $("sp-status").textContent = t("speed_best", bestName);
        else
          $("sp-status").textContent = t("speed_done");
      } catch (e) {
        $("sp-status").textContent = t("err_generic", e && e.message || "");
        Store.addLog((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — speed test\n" + (e && e.message || e));
      }
      $("sp-btn").disabled = false;
      $("sp-btn").textContent = t("speed_again");
      Nav.focus($("sp-btn"));
    };
  }
  function inputDialog(title, value, password, onOk, onCancel, pinLen, plain) {
    const pinMode = password === "pin";
    $("input").classList.toggle("pin-mode", pinMode);
    $("pin-dots").classList.toggle("hidden", !pinMode);
    $("pin-pad").classList.toggle("hidden", !pinMode);
    if (pinMode) return pinDialog(title, onOk, onCancel, pinLen, plain);
    $("input-title").textContent = title;
    const f = $("input-field");
    f.type = password ? "password" : "text";
    f.inputMode = password ? "numeric" : "text";
    f.value = value || "";
    $("input-error").textContent = "";
    $("input").classList.remove("hidden");
    const close = () => $("input").classList.add("hidden");
    $("input-ok").onclick = () => {
      const v = f.value.trim();
      if (onOk(v, (msg) => {
        $("input-error").textContent = msg;
      }) !== false) close();
    };
    $("input-cancel").onclick = () => {
      close();
      if (onCancel) onCancel();
    };
    Nav.setScope($("input"), () => {
      close();
      if (onCancel) onCancel();
    });
    Nav.focus($("input").querySelector(".fbox"));
  }
  function pinDialog(title, onOk, onCancel, pinLen, plain) {
    $("input-title").textContent = title;
    $("input-error").textContent = "";
    let code2 = "";
    const dots = $("pin-dots"), pad = $("pin-pad");
    const draw = () => {
      dots.innerHTML = "";
      if (plain) {
        const b = document.createElement("b");
        b.style.cssText = "font-size:44px;letter-spacing:10px;min-height:52px";
        b.textContent = code2 || " ";
        dots.appendChild(b);
        return;
      }
      for (let i = 0; i < Math.max(pinLen || 4, code2.length); i++) {
        const d = document.createElement("span");
        if (i < code2.length) d.className = "on";
        dots.appendChild(d);
      }
    };
    const close = () => {
      $("input").classList.add("hidden");
      $("input").classList.remove("pin-mode");
    };
    const submit = () => {
      if (!code2) return;
      const v = code2;
      const r = onOk(v, (msg) => {
        $("input-error").textContent = msg;
        code2 = "";
        draw();
      });
      if (r !== false) close();
    };
    const add = (d) => {
      if (code2.length >= 12) return;
      code2 += d;
      $("input-error").textContent = "";
      draw();
      if (pinLen && code2.length === pinLen) setTimeout(submit, 150);
    };
    pad.innerHTML = "";
    let five = null;
    ["1", "2", "3", "4", "5", "6", "7", "8", "9", "del", "0", "ok"].forEach((k) => {
      const b = document.createElement("button");
      b.className = "pin-key" + (k === "ok" ? " ok" : "");
      b.textContent = k === "del" ? "←" : k === "ok" ? "OK" : k;
      b.onclick = () => {
        if (k === "del") {
          code2 = code2.slice(0, -1);
          draw();
        } else if (k === "ok") submit();
        else add(k);
      };
      if (k === "5") five = b;
      pad.appendChild(b);
    });
    draw();
    $("input-cancel").onclick = () => {
      close();
      if (onCancel) onCancel();
    };
    $("input").classList.remove("hidden");
    Nav.setScope($("input"), () => {
      close();
      if (onCancel) onCancel();
    }, (e) => {
      const k = e.keyCode;
      const d = k >= 48 && k <= 57 ? k - 48 : k >= 96 && k <= 105 ? k - 96 : -1;
      if (d < 0) return false;
      add(String(d));
      return true;
    });
    Nav.focus(five);
  }
  function ensurePin(then, back) {
    if (Store.pin()) return then();
    inputDialog(t("pin_new"), "", "pin", (v, err) => {
      if (!/^\d{4}$/.test(v)) {
        err(t("pin_new"));
        return false;
      }
      Store.savePin(v);
      setTimeout(then, 0);
    }, back, 4);
  }
  let pinFails = 0, pinLockUntil = 0;
  try {
    pinFails = Math.max(0, +localStorage.getItem("lupo.pinFails") || 0);
    pinLockUntil = Math.min(Date.now() + 6e4, +localStorage.getItem("lupo.pinLock") || 0);
  } catch (e) {
  }
  const pinSave = () => {
    try {
      localStorage.setItem("lupo.pinFails", String(pinFails));
      localStorage.setItem("lupo.pinLock", String(pinLockUntil));
    } catch (e) {
    }
  };
  function checkPin(then, back) {
    if (!Store.pin()) return then();
    inputDialog(t("pin_enter"), "", "pin", (v, err) => {
      if (Date.now() < pinLockUntil) {
        err(t("pin_wait", Math.ceil((pinLockUntil - Date.now()) / 1e3)));
        return false;
      }
      if (v !== Store.pin()) {
        if (++pinFails >= 5) {
          pinFails = 0;
          pinLockUntil = Date.now() + 6e4;
          err(t("pin_wait", 60));
        } else err(t("pin_wrong"));
        pinSave();
        return false;
      }
      pinFails = 0;
      pinSave();
      setTimeout(then, 0);
    }, back, Store.pin().length);
  }
  function chMenu(c, back, opts) {
    const items = [];
    if (opts && opts.split && canSplit() && c !== shown[cur]) items.push({ label: t("split_watch"), act: () => opts.split() });
    items.push({ label: t(isFav(c) ? "info_fav_remove" : "info_fav_add"), act: () => {
      toggleFav(c);
      back();
    } });
    if (opts && opts.tracks) {
      items.push({ label: t("audio_track"), act: () => {
        closeSide();
        openAudioMenu();
      } });
      items.push({ label: t("choose_subtitles"), act: () => {
        closeSide();
        openSubsMenu();
      } });
    }
    if (opts && opts.move && isFav(c)) items.push({ label: t("move"), act: () => opts.move() });
    items.push({ label: t("rename_channel"), act: () => inputDialog(t("rename_title"), dispName(c), false, (v) => {
      const m = Store.renames();
      if (!v || v === c.name) delete m[favKey(c)];
      else m[favKey(c)] = v;
      Store.saveRenames(m);
      setTimeout(back, 0);
    }, back) });
    items.push(isLocked(c) ? { label: t("unlock_channel"), act: () => checkPin(() => {
      Store.saveLocked(Store.locked().filter((k) => k !== favKey(c)));
      toast(t("channel_unlocked"));
      back();
    }, back) } : { label: t("lock_channel"), act: () => ensurePin(() => {
      Store.saveLocked([...Store.locked(), favKey(c)]);
      toast(t("channel_locked_on"));
      back();
    }, back) });
    items.push({ label: t("check_channel"), act: () => {
      back();
      checkOne(c);
    } });
    pick(dispName(c), items.map((i) => ({ label: i.label })), (i) => items[i].act(), back);
  }
  async function checkOne(c) {
    if (!c || !c.url) return;
    if (chkRunning()) chkStop();
    else chkRun++;
    const k = favKey(c);
    CHK.set(k, "run");
    chkPaint(k);
    toast(t("check_one_running"));
    let v = "bad";
    try {
      v = await probeChannel(c.url);
    } catch (e) {
    }
    CHK.set(k, v);
    chkPaint(k);
    toast(t(v === "ok" ? "check_one_ok" : v === "warn" ? "check_one_warn" : "check_one_bad", dispName(c)));
  }
  let okHold = null;
  function holdOk(e, onShort, onLong) {
    if (e.keyCode !== 13) return false;
    if (!okHold) okHold = { short: onShort, fired: false, timer: setTimeout(() => {
      if (okHold) {
        okHold.fired = true;
        onLong();
      }
    }, 600) };
    return true;
  }
  document.addEventListener("keyup", (e) => {
    if (e.keyCode !== 13 || !okHold) return;
    clearTimeout(okHold.timer);
    const h = okHold;
    okHold = null;
    if (!h.fired) h.short();
  });
  let digitBuf = "", digitTimer = null;
  function digitKey(e, onNum) {
    const k = e.keyCode;
    const d = k >= 48 && k <= 57 ? k - 48 : k >= 96 && k <= 105 ? k - 96 : -1;
    if (d < 0) return false;
    digitBuf = (digitBuf + d).slice(-4);
    $("digits").textContent = digitBuf;
    $("digits").classList.remove("hidden");
    clearTimeout(digitTimer);
    digitTimer = setTimeout(() => {
      const n = parseInt(digitBuf, 10);
      digitBuf = "";
      $("digits").classList.add("hidden");
      if (n < 1) return;
      if (onNum) return onNum(n);
      if (n <= shown.length) play(n - 1);
    }, 1500);
    return true;
  }
  function openInfo(c) {
    const n = Epg.now(c);
    const box = $("sched-list");
    box.innerHTML = "";
    $("sched-title").textContent = dispName(c);
    if (!n) box.textContent = t("no_epg_channel");
    else {
      const p = n.cur, el = document.createElement("div");
      el.className = "sched-item live";
      el.innerHTML = '<div class="si-time"></div><div class="si-title"></div><div class="si-desc"></div>';
      el.querySelector(".si-time").textContent = hm(p.s);
      el.querySelector(".si-title").textContent = p.t;
      el.querySelector(".si-desc").textContent = hm(p.s) + " – " + hm(p.e) + "\n" + (p.d || t("info_no_desc"));
      el.onclick = () => {
        ghostOut("sched");
        $("sched").classList.add("hidden");
        $("sched").classList.remove("center");
        playerScope();
      };
      box.appendChild(el);
      const all = document.createElement("div");
      all.className = "sched-item focusable";
      all.tabIndex = 0;
      all.innerHTML = '<div class="si-time"></div><div class="si-title"></div>';
      all.querySelector(".si-title").textContent = t("schedule_title");
      all.onclick = () => {
        ghostOut("sched");
        $("sched").classList.add("hidden");
        $("sched").classList.remove("center");
        openSchedule(c, playerScope);
      };
      box.appendChild(all);
    }
    $("sched").classList.add("center");
    $("sched").classList.remove("hidden");
    Nav.setScope($("sched"), () => {
      ghostOut("sched");
      $("sched").classList.add("hidden");
      $("sched").classList.remove("center");
      playerScope();
    }, (ev) => {
      if (ev.keyCode !== 13 || ev.repeat) return false;
      const a = document.activeElement;
      if (a && $("sched").contains(a) && a.classList.contains("focusable")) return false;
      ghostOut("sched");
      $("sched").classList.add("hidden");
      $("sched").classList.remove("center");
      playerScope();
      return true;
    });
    if (n) {
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      say([dispName(c), n.cur.t, hm(n.cur.s) + " – " + hm(n.cur.e), n.cur.d || t("info_no_desc")], 150);
    } else {
      Nav.focus(box.querySelector(".focusable"));
      say([dispName(c), t("no_epg_channel")], 150);
    }
  }
  let panelIdle = null;
  function armPanelIdle(ms) {
    clearTimeout(panelIdle);
    panelIdle = setTimeout(() => {
      if (screen !== "player") return;
      if (!$("guide").classList.contains("hidden")) {
        const sc = Nav.scope();
        if (!vod && !arch && (cur >= 0 || playingCh) && Player.isPlaying() && !moving && !splitPending && (sc === $("guide") || sc === $("g-tiles") || sc === $("drawer"))) {
          if (cur < 0 && playingCh) {
            const g = groupsOf(channels).find((x) => x !== FAV && x !== ALL && x === playingCh.group);
            if (g && !GLOBAL(group)) {
              group = g;
              setShown(inGroup(g));
            }
          }
          if (!$("drawer").classList.contains("hidden")) closeDrawer();
          closeGuide();
          playerScope();
        } else if (!vod && !arch && screen === "player") {
          clearTimeout(panelIdle);
          armPanelIdle(15e3);
        }
        return;
      }
      if (!$("side").classList.contains("hidden") && !moving && !splitPending && Nav.scope() === $("side")) closeSide();
      if (!$("sched").classList.contains("hidden") && Nav.scope() === $("sched")) {
        ghostOut("sched");
        $("sched").classList.add("hidden");
        $("sched").classList.remove("center");
        playerScope();
      }
      if (!$("pick").classList.contains("hidden") && Nav.scope() === $("pick") && $("guide").classList.contains("hidden")) {
        ghostOut("pick");
        $("pick").classList.add("hidden");
        $("pick").classList.remove("center");
        if (quadList.length) quadBack();
        else if (split >= 0) Nav.setScope($("scr-player"), splitEnd, splitKeys);
        else playerScope();
      }
    }, typeof ms === "number" ? ms : 6e4);
  }
  document.addEventListener("keydown", () => armPanelIdle(), true);
  let mouseIdleAt = 0;
  const mouseActive = () => {
    const n = Date.now();
    if (n - mouseIdleAt > 1e3) {
      mouseIdleAt = n;
      armPanelIdle();
    }
  };
  ["mousedown", "wheel", "mousemove"].forEach((ev) => document.addEventListener(ev, mouseActive, { capture: true, passive: true }));
  const shownEl = (id) => !$(id).classList.contains("hidden");
  let pressTimer = null, pressMenu = false;
  const onVideo = (tg) => tg && (tg.id === "video" || tg.id === "scr-player" || tg.id === "radio-bg" || tg.closest && tg.closest("#radio"));
  window.addEventListener("mousedown", (ev) => {
    clearTimeout(pressTimer);
    pressMenu = false;
    if (screen !== "player" || ev.button !== 0 || vod || !onVideo(ev.target)) return;
    if (["guide", "side", "sched", "pick", "input", "doc"].some(shownEl)) return;
    pressTimer = setTimeout(() => {
      pressMenu = true;
      playerMenu();
    }, 600);
  }, true);
  const fakeKey = (type, el) => {
    const e = new KeyboardEvent(type, { bubbles: true, cancelable: true, key: "Enter" });
    try {
      Object.defineProperty(e, "keyCode", { get: () => 13 });
      Object.defineProperty(e, "which", { get: () => 13 });
    } catch (x) {
    }
    (el || document.activeElement || document).dispatchEvent(e);
  };
  window.addEventListener("mousedown", (ev) => {
    if (ev.button !== 0 || !ev.target || !ev.target.closest) return;
    const cell = ev.target.closest("#g-rows [data-r]");
    const el = cell || ev.target.closest("#side .focusable, #g-tiles .focusable, #drawer .focusable");
    if (!el) return;
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => {
      pressMenu = true;
      window.__lupoLongPress = !!cell;
      if (cell) {
        gi = +cell.dataset.r;
        if (cell.dataset.s) gt = Math.max(+cell.dataset.s, winStart) + 1;
        renderGuide();
      } else Nav.focus(el);
      const target = cell ? document.activeElement : el;
      fakeKey("keydown", target);
      setTimeout(() => fakeKey("keyup", target), 700);
    }, 600);
  }, true);
  ["mouseup", "mouseleave", "mousemove"].forEach((evn) => window.addEventListener(evn, (ev) => {
    if (evn !== "mousemove" || Math.abs(ev.movementX) + Math.abs(ev.movementY) > 6) clearTimeout(pressTimer);
  }, true));
  window.addEventListener("click", (ev) => {
    if (pressMenu) {
      pressMenu = false;
      ev.stopPropagation();
      return;
    }
    if (screen !== "player" || ev.button !== 0) return;
    const tg = ev.target;
    if (!tg) return;
    if (shownEl("guide") && !(tg.closest && tg.closest("#g-rows, #drawer, .tile, #g-tiles"))) {
      const br = document.body.getBoundingClientRect();
      const px = (ev.clientX - br.left) * 1920 / br.width, py = (ev.clientY - br.top) * 1080 / br.height;
      const vr = $("video").getBoundingClientRect();
      const inVid = vr && vr.width > 0 ? ev.clientX >= vr.left && ev.clientX <= vr.right && ev.clientY >= vr.top && ev.clientY <= vr.bottom : px >= VIDEO_RECT.x && px <= VIDEO_RECT.x + VIDEO_RECT.w && py >= VIDEO_RECT.y && py <= VIDEO_RECT.y + VIDEO_RECT.h;
      if (!inVid) return;
    } else if (tg.id !== "video" && tg.id !== "video2" && tg.id !== "scr-player" && tg.id !== "radio-bg" && !(tg.closest && tg.closest("#radio"))) return;
    if (shownEl("guide")) {
      if (vod || !Player.isPlaying() || !(cur >= 0 || playingCh)) return;
      ev.stopPropagation();
      if (shownEl("drawer")) closeDrawer();
      closeGuide();
      playerScope();
      showBar();
      return;
    }
    if (shownEl("side") || shownEl("sched") || shownEl("pick") || shownEl("input") || shownEl("doc")) return;
    if (quadList.length) return;
    ev.stopPropagation();
    if (split >= 0 && Player.splitAudio(tg.id === "video2" ? 1 : 0)) {
      toast(dispName(tg.id === "video2" ? splitList[split] : shown[cur]));
      return;
    }
    showBar();
  }, true);
  window.addEventListener("contextmenu", (ev) => {
    if (screen !== "player") return;
    ev.preventDefault();
    if (vod || shownEl("guide") || shownEl("sched") || shownEl("pick") || shownEl("input") || shownEl("doc")) return;
    if (!shownEl("side")) openSide();
    else if (!shownEl("side-groups")) openSideGroups();
    else closeSide();
  }, true);
  function playerMenu() {
    const c = shown[cur];
    const items = [
      // 13.12 (Марк): один пункт «Смотреть рядом»; на компьютере он спрашивает, сколько окон — 2 или 4
      ...canSplit() ? [{ label: t("split_watch"), act: () => canQuad() ? splitHowMany() : splitPick() }] : [],
      ...DESK && DESK.pip ? [{ label: t("pip_title"), act: () => {
        playerScope();
        DESK.pip();
      } }] : [],
      // 15.12 (Марк): в пункте только значение, без слов «Размер экрана»
      { label: sizeLabel(sizeNow()), act: () => sizeMenu(playerScope) },
      // 13.12 (Марк): на телевизоре (Samsung/LG) в этом меню программы передач нет — она открывается OK
      ...DESK ? [{ label: t("schedule_title"), act: () => c && openSchedule(c, playerScope) }] : [],
      { label: t("audio_track"), act: openAudioMenu },
      { label: t("choose_subtitles"), act: openSubsMenu },
      { label: t("sleep_title") + ": " + (sleepLeft() ? t("sleep_left", sleepLeft()) : t("off")), act: () => sleepMenu(playerScope) },
      { label: t("find_prog_title"), act: () => findProgramme(playerScope) }
    ];
    $("pick").classList.add("center");
    pick(dispName(c), items.map((i) => ({ label: i.label })), (i) => items[i].act(), playerScope);
  }
  let vodPl = null, vodKind = "movie", vodList = null, vodCat = null, vodQuery = "", vodItems = [], vodShownN = 0;
  let vodCache = null;
  let vodReq = 0, vodFrom = null;
  let vod = null;
  const VOD_PAGE = 60;
  function vodApi(p) {
    return M3U.normalizeServer(p.server) + "/player_api.php?username=" + encodeURIComponent(p.user) + "&password=" + encodeURIComponent(p.pass);
  }
  async function vodGet(url) {
    let r;
    try {
      r = await fetch(url, { cache: "no-store" });
    } catch (e) {
      throw new Error(t("err_no_connection"));
    }
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }
  function vodYear(o) {
    const m = /(19|20)\d\d/.exec(o.releaseDate || o.release_date || o.year || "") || /\(((19|20)\d\d)\)/.exec(o.name || "");
    return m ? m[1] && m[1].length === 4 ? m[1] : m[0] : "";
  }
  function vodRating(o) {
    const r = parseFloat(String(o.rating || "").replace(",", "."));
    return r > 0 ? r.toFixed(1) : "";
  }
  function openVod(kind) {
    const back = Nav.state();
    const xs = Store.playlists().filter((p) => p.type === "xtream" && !p.off);
    if (!xs.length) {
      doc(t(kind === "series" ? "vod_series" : "vod_movies"), t("vod_none"), back);
      return;
    }
    const go = (p) => {
      closeDrawer();
      closeGuide();
      vodOpen(p, kind);
    };
    if (pl && pl.type === "xtream" && xs.some((p) => p.id === pl.id)) return go(xs.find((p) => p.id === pl.id));
    if (xs.length === 1) return go(xs[0]);
    pick(t(kind === "series" ? "vod_series" : "vod_movies"), xs.map((p) => ({ label: p.name })), (i) => go(xs[i]), back);
  }
  async function vodOpen(p, kind, force) {
    const my = ++vodReq;
    cancelPending();
    Player.stop();
    vodPl = p;
    vodKind = kind;
    show("vod");
    $("vod-title").textContent = (kind === "series" ? "📺  " + t("vod_series") : "🎬  " + t("vod_movies")) + "  ·  " + p.name;
    $("vod-cats").innerHTML = "";
    $("vod-grid").innerHTML = "";
    vodStatus("⏳");
    Nav.setScope($("scr-vod"), vodBack, vodKeys);
    const key = p.id + "|" + kind;
    try {
      if (force || !vodCache || vodCache.key !== key || Date.now() - vodCache.at > 30 * 6e4) {
        vodCache = null;
        const api = vodApi(p), series = kind === "series";
        let cats = [];
        try {
          cats = await vodGet(api + "&action=" + (series ? "get_series_categories" : "get_vod_categories"));
        } catch (e) {
        }
        const raw = await vodGet(api + "&action=" + (series ? "get_series" : "get_vod_streams"));
        const items = (Array.isArray(raw) ? raw : []).map((o) => ({
          id: String((series ? o.series_id : o.stream_id) || ""),
          name: String(o.name || "").trim(),
          poster: (series ? o.cover : o.stream_icon) || "",
          cat: String(o.category_id || ""),
          rating: vodRating(o),
          year: vodYear(o),
          ext: series ? "" : o.container_extension || ""
        })).filter((x) => x.id && x.name).map((x) => __spreadProps(__spreadValues({}, x), { poster: /^http/i.test(x.poster) ? x.poster : "" }));
        const known = new Set((cats || []).map((c) => String(c.category_id)));
        const used = new Set(items.map((x) => x.cat));
        const list = (cats || []).filter((c) => used.has(String(c.category_id))).map((c) => ({ id: String(c.category_id), name: String(c.category_name || "").trim() }));
        if (items.some((x) => !known.has(x.cat))) {
          list.push({ id: "", name: t("misc") });
          items.forEach((x) => {
            if (!known.has(x.cat)) x.cat = "";
          });
        }
        vodCache = { key, at: Date.now(), list: { cats: list, items } };
      }
    } catch (e) {
      if (my !== vodReq || screen !== "vod") return;
      vodStatus(t("vod_error", e.message || String(e)));
      Nav.setScope($("scr-vod"), vodBack, (ev) => {
        if (ev.keyCode === 13) {
          vodOpen(p, kind, true);
          return true;
        }
        return false;
      });
      return;
    }
    vodList = vodCache.list;
    if (Store.parental()) {
      const bad = new Set(vodList.cats.filter((c) => isAdultName(c.name)).map((c) => c.id));
      vodList = { cats: vodList.cats.filter((c) => !bad.has(c.id)), items: vodList.items.filter((x) => !bad.has(x.cat) && !isAdultName(x.name)) };
    }
    if (my !== vodReq || screen !== "vod") return;
    vodCat = null;
    vodQuery = "";
    vodExp = null;
    vodRenderCats();
    vodShowItems();
    Nav.setScope($("scr-vod"), vodBack, vodKeys);
    Nav.focus($("vod-cats").children[1] || $("vod-cats").firstChild);
  }
  function vodStatus(text) {
    const s = $("vod-status");
    s.textContent = text || "";
    s.classList.toggle("hidden", !text);
  }
  function vodRenderCats() {
    const box = $("vod-cats");
    box.innerHTML = "";
    const add = (label, on, act, key) => {
      const el = document.createElement("div");
      el.className = "grp focusable" + (on ? " on" : "");
      el.tabIndex = 0;
      el.textContent = label;
      el.onclick = act;
      el._key = key || "";
      box.appendChild(el);
    };
    add("🔍  " + t("vod_search") + (vodQuery ? ": " + vodQuery : ""), !!vodQuery, () => inputDialog(t("vod_search"), vodQuery, false, (v) => {
      vodQuery = v;
      vodCat = null;
      setTimeout(() => {
        vodRenderCats();
        vodShowItems();
        Nav.setScope($("scr-vod"), vodBack, vodKeys);
        Nav.focus($("vod-grid").firstChild || $("vod-cats").firstChild);
      }, 0);
    }, () => {
      Nav.setScope($("scr-vod"), vodBack, vodKeys);
      Nav.focus($("vod-cats").firstChild);
    }));
    add(t("vod_all") + "  (" + vodList.items.length + ")", vodCat === null && !vodQuery, () => vodPickCat(null), "all");
    if (DESK && DESK.dls) add("⬇  " + t("dl_title"), false, () => deskDownloads(() => {
      Nav.setScope($("scr-vod"), vodBack, vodKeys);
      vodFocusCat("dl");
    }), "dl");
    const pre = (c) => {
      const i = c.name.indexOf("|");
      return i > 0 ? c.name.slice(0, i).trim() : "";
    };
    const cnt = {};
    vodList.cats.forEach((c) => {
      const p = pre(c);
      if (p) cnt[p] = (cnt[p] || 0) + 1;
    });
    const num = {};
    vodList.items.forEach((x) => {
      num[x.cat] = (num[x.cat] || 0) + 1;
    });
    const seen = {};
    vodList.cats.forEach((c) => {
      const p = pre(c);
      if (!p || cnt[p] < 2) {
        add(c.name + "  (" + (num[c.id] || 0) + ")", vodCat === c.id, () => vodPickCat(c.id), "c" + c.id);
        return;
      }
      if (seen[p]) return;
      seen[p] = true;
      const subs = vodList.cats.filter((z) => pre(z) === p);
      const open = vodExp === p;
      add((open ? "▾  " : "▸  ") + p + "  (" + subs.reduce((n, z) => n + (num[z.id] || 0), 0) + ")", false, () => {
        vodExp = open ? null : p;
        vodRenderCats();
        vodFocusCat("s" + p);
      }, "s" + p);
      if (open) subs.forEach((z) => add("      " + z.name.slice(z.name.indexOf("|") + 1).trim() + "  (" + (num[z.id] || 0) + ")", vodCat === z.id, () => vodPickCat(z.id), "c" + z.id));
    });
  }
  let vodExp = null;
  function vodFocusCat(key) {
    const el = [...$("vod-cats").children].find((e) => e._key === key);
    Nav.focus(el || $("vod-cats").children[1] || $("vod-cats").firstChild);
  }
  function vodPickCat(id) {
    vodCat = id;
    vodQuery = "";
    vodRenderCats();
    vodShowItems();
    vodFocusCat(id === null ? "all" : "c" + id);
  }
  function vodShowItems() {
    const q = vodQuery.toLowerCase();
    vodItems = vodList.items.filter((x) => q ? x.name.toLowerCase().includes(q) : vodCat === null || x.cat === vodCat);
    $("vod-grid").innerHTML = "";
    $("vod-grid").scrollTop = 0;
    vodShownN = 0;
    vodMore();
    vodStatus(vodItems.length ? "" : t("vod_empty"));
  }
  function vodMore() {
    const box = $("vod-grid");
    vodItems.slice(vodShownN, vodShownN + VOD_PAGE).forEach((x) => {
      const el = document.createElement("div");
      el.className = "vod-item focusable";
      el.tabIndex = 0;
      const pic = document.createElement("div");
      pic.className = "vod-pic";
      pic.textContent = x.name.slice(0, 1);
      if (x.poster) {
        const img = document.createElement("img");
        img.loading = "lazy";
        img.src = x.poster;
        img.onerror = () => img.remove();
        pic.appendChild(img);
      }
      const name = document.createElement("div");
      name.className = "vod-name";
      name.textContent = x.name;
      const meta = document.createElement("div");
      meta.className = "vod-meta";
      meta.textContent = [x.year, x.rating ? "★ " + x.rating : ""].filter(Boolean).join("   ");
      el.append(pic, name, meta);
      el.onclick = () => vodItem(x);
      box.appendChild(el);
    });
    vodShownN = Math.min(vodItems.length, vodShownN + VOD_PAGE);
  }
  function vodKeys(e) {
    const el = document.activeElement;
    const k = e.keyCode;
    if (k === 39 && el && el.closest("#vod-cats")) {
      const f = $("vod-grid").firstChild;
      if (f) Nav.focus(f);
      return true;
    }
    if (el && el.classList.contains("vod-item")) {
      const all = [...$("vod-grid").children];
      const i = all.indexOf(el);
      if (k === 37 && i % 6 === 0) {
        Nav.focus($("vod-cats").querySelector(".grp.on") || $("vod-cats").firstChild);
        return true;
      }
      if ((k === 40 || k === 34) && i + 12 >= all.length && vodShownN < vodItems.length) vodMore();
    }
    return false;
  }
  function vodBack() {
    const el = document.activeElement;
    if (el && el.classList.contains("vod-item")) {
      Nav.focus($("vod-cats").querySelector(".grp.on") || $("vod-cats").firstChild);
      return;
    }
    vodReq++;
    show("player");
    if (pl) {
      openGuide(pl);
      if (!$("guide").classList.contains("hidden")) {
        openDrawer();
        menuFocus(vodKind);
      }
    } else openPlaylists();
  }
  function posKey(url) {
    return "vodpos." + (url.includes("/series/") ? "s." : "m.") + url.split("/").pop();
  }
  function vodPos(url) {
    return +localStorage.getItem(posKey(url)) || 0;
  }
  function setVodPos(url, ms) {
    try {
      if (ms > 0) localStorage.setItem(posKey(url), String(ms));
      else localStorage.removeItem(posKey(url));
    } catch (e) {
    }
  }
  function timeText(ms) {
    const s = Math.floor(ms / 1e3);
    const two = (n) => String(n).padStart(2, "0");
    return s >= 3600 ? Math.floor(s / 3600) + ":" + two(Math.floor(s / 60) % 60) + ":" + two(s % 60) : Math.floor(s / 60) + ":" + two(s % 60);
  }
  function vodUrl(kind, id, ext) {
    const p = vodPl;
    return M3U.normalizeServer(p.server) + "/" + kind + "/" + encodeURIComponent(p.user) + "/" + encodeURIComponent(p.pass) + "/" + id + "." + (ext || "mp4");
  }
  function vodInfo(x, meta, plot, buttons) {
    const back = () => {
      $("vodinfo").classList.add("hidden");
      Nav.setScope($("scr-vod"), vodBack, vodKeys);
    };
    $("vi-pic").innerHTML = "";
    if (x.poster) {
      const img = document.createElement("img");
      img.src = x.poster;
      img.onerror = () => img.remove();
      $("vi-pic").appendChild(img);
    }
    $("vi-title").textContent = x.name;
    $("vi-meta").textContent = meta;
    $("vi-plot").textContent = plot;
    const box = $("vi-list");
    box.innerHTML = "";
    buttons.forEach(([label, act]) => {
      const el = document.createElement("div");
      el.className = "pick-item focusable";
      el.tabIndex = 0;
      el.textContent = label;
      el.onclick = act;
      box.appendChild(el);
    });
    $("vodinfo").classList.remove("hidden");
    sayWith(box.firstChild, [x.name, meta, plot]);
    const focusEl = document.activeElement;
    Nav.setScope($("vodinfo"), () => {
      back();
      Nav.focus(focusEl);
    });
    Nav.focus(box.firstChild);
  }
  async function vodItem(x) {
    const from = document.activeElement;
    const my = ++vodReq;
    vodFrom = from;
    vodStatus("⏳");
    let info = null, episodes = [];
    try {
      if (vodKind === "series") {
        const root = await vodGet(vodApi(vodPl) + "&action=get_series_info&series_id=" + encodeURIComponent(x.id));
        info = root.info || null;
        const eps = root.episodes;
        let seasons2 = [];
        if (eps && !Array.isArray(eps) && typeof eps === "object") seasons2 = Object.keys(eps).map((k) => [k, eps[k]]);
        else if (Array.isArray(eps)) seasons2 = eps.map((a, i2) => [a && a[0] && a[0].season || String(i2 + 1), a]);
        seasons2.sort((a, b) => (parseInt(a[0], 10) || 1e9) - (parseInt(b[0], 10) || 1e9));
        seasons2.forEach(([season, arr]) => {
          const list = (arr || []).filter(Boolean).map((e, i2) => ({
            id: String(e.id || ""),
            season: String(e.season || season),
            number: String(e.episode_num || i2 + 1),
            title: String(e.title || "").trim(),
            ext: e.container_extension || "",
            plot: String(e.info && e.info.plot || "").trim()
          }));
          list.sort((a, b) => (parseInt(a.number, 10) || 1e9) - (parseInt(b.number, 10) || 1e9));
          episodes.push(...list.filter((e) => e.id));
        });
      } else {
        try {
          info = (await vodGet(vodApi(vodPl) + "&action=get_vod_info&vod_id=" + encodeURIComponent(x.id))).info || null;
        } catch (e) {
        }
      }
    } catch (e) {
      if (my !== vodReq || screen !== "vod") return;
      vodStatus("");
      doc(x.name, e.message || String(e), () => {
        Nav.setScope($("scr-vod"), vodBack, vodKeys);
        Nav.focus(from);
      });
      return;
    }
    if (my !== vodReq || screen !== "vod") return;
    vodStatus("");
    const i = info || {};
    const meta = [x.year, x.rating ? "★ " + x.rating : "", i.duration || "", i.genre || ""].filter(Boolean).join("   ·   ");
    const who = [i.director ? t("vod_director", String(i.director).trim()) : "", i.cast || i.actors ? t("vod_cast", String(i.cast || i.actors).trim().slice(0, 220)) : ""].filter(Boolean).join("\n");
    const plot = [String(i.plot || i.description || "").trim(), who].filter(Boolean).join("\n\n");
    const big = [i.cover_big, i.movie_image, i.cover].find((u) => /^https?:/.test(u || ""));
    const xi = big ? Object.assign({}, x, { poster: big }) : x;
    const yt = vodTrailer(i);
    const extra = [];
    if (yt && DESK) extra.push(["▶  " + t("vod_trailer"), () => {
      try {
        window.open("https://www.youtube.com/watch?v=" + yt);
      } catch (e) {
      }
    }]);
    if (vodKind !== "series") {
      const url = vodUrl("movie", x.id, x.ext);
      const at = vodPos(url);
      const btns2 = at > 0 ? [[t("vod_resume", timeText(at)), () => vodPlay(x, [url], [x.name], 0, null, at)], [t("vod_from_start"), () => vodPlay(x, [url], [x.name], 0, null, 0)]] : [[t("vod_watch"), () => vodPlay(x, [url], [x.name], 0, null, 0)]];
      if (DESK && DESK.dl) extra.push(["⬇  " + t("dl_download"), () => deskDownload(url, x.name)]);
      vodInfo(xi, meta, plot, btns2.concat(extra));
      return;
    }
    if (!episodes.length) {
      doc(x.name, t("vod_empty"), () => {
        Nav.setScope($("scr-vod"), vodBack, vodKeys);
        Nav.focus(from);
      });
      return;
    }
    const urls = episodes.map((e) => vodUrl("series", e.id, e.ext));
    const titles = episodes.map((e) => x.name + " · " + t("vod_se", e.season, e.number) + (e.title && !e.title.includes(x.name) ? " · " + e.title : ""));
    const epIds = episodes.map((e) => e.id);
    const infoBack = () => {
      $("vodinfo").classList.add("hidden");
      Nav.setScope($("scr-vod"), vodBack, vodKeys);
      Nav.focus(from);
    };
    const playEp = (j) => {
      const at = vodPos(urls[j]);
      if (!(at > 0)) return vodPlay(x, urls, titles, j, epIds, 0);
      pick(
        titles[j],
        [{ label: t("vod_resume", timeText(at)) }, { label: t("vod_from_start") }],
        (k) => vodPlay(x, urls, titles, j, epIds, k === 0 ? at : 0),
        () => {
          Nav.setScope($("vodinfo"), infoBack);
          Nav.focus($("vi-list").firstChild);
        }
      );
    };
    const btns = [];
    const last = localStorage.getItem("vodlast." + vodPl.id + "." + x.id);
    const li = episodes.findIndex((e) => e.id === last);
    if (li >= 0) btns.push([t("vod_continue", episodes[li].season, episodes[li].number), () => playEp(li)]);
    const seasons = [...new Set(episodes.map((e) => e.season))];
    seasons.forEach((s) => {
      const inS = episodes.map((e, j) => ({ e, j })).filter((o) => o.e.season === s);
      btns.push([t("vod_season", s, inS.length), () => pick(
        t("vod_season", s, inS.length),
        inS.map((o) => ({ label: (o.e.title || t("vod_episode_n", o.e.number)) + (vodPos(urls[o.j]) > 0 ? "   ⏵ " + timeText(vodPos(urls[o.j])) : ""), on: o.j === li })),
        (k) => playEp(inS[k].j),
        () => {
          Nav.setScope($("vodinfo"), () => {
            $("vodinfo").classList.add("hidden");
            Nav.setScope($("scr-vod"), vodBack, vodKeys);
            Nav.focus(from);
          });
          Nav.focus($("vi-list").firstChild);
        }
      )]);
    });
    if (DESK && DESK.dl) btns.push(["⬇  " + t("dl_episode"), () => pick(
      t("dl_episode"),
      episodes.map((e, j) => ({ label: titles[j] })),
      (k) => {
        deskDownload(urls[k], titles[k]);
        Nav.setScope($("vodinfo"), infoBack);
        Nav.focus($("vi-list").firstChild);
      },
      () => {
        Nav.setScope($("vodinfo"), infoBack);
        Nav.focus($("vi-list").firstChild);
      }
    )]);
    vodInfo(xi, meta, plot, btns.concat(extra));
  }
  function vodTrailer(i) {
    const raw = String(i.youtube_trailer || i.trailer || "").trim();
    if (!raw) return "";
    const m = /(?:v=|youtu\.be\/|embed\/)([A-Za-z0-9_-]{11})/.exec(raw);
    return m ? m[1] : /^[A-Za-z0-9_-]{11}$/.test(raw) ? raw : "";
  }
  async function deskDownload(url, title) {
    try {
      const r = await DESK.dl(url, title);
      toast(r === "exists" ? t("dl_already") : r === "ok" ? t("dl_started", title) : t("dl_unavailable"));
    } catch (e) {
      toast(t("dl_unavailable"));
    }
  }
  async function deskDownloads(back) {
    let list = [];
    try {
      list = await DESK.dls();
    } catch (e) {
    }
    if (!list.length) return doc(t("dl_title"), t("dl_empty"), back);
    pick(t("dl_title"), list.map((d) => ({ label: d.title + "   —   " + (d.state === "done" ? t("dl_done") : d.state === "failed" ? t("dl_failed") : (d.total ? Math.floor(d.got * 100 / d.total) : 0) + "%") })), (i) => {
      const d = list[i];
      const acts = [];
      if (d.state === "done") acts.push([t("vod_watch"), () => vodPlay({ id: "dl", name: d.title }, [d.url], [d.title], 0, null, 0)]);
      acts.push([t("dl_delete"), async () => {
        try {
          await DESK.dlDel(d.id);
        } catch (e) {
        }
        deskDownloads(back);
      }]);
      pick(d.title, acts.map((a) => ({ label: a[0] })), (k) => acts[k][1](), () => deskDownloads(back));
    }, back);
  }
  function vodPlay(item, urls, titles, idx, epIds, at) {
    $("vodinfo").classList.add("hidden");
    vod = { item, urls, titles, idx, epIds, at: at || 0 };
    Radio.hide();
    arch = null;
    show("player");
    closeGuide();
    Player.setRect(null);
    Nav.setScope($("scr-player"), vodExit, playerKeys);
    vodStart();
  }
  function vodStart() {
    const v = vod;
    cancelPending();
    $("pl-spinner").classList.remove("hidden");
    if (v.epIds) try {
      localStorage.setItem("vodlast." + vodPl.id + "." + v.item.id, v.epIds[v.idx]);
    } catch (e) {
    }
    Player.start(v.urls[v.idx]);
    v.seekDone = !(v.at > 0);
    vodBar();
  }
  Player.on("playing", () => {
    if (vod && !vod.seekDone) {
      vod.seekDone = true;
      setTimeout(() => {
        if (vod) Player.seekTo(vod.at);
      }, 300);
    }
  });
  setInterval(() => {
    if (!vod || screen !== "player" || !Player.isPlaying()) return;
    const p = Player.pos(), d = Player.duration();
    if (p > 0) setVodPos(vod.urls[vod.idx], d > 0 && p > d - 12e4 ? 0 : p);
  }, 1e4);
  function vodBar(keep) {
    if (!vod) return;
    const p = Player.pos(), d = Player.duration();
    $("bar-name").textContent = vod.titles[vod.idx];
    $("bar-group").textContent = "";
    $("bar-num").textContent = vod.epIds ? "" : "🎬";
    $("bar-logo").classList.add("hidden");
    $("bar-prog").textContent = (Player.isPaused() ? "⏸  " : "▶  ") + timeText(p) + (d > 0 ? "  /  " + timeText(d) : "");
    $("bar-next").textContent = "";
    $("bar-next2").textContent = "";
    $("bar-left").textContent = d > 0 ? "−" + timeText(Math.max(0, d - p)) : "";
    $("bar-fill").style.width = d > 0 ? Math.round(100 * p / d) + "%" : "0";
    bubbles();
    if (keep) return;
    $("bar").classList.remove("hidden");
    clearTimeout(barTimer);
    barTimer = setTimeout(() => $("bar").classList.add("hidden"), Store.barSec() * 1e3);
    say([vod.titles[vod.idx], timeText(p) + (d > 0 ? " / " + timeText(d) : "")], 700);
  }
  setInterval(() => {
    if (vod && !$("bar").classList.contains("hidden")) vodBar(true);
  }, 1e3);
  let vodSeek = 0, vodSeekTimer = null;
  function vodSeekBy(ms) {
    vodSeek += ms;
    toast((vodSeek >= 0 ? "⏩  " : "⏪  ") + t("seek_seconds", (vodSeek >= 0 ? "+" : "−") + Math.abs(vodSeek / 1e3)));
    clearTimeout(vodSeekTimer);
    vodSeekTimer = setTimeout(() => {
      const d = Player.duration();
      let to = Player.pos() + vodSeek;
      vodSeek = 0;
      if (d > 0) to = Math.min(to, d - 5e3);
      Player.seekTo(Math.max(0, to));
      vodBar();
    }, 700);
  }
  function vodEpisode(step) {
    if (!vod || !vod.epIds) return;
    const j = vod.idx + step;
    if (j < 0 || j >= vod.urls.length) {
      toast(t("vod_series_end"));
      return;
    }
    setVodPos(vod.urls[vod.idx], Player.pos());
    vod.idx = j;
    vod.at = vodPos(vod.urls[j]);
    vodStart();
  }
  Player.on("ended", () => {
    if (!vod) return;
    setVodPos(vod.urls[vod.idx], 0);
    if (vod.epIds && vod.idx + 1 < vod.urls.length) {
      vod.idx++;
      vod.at = vodPos(vod.urls[vod.idx]);
      vodStart();
      return;
    }
    toast(t(vod.epIds ? "vod_series_end" : "vod_movie_end"));
    vodExit();
  });
  function vodMenu() {
    const items = [
      { label: sizeLabel(sizeNow()), act: () => sizeMenu(vodScope) },
      { label: t("audio_track"), act: openAudioMenu },
      { label: t("choose_subtitles"), act: openSubsMenu }
    ];
    $("pick").classList.add("center");
    pick(vod.titles[vod.idx], items.map((i) => ({ label: i.label })), (i) => items[i].act(), vodScope);
  }
  const vodScope = () => playerScope();
  function vodExit() {
    if (!vod) return;
    const p = Player.pos(), d = Player.duration();
    if (p > 0) setVodPos(vod.urls[vod.idx], d > 0 && p > d - 12e4 ? 0 : p);
    vod = null;
    Player.stop();
    $("bar").classList.add("hidden");
    show("vod");
    Nav.setScope($("scr-vod"), vodBack, vodKeys);
    Nav.focus(vodFrom && vodFrom.isConnected && vodFrom || $("vod-grid").querySelector(".vod-item") || $("vod-cats").firstChild);
  }
  let split = -1;
  let splitList = [], splitPending = false, splitMode = "multiview";
  function splitPick() {
    splitPending = true;
    openSide();
    toast(t("split_pick"));
  }
  function splitStart(list, j, mode) {
    splitList = list;
    split = (j + list.length) % list.length;
    splitMode = mode || (Player.av ? "multiview" : "web2");
    cancelPending();
    Radio.hide();
    $("bar").classList.add("hidden");
    Player.split(streamUrl(shown[cur]), splitList[split].url, splitMode);
    Nav.setScope($("scr-player"), splitEnd, splitKeys);
    toast(dispName(shown[cur]) + "  |  " + dispName(splitList[split]));
    splitRecheck();
  }
  function splitRecheck() {
    clearTimeout(splitCheck);
    const my = ++splitRun;
    splitCheck = setTimeout(() => {
      if (my !== splitRun || split < 0) return;
      const st = Player.splitState();
      const right = st.find((x) => x.i === 1);
      const left = st.find((x) => x.i === 0);
      const good = (x) => x && x.time > 500 && (x.web ? x.pic !== false : x.state === "PLAYING");
      const ok = good(right) && good(left);
      Store.addNote((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — " + t("split_watch") + " (" + splitMode + ")\n" + JSON.stringify(st));
      if (ok) return;
      splitGiveUp(good(left) ? 1 : 0);
    }, Player.av ? 9e3 : 25e3);
  }
  let splitCheck = null, splitRun = 0;
  function splitKeys(e) {
    const k = e.keyCode;
    if (k === 38 || k === 427 || k === 40 || k === 428) {
      const up = k === 38 || k === 427;
      if (!Player.av && Player.splitAudioSide) {
        const side = Player.splitAudioSide();
        const list = side ? splitList : shown;
        const other = side ? shown[cur] : splitList[split];
        let j2 = side ? split : cur, guard2 = list.length;
        do {
          j2 = (j2 + (up ? 1 : -1) + list.length) % list.length;
        } while (guard2-- > 0 && (list[j2] === other || needsPin(list[j2])) && list.length > 1);
        if (needsPin(list[j2]) || list[j2] === other) return true;
        if (side) {
          split = j2;
          if (!Player.splitReplace(1, list[j2].url)) {
            splitStart(splitList, j2, splitMode);
            return true;
          }
        } else {
          cur = j2;
          playingCh = shown[cur];
          try {
            Store.saveLast({ pl: pl.id, group, name: shown[cur].name, url: shown[cur].url });
          } catch (e2) {
          }
          if (!Player.splitReplace(0, streamUrl(shown[cur]))) {
            splitStart(splitList, split, splitMode);
            return true;
          }
        }
        toast(dispName(list[j2]));
        splitRecheck();
        return true;
      }
      let j = split;
      let guard = splitList.length;
      do {
        j = (j + (k === 38 || k === 427 ? 1 : -1) + splitList.length) % splitList.length;
      } while (guard-- > 0 && (splitList[j] === shown[cur] || needsPin(splitList[j])) && splitList.length > 1);
      if (needsPin(splitList[j])) return true;
      splitStart(splitList, j, splitMode);
      return true;
    }
    if (k === 13) {
      const c = splitList[split];
      clearTimeout(splitCheck);
      splitRun++;
      split = -1;
      Player.splitStop();
      playerScope();
      let i = shown.indexOf(c);
      if (i < 0) {
        setShown(splitList);
        group = sideGroup;
        i = shown.indexOf(c);
      }
      play(i);
      return true;
    }
    if ((k === 37 || k === 39) && Player.splitAudio(k === 39 ? 1 : 0)) {
      toast(dispName(k === 39 ? splitList[split] : shown[cur]));
      return true;
    }
    return ![27, 8, 10009, 461].includes(k);
  }
  function splitEnd() {
    clearTimeout(splitCheck);
    splitRun++;
    split = -1;
    quadList = [];
    quadPick = -1;
    quadMark();
    Player.splitStop();
    playerScope();
    play(cur);
  }
  let quadList = [], quadSel = 0, quadPick = -1, quadOkT = null, quadOkLong = false;
  function splitHowMany() {
    const n = Math.min(4, shown.length);
    pick(t("split_watch"), [{ label: t("split_n", 2) }, { label: t("split_n", n) }], (i) => i === 0 ? splitPick() : quadStart(), playerScope);
  }
  function quadMark() {
    let m = $("qmark");
    if (!quadList.length) {
      if (m) m.remove();
      return;
    }
    const el = $(["video", "video2", "video3", "video4"][quadSel]);
    if (!el) return;
    if (!m) {
      m = document.createElement("div");
      m.id = "qmark";
      m.style.cssText = "position:absolute;pointer-events:none;z-index:40;border:4px solid var(--accent);border-radius:6px;box-sizing:border-box";
      $("scr-player").appendChild(m);
    }
    m.style.left = el.offsetLeft + "px";
    m.style.top = el.offsetTop + "px";
    m.style.width = el.offsetWidth + "px";
    m.style.height = el.offsetHeight + "px";
  }
  function quadAt(ev) {
    const r = $("scr-player").getBoundingClientRect();
    const col = ev.clientX - r.left >= r.width / 2 ? 1 : 0, row = ev.clientY - r.top >= r.height / 2 ? 1 : 0;
    return Math.min(quadList.length - 1, row * 2 + col);
  }
  document.addEventListener("click", (ev) => {
    if (!quadList.length || quadPick >= 0 || !$("scr-player").contains(ev.target) || Nav.scope() !== $("scr-player")) return;
    ev.stopPropagation();
    ev.preventDefault();
    const k = quadAt(ev);
    if (k === quadSel) quadOpenList();
    else quadSelect(k);
  }, true);
  document.addEventListener("dblclick", (ev) => {
    if (!quadList.length || quadPick >= 0 || !$("scr-player").contains(ev.target)) return;
    ev.stopPropagation();
    ev.preventDefault();
    quadSel = quadAt(ev);
    quadFull();
  }, true);
  function quadOpenList() {
    quadPick = quadSel;
    splitPending = false;
    openSide();
  }
  function quadPicked(list, i) {
    const k = quadPick;
    quadPick = -1;
    const c = list[i];
    closeSide();
    if (!c || k < 0 || !quadList[k]) return quadBack();
    const done = () => {
      quadList[k] = { list, j: i };
      if (k === 0) {
        if (list !== shown) setShown(list);
        cur = shown.indexOf(c);
        if (cur < 0) cur = 0;
        playingCh = shown[cur];
        try {
          Store.saveLast({ pl: pl.id, group, name: c.name, url: c.url });
        } catch (x) {
        }
        Player.splitReplace(0, streamUrl(c));
      } else {
        if (k === 1) {
          splitList = list;
          split = i;
        }
        Player.splitReplace(k, c.url);
      }
      toast(dispName(c));
      splitRecheck();
      quadBack();
    };
    if (needsPin(c)) return checkPin(() => {
      unlocked.add(favKey(c));
      unlockedGroups.add(groupKey(c.group, c._pl));
      done();
    }, quadBack);
    done();
  }
  function quadBack() {
    Nav.setScope($("scr-player"), splitEnd, quadKeys);
    quadMark();
  }
  function canQuad() {
    return !!DESK && canSplit() && shown.length >= 3;
  }
  function quadCh(k) {
    const q = quadList[k];
    return q && q.list[q.j];
  }
  function quadStart() {
    const js = [cur];
    for (let k = 1; k < shown.length && js.length < 4; k++) {
      const j = (cur + k) % shown.length;
      if (!needsPin(shown[j])) js.push(j);
    }
    if (js.length < 2) {
      playerScope();
      return;
    }
    quadList = js.map((j) => ({ list: shown, j }));
    splitList = shown;
    split = quadList[1].j;
    splitMode = "web2";
    cancelPending();
    Radio.hide();
    $("bar").classList.add("hidden");
    Player.quad(quadList.map((q, k) => k === 0 ? streamUrl(shown[cur]) : q.list[q.j].url));
    quadSel = 0;
    quadPick = -1;
    Nav.setScope($("scr-player"), splitEnd, quadKeys);
    setTimeout(quadMark, 50);
    toast(quadList.map((q, k) => dispName(quadCh(k))).join("  |  "));
    splitRecheck();
  }
  function quadSelect(k) {
    if (!quadList.length) return;
    quadSel = (k + quadList.length) % quadList.length;
    Player.quadAudio(quadSel);
    quadMark();
    toast(dispName(quadCh(quadSel)));
  }
  function quadFull() {
    const q = quadList[quadSel], c = quadCh(quadSel);
    clearTimeout(splitCheck);
    splitRun++;
    split = -1;
    quadList = [];
    quadPick = -1;
    quadMark();
    Player.splitStop();
    playerScope();
    let i = shown.indexOf(c);
    if (i < 0 && q) {
      setShown(q.list);
      i = shown.indexOf(c);
    }
    play(i < 0 ? cur : i);
  }
  function quadKeys(e) {
    const k = e.keyCode;
    if (k === 37 || k === 39) {
      quadSelect(quadSel + (k === 39 ? 1 : -1));
      return true;
    }
    if (k === 38 || k === 427 || k === 40 || k === 428) {
      const up = k === 38 || k === 427;
      const q = quadList[quadSel];
      const busy = quadList.map((x, m) => m === quadSel ? null : quadCh(m));
      let j = q.j, guard = q.list.length;
      do {
        j = (j + (up ? 1 : -1) + q.list.length) % q.list.length;
      } while (guard-- > 0 && (busy.includes(q.list[j]) || needsPin(q.list[j])) && q.list.length > 1);
      if (needsPin(q.list[j]) || busy.includes(q.list[j])) return true;
      q.j = j;
      if (quadSel === 0) {
        cur = j;
        playingCh = shown[cur];
        try {
          Store.saveLast({ pl: pl.id, group, name: shown[cur].name, url: shown[cur].url });
        } catch (x) {
        }
        Player.splitReplace(0, streamUrl(shown[cur]));
      } else {
        if (quadSel === 1) split = j;
        Player.splitReplace(quadSel, q.list[j].url);
      }
      toast(dispName(q.list[j]));
      splitRecheck();
      return true;
    }
    if (k === 13) {
      if (e.repeat) {
        if (!quadOkLong) {
          quadOkLong = true;
          clearTimeout(quadOkT);
          quadFull();
        }
        return true;
      }
      quadOkLong = false;
      clearTimeout(quadOkT);
      quadOkT = setTimeout(() => {
        if (!quadOkLong && quadList.length) quadOpenList();
      }, 650);
      return true;
    }
    return ![27, 8, 10009, 461].includes(k);
  }
  Player.on("splitError", (e) => {
    if (split < 0) return;
    Store.addLog((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — " + t("split_watch") + " (" + splitMode + ")\n" + (e && e.msg || e));
    splitGiveUp(e && e.i);
  });
  function splitGiveUp(i) {
    if (splitMode === "multiview") {
      splitStart(splitList, split, "web2");
      return;
    }
    if (!Player.av) {
      const c = i === 1 ? splitList[split] : shown[cur];
      toast((c ? dispName(c) + ": " : "") + t("play_error"));
      return;
    }
    try {
      localStorage.setItem("lupo.noSplit", VERSION);
    } catch (e) {
    }
    splitEnd();
    doc(t("split_watch"), t("split_none"), playerScope);
  }
  function tvModel() {
    try {
      if (window.webapis && webapis.productinfo) return String(webapis.productinfo.getRealModel() || webapis.productinfo.getModel() || "");
    } catch (e) {
    }
    try {
      return String(tizen.systeminfo.getCapability("http://tizen.org/system/model_name") || "");
    } catch (e) {
    }
    return "";
  }
  const TV_MODEL = tvModel();
  const splitByModel = (() => {
    if (!Player.av) return !!window.lupoDesktop;
    let ver = 0;
    try {
      ver = parseFloat(tizen.systeminfo.getCapability("http://tizen.org/feature/platform.version")) || 0;
    } catch (e) {
    }
    if (ver && ver < 7) return false;
    const m = /[A-Z]U(\d{4})/.exec(TV_MODEL.toUpperCase());
    if (m && +m[1] < 8e3) return false;
    if (/^[A-Z]{2}\d{2}[A-Z]\d{4}/.test(TV_MODEL.toUpperCase())) return false;
    return true;
  })();
  function canSplit() {
    try {
      return splitByModel && (!Player.av || !localStorage.getItem("lupo.noSplit"));
    } catch (e) {
      return splitByModel;
    }
  }
  const SIZES = ["fit", "1:1", "5:4", "4:3", "3:2", "16:10", "16:9", "2:1", "21:9", "32:9", "3:4", "2:3", "9:16"];
  const SIZES_OLD = ["stretch", "zoom", "cinema"];
  function sizeLabel(k) {
    return k.indexOf(":") > 0 ? k : t("size_" + k);
  }
  function sizeAll() {
    try {
      return localStorage.getItem("size") || "16:9";
    } catch (e) {
      return "16:9";
    }
  }
  function sizeMap() {
    try {
      return JSON.parse(localStorage.getItem("lupo.sizeCh") || "{}");
    } catch (e) {
      return {};
    }
  }
  function sizeFor(c) {
    const m = c && !vod ? sizeMap()[favKey(c)] : null;
    return SIZES.includes(m) || SIZES_OLD.includes(m) ? m : sizeAll();
  }
  function sizeNow() {
    return sizeFor(playingCh);
  }
  function sizeSave(k) {
    if (playingCh && !vod) {
      const m = sizeMap();
      m[favKey(playingCh)] = k;
      const keys = Object.keys(m);
      if (keys.length > 400) delete m[keys[0]];
      try {
        localStorage.setItem("lupo.sizeCh", JSON.stringify(m));
      } catch (e) {
      }
    } else {
      try {
        localStorage.setItem("size", k);
      } catch (e) {
      }
    }
  }
  Player.setSize(sizeAll());
  function sizeMenu(back) {
    pick(t("size_title"), SIZES.map((k) => ({ label: sizeLabel(k), on: k === sizeNow() })), (i) => {
      sizeSave(SIZES[i]);
      Player.setSize(SIZES[i]);
      back();
    }, () => {
      Player.setSize(sizeNow());
      back();
    }, (i) => Player.setSize(SIZES[i]));
  }
  function toggleFav(c) {
    if (!c) return;
    const f = Store.favorites(), k = favKey(c);
    const on = !f.includes(k);
    Store.saveFavorites(on ? [...f, k] : f.filter((x) => x !== k));
    if (group === FAV || group === GFAV) setShown(inGroup(group));
    toast(t(on ? "fav_added" : "fav_removed"));
  }
  let cur = -1, prev = -1, barTimer = null, retryTimer = null;
  let prevCh = null, playingInfo = null;
  const sameCh = (a, b) => !!a && !!b && (a === b || a.name === b.name && a.url === b.url);
  function notePlay(c) {
    if (playingInfo && !sameCh(playingInfo.c, c)) prevCh = playingInfo;
    playingInfo = { c, g: group, pid: pl ? pl.id : null };
  }
  function goPrev() {
    const p = prevCh;
    if (!p || !pl) return false;
    if (p.pid !== pl.id) {
      const other = Store.playlists().find((x) => x.id === p.pid && !x.off);
      if (!other || !Store.channels(other.id)) return false;
      loadPlaylist(other, Store.channels(other.id));
    }
    if (group !== p.g) {
      group = p.g;
      setShown(inGroup(group));
    }
    let j = shown.findIndex((x) => sameCh(x, p.c));
    if (j < 0) {
      group = ALL;
      setShown(inGroup(ALL));
      j = shown.findIndex((x) => sameCh(x, p.c));
    }
    if (j < 0) return false;
    play(j);
    return true;
  }
  function cancelPending() {
    clearTimeout(retryTimer);
    clearTimeout(stallTimer);
    try {
      weakShow(false);
    } catch (e) {
    }
    clearInterval(webTrialT);
    webTrialC = null;
    startToken++;
  }
  function armRetry(c, url, late) {
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => {
      if (!(shown[cur] === c && !vod && split < 0 && screen === "player" && !Player.isPlaying()) || Yt.on()) return;
      if (netDown) return;
      if (!late && Player.isOpening && Player.isOpening()) return armRetry(c, url, true);
      startChannel(c, url);
    }, late ? 13e3 : 7e3);
  }
  let arch = null, archT0 = 0, pendingSeek = 0, seekTimer = null;
  function streamUrl(c) {
    archT0 = Date.now();
    if (!arch && OkLive.viaProxy(c.url)) return OkLive.proxyUrl(c.url);
    if (!arch && OkLive.isMark(c.url)) {
      Player.setUa(OkLive.UA);
      return OkLive.fresh(c.url) || c.url;
    }
    Player.setUa(c.ua);
    return arch ? Catchup.url(c, arch.p, arch.from) || c.url : c.url;
  }
  const OkLive = (() => {
    const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
    const KEEP = 6 * 3600 * 1e3, cache = /* @__PURE__ */ new Map(), failed = /* @__PURE__ */ new Map();
    function ytId(u) {
      u = String(u || "").split("|")[0].trim();
      let m;
      if (m = /^yt:\/\/\/?(.+?)\/?$/i.exec(u)) return m[1];
      if (!(m = /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be)\/(.*)$/i.exec(u))) return null;
      const rest = m[1];
      if (m = /(?:^|[?&])v=([A-Za-z0-9_-]{11})/.exec(rest)) return m[1];
      if (m = /^(?:embed\/|live\/|shorts\/)?([A-Za-z0-9_-]{11})(?:[?\/#].*)?$/.exec(rest)) return m[1];
      if (m = /^channel\/(UC[A-Za-z0-9_-]{22})(?:\/live)?\/?(?:[?#].*)?$/.exec(rest)) return "channel/" + m[1];
      return null;
    }
    const isMark = (u) => /^(ok|vk):\/\//i.test(u || "");
    const fresh = (u) => {
      const h = cache.get(u);
      return h && Date.now() - h.t < KEEP ? h.u : null;
    };
    const unesc = (x) => x.split("\\/").join("/").split("\\u0026").join("&");
    let lastErr = "";
    function postXhr(url, body) {
      return new Promise((res, rej) => {
        const x = new XMLHttpRequest();
        x.open("POST", url, true);
        x.setRequestHeader("Content-Type", "application/x-www-form-urlencoded");
        x.setRequestHeader("X-Requested-With", "XMLHttpRequest");
        x.timeout = 15e3;
        x.onload = () => x.status >= 200 && x.status < 300 ? res(x.responseText) : rej(new Error("XHR HTTP " + x.status));
        x.onerror = () => rej(new Error("XHR network error"));
        x.ontimeout = () => rej(new Error("XHR timeout"));
        x.send(body);
      });
    }
    async function post(url, body) {
      try {
        const r = await fetch(url, {
          method: "POST",
          credentials: "omit",
          cache: "no-store",
          headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Requested-With": "XMLHttpRequest" },
          body
        });
        if (!r.ok) throw new Error("HTTP " + r.status);
        return await r.text();
      } catch (e) {
        lastErr = "fetch: " + (e && e.message || e);
        try {
          return await postXhr(url, body);
        } catch (e2) {
          lastErr += "; " + (e2 && e2.message || e2);
          throw e2;
        }
      }
    }
    async function resolve(mark) {
      let m, x = null;
      lastErr = "";
      if (m = /^ok:\/\/(\d+)$/i.exec(mark)) {
        const t2 = await post("https://ok.ru/dk?cmd=videoPlayerMetadata&mid=" + m[1], "");
        x = /"hlsMasterPlaylistUrl"\s*:\s*"([^"]+)"/.exec(t2);
      } else if (m = /^vk:\/\/(-?\d+_\d+)$/i.exec(mark)) {
        const t2 = await post("https://vkvideo.ru/al_video.php?act=show", "act=show&al=1&video=" + m[1] + "&autoplay=0");
        x = /"hls_live"\s*:\s*"([^"]+)"/.exec(t2) || /"hls"\s*:\s*"([^"]+)"/.exec(t2);
      }
      const u = x ? unesc(x[1]) : null;
      if (!x && !lastErr) lastErr = "no address in reply";
      if (u) {
        cache.set(mark, { u, t: Date.now() });
        failed.delete(mark);
      } else failed.set(mark, Date.now());
      return u;
    }
    const PROXY = "https://lupo-okproxy.kobozevmark.workers.dev/p?m=";
    const viaProxy = (u) => !DESK && isMark(u);
    const proxyUrl = (u) => PROXY + encodeURIComponent(String(u).split("|")[0]) + "&x=.m3u8";
    const needs = (u) => !viaProxy(u) && isMark(u) && !fresh(u) && Date.now() - (failed.get(u) || 0) > 2e4;
    function embedQuery(url) {
      const u = String(url || "").split("|")[0].trim();
      const mx = /^https?:\/\/lupoplayer\.com\/yt\?m=([a-z0-9-]{2,30})$/i.exec(u);
      if (mx) return "m=" + mx[1].toLowerCase();
      const sr = /^https?:\/\/lupoplayer\.com\/yt\?s=([a-z0-9-]{2,30})$/i.exec(u);
      if (sr) return "s=" + sr[1].toLowerCase();
      const pl2 = /^https?:\/\/(?:www\.|m\.)?youtube\.com\/playlist\?(?:.*&)?list=([A-Za-z0-9_-]{10,64})/i.exec(u);
      if (pl2) return "l=" + pl2[1];
      const w = ytId(u);
      if (w) return w.indexOf("channel/") === 0 ? "c=" + w.slice(8) : /^[A-Za-z0-9_-]{11}$/.test(w) ? "v=" + w : null;
      let m;
      if (m = /^https?:\/\/(?:www\.|m\.|player\.)?twitch\.tv\/(?:\?channel=)?([A-Za-z0-9_]{3,25})\/?(?:[?#].*)?$/i.exec(u)) return "tw=" + m[1].toLowerCase();
      if (m = /^https?:\/\/(?:www\.)?(?:dailymotion\.com\/(?:embed\/)?video\/|dai\.ly\/)([A-Za-z0-9]{5,12})/i.exec(u)) return "dm=" + m[1];
      return null;
    }
    return { UA, ytId, embedQuery, isMark, fresh, needs, resolve, viaProxy, proxyUrl, err: () => lastErr };
  })();
  let okToken = 0;
  let ytList = false, ytListT = null;
  const Yt = /* @__PURE__ */ (() => {
    let fr = null, on = false;
    function show2(what) {
      if (!/^(v|c|l|m|s|tw|dm)=[A-Za-z0-9_-]+$/.test(what)) return;
      if (!fr) {
        fr = document.createElement("iframe");
        fr.id = "yt-frame";
        fr.setAttribute("allow", "autoplay; encrypted-media; fullscreen");
        fr.setAttribute("tabindex", "-1");
        fr.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;border:0;background:#000;pointer-events:none";
        const v = $("video");
        v.parentNode.insertBefore(fr, v.nextSibling);
      }
      fr.src = "https://lupoplayer.com/yt?" + what;
      fr.style.display = "";
      on = true;
    }
    function hide() {
      ytList = false;
      clearTimeout(ytListT);
      if (!on || !fr) return;
      on = false;
      fr.src = "about:blank";
      fr.style.display = "none";
    }
    function cmd(c, arg) {
      try {
        if (on && fr && fr.contentWindow) fr.contentWindow.postMessage({ lupo: c, arg }, "https://lupoplayer.com");
      } catch (e) {
      }
    }
    return { show: show2, hide, cmd, on: () => on };
  })();
  {
    const ps = Player.stop;
    Player.stop = function() {
      Yt.hide();
      return ps.apply(this, arguments);
    };
  }
  function playArchive(i, p) {
    const c = shown[i];
    if (!c || !Catchup.available(c, p)) {
      toast(t("archive_none"));
      return false;
    }
    play(i, { p });
    toast(t("archive_now", p.t));
    return true;
  }
  function liveRewind() {
    const c = shown[cur];
    if (!c || split >= 0 || !Catchup.has(c)) return false;
    const at = Date.now() - 3e4;
    const p = Epg.list(c).find((x) => x.s <= at && at < x.e);
    if (!p || !Catchup.available(c, p)) return false;
    play(cur, { p, from: at });
    toast("⏪  " + t("seek_seconds", "−30"));
    return true;
  }
  function archPos() {
    return arch ? arch.from + (Player.pos() || Date.now() - archT0) : Date.now();
  }
  function seekBy(sec) {
    pendingSeek += sec;
    toast((pendingSeek >= 0 ? "⏩  " : "⏪  ") + t("seek_seconds", (pendingSeek >= 0 ? "+" : "−") + Math.abs(pendingSeek)));
    clearTimeout(seekTimer);
    seekTimer = setTimeout(() => {
      if (!arch) {
        pendingSeek = 0;
        return;
      }
      const p = arch.p;
      if (pendingSeek > 0 && p.e > Date.now() && archPos() + pendingSeek * 1e3 >= Date.now() - 6e4) {
        pendingSeek = 0;
        archResume(0);
        return;
      }
      const target = Math.min(Date.now() - 6e4, Math.max(p.s, Math.min(Math.max(p.s, p.e - 6e4), archPos() + pendingSeek * 1e3)));
      pendingSeek = 0;
      play(cur, { p, from: target });
    }, 700);
  }
  let reconnects = [], stallTimer = null;
  try {
    if (localStorage.getItem("lupo.webReset") !== "35") {
      localStorage.removeItem("lupo.webEngine");
      localStorage.setItem("lupo.webReset", "35");
    }
  } catch (e) {
  }
  function webList() {
    try {
      return JSON.parse(localStorage.getItem("lupo.webEngine") || "[]");
    } catch (e) {
      return [];
    }
  }
  const WEB_FIRST = /^https?:\/\/live\.uspeh\.my\//i;
  function webEngine(c) {
    return !!c && Player.native && (webList().includes(favKey(c)) || WEB_FIRST.test(String(c.url || "")));
  }
  function setWeb(c, on) {
    const l = webList().filter((k) => k !== favKey(c));
    if (on) l.push(favKey(c));
    try {
      localStorage.setItem("lupo.webEngine", JSON.stringify(l.slice(-300)));
    } catch (e) {
    }
  }
  function startTagged(c, url, opts) {
    Player.setTag({ k: favKey(c), n: c.name });
    Player.setSize(sizeFor(c));
    Player.start(url, opts);
    webTrial(c, !!(opts && opts.web));
    if (opts && opts.web && !vod) probeStream(c, c.url);
  }
  let webTrialT = null, webTrialC = null;
  function webTrial(c, web) {
    if (web && webTrialC === c) return;
    clearInterval(webTrialT);
    webTrialC = null;
    if (!web || !Player.native || webFailed.has(favKey(c))) return;
    webTrialC = c;
    let n = 0, smooth = 0, last = Player.pos();
    webTrialT = setInterval(() => {
      if (vod || arch || split >= 0 || shown[cur] !== c || !webEngine(c)) {
        clearInterval(webTrialT);
        webTrialC = null;
        return;
      }
      const p = Player.usingWeb() ? Player.pos() : last, d = p - last;
      last = p;
      if (d >= 400 && d <= 1600) smooth++;
      if (++n < 30 && smooth < 8) return;
      clearInterval(webTrialT);
      webTrialC = null;
      if (smooth < 8) webCant(c, "no steady playback in 30 s (" + smooth + " s)");
    }, 1e3);
  }
  function webCant(c, msg) {
    setWeb(c, false);
    webFailed.add(favKey(c));
    if (WEB_CANT.test(msg)) setNoWeb(c);
    if (manualAudio && manualAudio.c === c) {
      manualAudio = null;
      toast(t("audio_tv_cant"));
    }
    Store.addNote((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — " + c.name + "\nhls.js: " + msg + " → AVPlay");
    cancelPending();
    startChannel(c, streamUrl(c));
  }
  const webFailed = /* @__PURE__ */ new Set();
  function noWebList() {
    try {
      return JSON.parse(localStorage.getItem("lupo.noWeb") || "[]");
    } catch (e) {
      return [];
    }
  }
  function noWeb(c) {
    return !!c && noWebList().includes(favKey(c));
  }
  function setNoWeb(c) {
    const l = noWebList().filter((k) => k !== favKey(c));
    l.push(favKey(c));
    try {
      localStorage.setItem("lupo.noWeb", JSON.stringify(l.slice(-300)));
    } catch (e) {
    }
  }
  const WEB_CANT = /bufferAppend|bufferAddCodec|IncompatibleCodecs/i;
  function noTrackList() {
    try {
      return JSON.parse(localStorage.getItem("lupo.noTrack") || "[]");
    } catch (e) {
      return [];
    }
  }
  function toWebEngine(c, why) {
    if (onVariant === c) {
      onVariant = null;
      const l = noVariant().filter((k) => k !== favKey(c));
      l.push(favKey(c));
      try {
        localStorage.setItem("lupo.noVariant", JSON.stringify(l.slice(-300)));
      } catch (e) {
      }
      Store.addNote((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — " + c.name + "\n" + why + " (one variant)");
      if (webEngine(c)) {
        reconnects = [];
        cancelPending();
        startTagged(c, streamUrl(c), { web: true });
        return true;
      }
    }
    if (!Player.native || webEngine(c) || arch || webFailed.has(favKey(c)) || noWeb(c)) return false;
    setWeb(c, true);
    reconnects = [];
    Store.addNote((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — " + c.name + "\n" + why + " → hls.js");
    cancelPending();
    startTagged(c, streamUrl(c), { web: true });
    return true;
  }
  const seqChecked = /* @__PURE__ */ new Map();
  const altAudio = /* @__PURE__ */ new Set();
  let manualAudio = null;
  function audioViaWeb(c, tr, i) {
    manualAudio = { c, lang: tr.lang || "", i };
    setWeb(c, true);
    reconnects = [];
    Store.addNote((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — " + c.name + "\naudio track → hls.js");
    cancelPending();
    $("pl-spinner").classList.remove("hidden");
    startTagged(c, streamUrl(c), { web: true });
  }
  function setAudioTrack(i, auto) {
    const c = shown[cur], list = Player.audioTracks();
    if (c && !vod && !arch && split < 0 && Player.av && !Player.usingWeb() && (altAudio.has(c.url) || noTrackList().includes(favKey(c))) && list[i] && !list[i].on) {
      if (!webFailed.has(favKey(c)) && !noWeb(c)) {
        audioViaWeb(c, list[i], i);
        return;
      }
      if (!auto) toast(t("audio_tv_cant"));
      return;
    }
    Player.setAudio(i);
  }
  async function hlsKind(url) {
    const get = async (u) => {
      const r2 = await Promise.race([fetch(u, { cache: "no-store" }), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 3e3))]);
      if (!r2.ok) throw new Error("HTTP " + r2.status);
      return { text: await r2.text(), url: r2.url || u };
    };
    let r = await get(url), audio = null;
    const alt = (r.text.match(/#EXT-X-MEDIA:[^\n]*TYPE=AUDIO[^\n]*URI=/g) || []).length >= 2;
    if (/#EXT-X-STREAM-INF/.test(r.text)) {
      const lines = r.text.split(/\r?\n/), vars = [];
      lines.forEach((l, i) => {
        if (!l.startsWith("#EXT-X-STREAM-INF")) return;
        const uri = lines.slice(i + 1).find((x) => x && !x.startsWith("#"));
        if (uri) vars.push({ bw: +((/[^-]BANDWIDTH=(\d+)/.exec(l) || [])[1] || 0), audio: /CODECS="[^"]*mp4a/i.test(l) && !/avc|hvc|hev|vp0?9|av01/i.test(l) && !/RESOLUTION=/i.test(l), uri: uri.trim() });
      });
      if (!vars.length) return { big: false, audio: null, alt };
      const best = vars.slice().sort((x, y) => y.bw - x.bw)[0];
      const vurl = new URL(best.uri, r.url).href;
      if (vars.every((v) => v.audio)) audio = vurl;
      r = await get(vurl);
    }
    const m = /#EXT-X-MEDIA-SEQUENCE:\s*(\d+)/.exec(r.text);
    return { big: !!m && (m[1].length > 10 || Number(m[1]) > 2147483647), audio, alt };
  }
  function tsPmt(u) {
    let pmtPid = -1;
    for (let p = 0; p + 188 <= u.length; p += 188) {
      if (u[p] !== 71) return null;
      const pid = (u[p + 1] & 31) << 8 | u[p + 2], afc = u[p + 3] >> 4 & 3;
      let o = p + 4;
      if (afc & 2) o += 1 + u[o];
      if (!(afc & 1) || !(u[p + 1] & 64) || o >= p + 180) continue;
      o += 1 + u[o];
      const sl = (u[o + 1] & 15) << 8 | u[o + 2], end = Math.min(o + 3 + sl - 4, p + 188);
      if (pid === 0 && pmtPid < 0) {
        for (let k = o + 8; k + 4 <= end; k += 4) if (u[k] << 8 | u[k + 1]) {
          pmtPid = (u[k + 2] & 31) << 8 | u[k + 3];
          break;
        }
      } else if (pid === pmtPid && u[o] === 2) {
        const r = { audio: [], dvb: 0 };
        let k = o + 12 + ((u[o + 10] & 15) << 8 | u[o + 11]);
        while (k + 5 <= end) {
          const st = u[k], il = (u[k + 3] & 15) << 8 | u[k + 4];
          let ac3 = false, dvb2 = false;
          for (let d = k + 5; d + 2 <= Math.min(k + 5 + il, end); d += 2 + u[d + 1]) {
            if (u[d] === 89) dvb2 = true;
            if (u[d] === 106 || u[d] === 122) ac3 = true;
          }
          if (st === 3 || st === 4 || st === 15 || st === 17 || st === 129 || st === 135) r.audio.push(st);
          else if (st === 6 && ac3) r.audio.push(129);
          else if (st === 6 && dvb2) r.dvb++;
          k += 5 + il;
        }
        return r;
      }
    }
    return null;
  }
  async function headBytes(url, max) {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 8e3);
    try {
      const r = await fetch(url, { cache: "no-store", headers: { Range: "bytes=0-" + (max - 1) }, signal: ctl.signal });
      if (!r.ok) return null;
      if (!r.body || !r.body.getReader) return new Uint8Array(await r.arrayBuffer()).subarray(0, max);
      const rd = r.body.getReader(), parts = [];
      let n = 0;
      while (n < max) {
        const x = await rd.read();
        if (x.done) break;
        parts.push(x.value);
        n += x.value.length;
      }
      const u = new Uint8Array(n);
      let o = 0;
      parts.forEach((x) => {
        u.set(x, o);
        o += x.length;
      });
      return u.subarray(0, max);
    } catch (e) {
      return null;
    } finally {
      clearTimeout(tm);
      ctl.abort();
    }
  }
  async function hlsParts(url) {
    const get = async (u) => {
      const r2 = await Promise.race([fetch(u, { cache: "no-store" }), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 5e3))]);
      if (!r2.ok) throw new Error("HTTP " + r2.status);
      return { text: await r2.text(), url: r2.url || u };
    };
    let r = await get(url), aseg = null;
    const am = /#EXT-X-MEDIA:[^\n]*TYPE=AUDIO[^\n]*URI="([^"]+)"/.exec(r.text);
    if (am) {
      try {
        const ar = await get(new URL(am[1], r.url).href);
        const as = ar.text.split(/\r?\n/).filter((x) => x.trim() && !x.startsWith("#"));
        if (as.length) aseg = new URL(as[Math.max(0, as.length - 2)].trim(), ar.url).href;
      } catch (e) {
      }
    }
    if (/#EXT-X-STREAM-INF/.test(r.text)) {
      const lines = r.text.split(/\r?\n/), vars = [];
      lines.forEach((l, i) => {
        if (!l.startsWith("#EXT-X-STREAM-INF")) return;
        const uri = lines.slice(i + 1).find((x) => x && !x.startsWith("#"));
        if (uri) vars.push({ bw: +((/[^-]BANDWIDTH=(\d+)/.exec(l) || [])[1] || 0), uri: uri.trim() });
      });
      if (!vars.length) return null;
      r = await get(new URL(vars.sort((x, y) => y.bw - x.bw)[0].uri, r.url).href);
    }
    const segs = r.text.split(/\r?\n/).filter((x) => x.trim() && !x.startsWith("#"));
    if (!segs.length) return null;
    return { media: r.url, seg: new URL(segs[Math.max(0, segs.length - 2)].trim(), r.url).href, aseg };
  }
  const streamInfo = /* @__PURE__ */ new Map();
  function probeStream(c, url) {
    if (!Player.av || arch || !/m3u8/i.test(url) || streamInfo.has(c.url) || noWeb(c)) return;
    streamInfo.set(c.url, null);
    hlsParts(url).then((p) => p && headBytes(p.aseg || p.seg, 131072)).then((u) => {
      const info = u && tsPmt(u);
      if (!info) return;
      streamInfo.set(c.url, info);
      if (!(info.audio.length > 0 && info.audio.every((x) => x === 3 || x === 4)) || noWeb(c)) return;
      if (webEngine(c) && Player.usingWeb() && shown[cur] === c && !vod && split < 0) webCant(c, "MPEG audio in the stream (IncompatibleCodecs)");
      else {
        setNoWeb(c);
        if (webEngine(c)) setWeb(c, false);
      }
    }).catch(() => {
    });
  }
  const dvb = { c: null, tok: 0, poll: null, tick: null, q: [], d: [], canvas: null, shown: 0, clearAt: 0, tl: /* @__PURE__ */ new Map(), D: null, wait: [] };
  const dvbCount = /* @__PURE__ */ new Map();
  function chSub() {
    try {
      return JSON.parse(localStorage.getItem("lupo.chSub") || "{}") || {};
    } catch (e) {
      return {};
    }
  }
  function saveChSub(c, i) {
    const m = chSub(), k = favKey(c);
    delete m[k];
    m[k] = i;
    const keys = Object.keys(m);
    keys.slice(0, Math.max(0, keys.length - 500)).forEach((x) => delete m[x]);
    try {
      localStorage.setItem("lupo.chSub", JSON.stringify(m));
    } catch (e) {
    }
  }
  function dvbWant(c) {
    const v = chSub()[favKey(c)];
    if (typeof v === "number") return v;
    if (!Store.subs()) return -1;
    const n = dvbCount.get(c.url) || 0;
    for (let i = 0; i < n; i++) if (dvbLang(c, i) === code(Store.subs())) return i;
    return 0;
  }
  const dvbPmtLang = /* @__PURE__ */ new Map();
  function chSubLang() {
    try {
      return JSON.parse(localStorage.getItem("lupo.chSubLang") || "{}") || {};
    } catch (e) {
      return {};
    }
  }
  function dvbLang(c, i) {
    const l = code((dvbPmtLang.get(c.url) || [])[i] || "");
    if (l && !/^(int|und|mis|mul|qaa|zxx|unk)$/.test(l)) return l;
    return (chSubLang()[favKey(c)] || [])[i] || "";
  }
  function dvbSaveLang(c, i, l) {
    const m = chSubLang(), k = favKey(c), arr = m[k] || [];
    arr[i] = l;
    delete m[k];
    m[k] = arr;
    const keys = Object.keys(m);
    keys.slice(0, Math.max(0, keys.length - 500)).forEach((x) => delete m[x]);
    try {
      localStorage.setItem("lupo.chSubLang", JSON.stringify(m));
    } catch (e) {
    }
  }
  function dvbScript(q) {
    const w = q.w, h = q.h, d = q.data, rows = new Array(h).fill(0);
    let tot = 0;
    for (let y = 0; y < h; y++) {
      let n = 0;
      for (let x = 0, i = y * w * 4; x < w; x++, i += 4) if (d[i + 3] > 128 && d[i] + d[i + 1] + d[i + 2] > 384) n++;
      rows[y] = n;
      tot += n;
    }
    if (tot < 200) return "";
    const mx = Math.max(...rows);
    let t2 = 0, b = h - 1;
    while (rows[t2] < mx * 0.03) t2++;
    while (rows[b] < mx * 0.03) b--;
    let ct = t2, cb = b;
    while (rows[ct] < mx * 0.5) ct++;
    while (rows[cb] < mx * 0.5) cb--;
    if (cb - ct < 3) return "";
    let asc = 0, desc = 0, core = 0;
    for (let y = t2; y < ct; y++) asc += rows[y];
    for (let y = cb + 1; y <= b; y++) desc += rows[y];
    for (let y = ct; y <= cb; y++) core += rows[y];
    const coreH = (cb - ct + 1) / (b - t2 + 1), top2 = (rows[ct] + rows[ct + 1]) / 2 / (core / (cb - ct + 1));
    if (coreH > 0.66 && top2 > 1.45) return "he";
    if (coreH >= 0.45 && coreH <= 0.7 && top2 < 1.5 && asc / tot < 0.14 && desc / tot < 0.12) return "ru";
    return "";
  }
  const DVB_DESK = !!window.lupoDesktop;
  function dvbCan(c) {
    return DVB_DESK ? !!c && !vod && !arch && split < 0 : !!c && Player.av && !Player.usingWeb() && !vod && !arch && split < 0 && /m3u8/i.test(c.url) && onVariant !== c;
  }
  function dvbHide() {
    if (dvb.canvas) dvb.canvas.style.display = "none";
    dvb.shown = 0;
    dvb.clearAt = 0;
  }
  function dvbStop() {
    dvb.tok++;
    window.__lupoDvbSeg = null;
    clearInterval(dvb.poll);
    clearInterval(dvb.tick);
    dvb.c = null;
    dvb.q = [];
    dvb.d = [];
    dvb.wait = [];
    dvbHide();
  }
  function dvbRead(f) {
    let letters = 0;
    f.rects.forEach((r) => {
      let left = r.w, right = -1;
      for (let y = 0; y < r.h; y += 2) {
        const row = y * r.w * 4;
        for (let x = 0; x < left; x++) if (r.data[row + x * 4 + 3] > 40) {
          left = x;
          break;
        }
        for (let x = r.w - 1; x > right; x--) if (r.data[row + x * 4 + 3] > 40) {
          right = x;
          break;
        }
      }
      if (right >= left) letters += (right - left + 1) / (Math.max(r.h, 20) * 0.5);
    });
    return Math.min(Math.max(1 + letters / 14, 1.5), 7, f.timeout > 0 ? Math.max(f.timeout, 1.5) : 7);
  }
  function dvbDraw(f) {
    if (!dvb.canvas) {
      const cv2 = dvb.canvas = document.createElement("canvas");
      cv2.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;display:none";
      const box = $("subs");
      box.parentNode.insertBefore(cv2, box);
    }
    const cv = dvb.canvas;
    if (cv.width !== f.w || cv.height !== f.h) {
      cv.width = f.w;
      cv.height = f.h;
    }
    const g = cv.getContext("2d");
    g.clearRect(0, 0, cv.width, cv.height);
    f.rects.forEach((r) => g.putImageData(new ImageData(r.data, r.w, r.h), r.x, r.y));
    cv.style.display = "";
  }
  function dvbList(text, base) {
    const L = text.split(/\r?\n/), out = [];
    let seq = +((/#EXT-X-MEDIA-SEQUENCE:\s*(\d+)/.exec(text) || [])[1] || 0), t2 = null, dur = 0;
    for (let i = 0; i < L.length; i++) {
      const l = L[i].trim();
      if (l.startsWith("#EXT-X-PROGRAM-DATE-TIME:")) {
        const x = Date.parse(l.slice(25));
        if (!isNaN(x)) t2 = x / 1e3;
      } else if (l.startsWith("#EXTINF:")) dur = parseFloat(l.slice(8)) || 0;
      else if (l && !l.startsWith("#")) {
        if (t2 === null) t2 = dvb.tl.has(seq) ? dvb.tl.get(seq) : dvb.tl.size ? Math.max(...dvb.tl.values()) + dur : 0;
        dvb.tl.set(seq, t2);
        out.push({ key: seq, url: new URL(l, base).href, start: t2, dur });
        t2 += dur;
        seq++;
      }
    }
    if (dvb.tl.size > 400) [...dvb.tl.keys()].slice(0, dvb.tl.size - 200).forEach((k) => dvb.tl.delete(k));
    return out;
  }
  function dvbNow() {
    const li = Player.liveInfo(), m = /(-?\d+)\D+(-?\d+)/.exec(li.live || "");
    if (m && +m[2] > +m[1] && dvb.D !== null) {
      dvb.mode = "live";
      return dvb.D + li.ct / 1e3;
    }
    dvb.mode = "lag";
    return dvb.edge ? dvb.edge + (Date.now() - dvb.edgeAt) / 1e3 - 3 * (dvb.target || 6) : -1;
  }
  function dvbBegin(c) {
    dvbStop();
    const want = dvbWant(c);
    if (want < 0 || !dvbCan(c) || dvbCount.get(c.url) === 0) return;
    const my = dvb.tok;
    if (DVB_DESK) return dvbBeginDesk(c, want, my);
    dvb.c = c;
    dvb.tl = /* @__PURE__ */ new Map();
    dvb.edge = 0;
    dvb.mode = "";
    dvb.D = null;
    dvb.d = [];
    const seen = /* @__PURE__ */ new Set(), tries = /* @__PURE__ */ new Map();
    let media = null, info = null, dem = null, dec = null, busy = false, vref = null, sel = 0, votes = [], relang = false;
    const step = async () => {
      if (busy || my !== dvb.tok) return;
      busy = true;
      try {
        if (!media) {
          const p = await hlsParts(c.url);
          if (!p) return;
          media = p.media;
        }
        const r = await fetch(media, { cache: "no-store" });
        if (!r.ok || my !== dvb.tok) return;
        const text = await r.text(), list = dvbList(text, r.url || media);
        if (!list.length) return;
        dvb.target = +((/#EXT-X-TARGETDURATION:\s*(\d+)/.exec(text) || [])[1] || 6);
        const last = list[list.length - 1];
        dvb.edge = last.start + last.dur;
        dvb.edgeAt = Date.now();
        const lw = /(-?\d+)\D+(-?\d+)/.exec(Player.liveInfo().live || "");
        if (lw && +lw[2] > +lw[1]) {
          const d = +(dvb.edge - +lw[2] / 1e3).toFixed(2);
          dvb.d.push(d);
          if (dvb.D === null || d < dvb.D) dvb.D = d;
        }
        for (const s of list) {
          if (seen.has(s.key)) continue;
          let u = null;
          try {
            const sr = await fetch(s.url, { cache: "no-store" });
            if (sr.ok) u = new Uint8Array(await sr.arrayBuffer());
          } catch (e) {
          }
          if (my !== dvb.tok) return;
          if (!u) {
            const n = (tries.get(s.key) || 0) + 1;
            tries.set(s.key, n);
            if (n >= 3) seen.add(s.key);
            break;
          }
          seen.add(s.key);
          if (!info) {
            info = DvbSub.pmt(u);
            if (!info) continue;
            dvbCount.set(c.url, info.subs.length);
            dvbPmtLang.set(c.url, info.subs.map((x) => x.lang));
            if (!info.subs.length) {
              dvbStop();
              return;
            }
            if (dvbWant(c) !== want) {
              dvbBegin(c);
              return;
            }
            sel = Math.min(want, info.subs.length - 1);
            dem = info.subs.map((x) => DvbSub.demuxer(x.pid));
            dec = info.subs.map(() => DvbSub.decoder());
            votes = info.subs.map((x, i) => dvbLang(c, i) ? null : { he: 0, ru: 0, n: 0 });
          }
          const vp = DvbSub.firstPts(u, info.video);
          if (vp >= 0) vref = { pts: vp, t: s.start };
          if (!vref) continue;
          dem.forEach((dm, k) => dm.push(u).forEach((pes) => {
            if (pes.pts < 0) return;
            let dt = (pes.pts - vref.pts) / 9e4;
            if (dt > 47e3) dt -= 95443.7;
            else if (dt < -47e3) dt += 95443.7;
            dec[k].feed(pes.data, pes.pts).forEach((f) => {
              if (k === sel) dvb.q.push({ T: vref.t + dt, f });
              const v = votes[k];
              if (!v) return;
              f.rects.forEach((r2) => {
                const s2 = dvbScript(r2);
                v.n++;
                if (s2) v[s2]++;
              });
              const l = v.n >= 8 && v.he >= v.n * 0.6 ? "he" : v.n >= 8 && v.ru >= v.n * 0.6 ? "ru" : "";
              if (l) {
                dvbSaveLang(c, k, l);
                votes[k] = null;
                relang = true;
              } else if (v.n >= 60) votes[k] = null;
            });
          }));
          if (relang) {
            relang = false;
            if (dvbWant(c) !== want) {
              dvbBegin(c);
              return;
            }
          }
          if (dvb.q.length > 200) dvb.q.splice(0, dvb.q.length - 200);
        }
      } catch (e) {
      } finally {
        busy = false;
      }
    };
    step();
    dvb.poll = setInterval(step, 2500);
    dvb.tick = setInterval(() => {
      if (my !== dvb.tok) return;
      if (shown[cur] !== c || !dvbCan(c)) {
        dvbStop();
        return;
      }
      const now = dvbNow();
      if (now < 0) return;
      while (dvb.q.length && dvb.q[0].T <= now) {
        const x = dvb.q.shift();
        if (x.f.rects.length && now - x.T < 6) dvb.wait.push(x.f);
      }
      if (dvb.wait.length && (!dvb.shown || now >= dvb.shown + (dvb.wait.length > 1 ? 0.7 : 1.2))) {
        const f = dvb.wait.shift();
        dvbDraw(f);
        dvb.shown = now;
        dvb.clearAt = now + dvbRead(f);
      }
      if (dvb.shown && now >= dvb.clearAt && !dvb.wait.length) dvbHide();
    }, 200);
  }
  function dvbBeginDesk(c, want, my) {
    dvb.c = c;
    dvb.q = [];
    dvb.wait = [];
    let info = null, dem = null, dec = null, sel = 0, votes = [], relang = false;
    window.__lupoDvbSeg = (u, cc, ctl) => {
      if (my !== dvb.tok) return;
      try {
        if (!info) {
          info = DvbSub.pmt(u);
          if (!info) return;
          dvbCount.set(c.url, info.subs.length);
          dvbPmtLang.set(c.url, info.subs.map((x) => x.lang));
          if (!info.subs.length) {
            dvbStop();
            return;
          }
          if (dvbWant(c) !== want) {
            setTimeout(() => {
              if (my === dvb.tok) dvbBegin(c);
            }, 0);
            return;
          }
          sel = Math.min(want, info.subs.length - 1);
          dem = info.subs.map((x) => DvbSub.demuxer(x.pid));
          dec = info.subs.map(() => DvbSub.decoder());
          votes = info.subs.map((x, i) => dvbLang(c, i) ? null : { he: 0, ru: 0, n: 0 });
        }
        dem.forEach((dm, k) => dm.push(u).forEach((pes) => {
          if (pes.pts < 0) return;
          dec[k].feed(pes.data, pes.pts).forEach((f) => {
            if (k === sel) dvb.q.push({ pts: pes.pts, cc, ctl, f });
            const v = votes[k];
            if (!v) return;
            f.rects.forEach((r) => {
              const sc = dvbScript(r);
              v.n++;
              if (sc) v[sc]++;
            });
            const l = v.n >= 8 && v.he >= v.n * 0.6 ? "he" : v.n >= 8 && v.ru >= v.n * 0.6 ? "ru" : "";
            if (l) {
              dvbSaveLang(c, k, l);
              votes[k] = null;
              relang = true;
            } else if (v.n >= 60) votes[k] = null;
          });
        }));
        if (relang) {
          relang = false;
          if (dvbWant(c) !== want) {
            setTimeout(() => {
              if (my === dvb.tok) dvbBegin(c);
            }, 0);
            return;
          }
        }
        if (dvb.q.length > 300) dvb.q.splice(0, dvb.q.length - 300);
      } catch (e) {
      }
    };
    dvb.tick = setInterval(() => {
      if (my !== dvb.tok) return;
      if (shown[cur] !== c || !dvbCan(c)) {
        dvbStop();
        return;
      }
      const v = $("video"), now = v.currentTime;
      dvb.q.forEach((x) => {
        if (x.T !== void 0) return;
        const o = x.ctl && x.ctl.off ? x.ctl.off[x.cc] : void 0;
        if (typeof o !== "number") return;
        let tt = x.pts / 9e4 - o;
        if (tt < -3600) tt += 95443.7;
        x.T = tt;
      });
      const ready = dvb.q.filter((x) => x.T !== void 0 && x.T <= now).sort((a, b) => a.T - b.T);
      if (ready.length) dvb.q = dvb.q.filter((x) => ready.indexOf(x) < 0);
      ready.forEach((x) => {
        if (x.f.rects.length && now - x.T < 6) dvb.wait.push(x.f);
      });
      if (dvb.wait.length && (!dvb.shown || now >= dvb.shown + (dvb.wait.length > 1 ? 0.7 : 1.2) || now < dvb.shown)) {
        const f = dvb.wait.shift();
        dvbDraw(f);
        dvb.shown = now;
        dvb.clearAt = now + dvbRead(f);
      }
      if (dvb.shown && (now >= dvb.clearAt || now < dvb.shown - 1) && !dvb.wait.length) dvbHide();
    }, 200);
  }
  Player.on("playing", () => {
    const c = shown[cur];
    if (c && dvbCan(c) && dvb.c !== c) dvbBegin(c);
  });
  async function dvbTracks(c) {
    if (dvbCount.has(c.url)) return dvbCount.get(c.url);
    try {
      const p = await hlsParts(c.url), u = p && await headBytes(p.seg, 131072), info = u && DvbSub.pmt(u);
      if (info) {
        dvbCount.set(c.url, info.subs.length);
        dvbPmtLang.set(c.url, info.subs.map((x) => x.lang));
      }
      return info ? info.subs.length : 0;
    } catch (e) {
      return 0;
    }
  }
  function noVariant() {
    try {
      return JSON.parse(localStorage.getItem("lupo.noVariant") || "[]");
    } catch (e) {
      return [];
    }
  }
  let startToken = 0, onVariant = null;
  function startChannel(c, url) {
    const my = ++startToken;
    onVariant = null;
    dvbStop();
    const yw = !arch ? OkLive.embedQuery(c.url) : null;
    if (yw) {
      Player.stop();
      Yt.show(yw);
      $("pl-spinner").classList.add("hidden");
      return;
    }
    Yt.hide();
    const skipVariant = noVariant().includes(favKey(c));
    if (!Player.av || arch || !/m3u8/i.test(url) || webEngine(c) || seqChecked.get(c.url) === "plain") {
      startTagged(c, url, { web: webEngine(c) });
      return;
    }
    Player.stop();
    hlsKind(url).catch(() => ({ big: false, audio: null })).then((k) => {
      if (my !== startToken) return;
      if (k.alt) altAudio.add(c.url);
      if (k.audio && /[?&]hlssid=/i.test(k.audio) && !webEngine(c)) {
        setWeb(c, true);
        Store.addNote((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — " + c.name + "\nsession stream → hls.js");
        startTagged(c, url, { web: true });
        return;
      }
      if (k.audio && !skipVariant) {
        onVariant = c;
        startTagged(c, k.audio);
        return;
      }
      if (!k.audio && !k.big) seqChecked.set(c.url, "plain");
      if (k.big && !webEngine(c)) {
        setWeb(c, true);
        Store.addNote((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — " + c.name + "\nmedia sequence → hls.js");
      }
      startTagged(c, url, { web: webEngine(c) });
    });
  }
  function reconnect(why) {
    const c = shown[cur];
    if (!c || vod || split >= 0) return;
    if (netDown) return;
    const now = Date.now();
    reconnects = reconnects.filter((x) => now - x < 6e4);
    if (reconnects.length >= 1 && toWebEngine(c, why)) return;
    if (reconnects.length >= 3) {
      reconnects = [];
      return playError(why + " (3×)");
    }
    reconnects.push(now);
    if (arch) {
      archResume(archPos());
      return;
    }
    startChannel(c, streamUrl(c));
  }
  function archResume(at) {
    const c = shown[cur];
    if (!c) return;
    if (at) arch = { p: arch.p, from: at };
    else {
      arch = null;
      clearTimeout(seekTimer);
      pendingSeek = 0;
    }
    $("pl-spinner").classList.remove("hidden");
    if (!arch && OkLive.needs(c.url)) {
      const tok = ++okToken;
      Player.stop();
      OkLive.resolve(c.url).catch(() => null).then((u) => {
        if (tok !== okToken || playingCh !== c || screen !== "player") return;
        if (!u) Store.addLog((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — " + c.name + "\nOK/VK: live address not received (" + OkLive.err() + ")");
        play(cur);
      });
      showBar();
      return;
    }
    okToken++;
    const url = streamUrl(c);
    startChannel(c, url);
    armRetry(c, url);
    if (!$("bar").classList.contains("hidden")) fillBar();
  }
  const STALL_MS = 2e4;
  const stallMs = () => /^https?:\/\/([^/]*\.)?usp11\.com\//i.test(String((shown[cur] || {}).url || "")) ? 35e3 : STALL_MS;
  let weakTm = 0;
  function weakShow(on) {
    clearTimeout(weakTm);
    let el = document.getElementById("weakbar");
    if (!on) {
      if (el) el.style.display = "none";
      return;
    }
    weakTm = setTimeout(() => {
      if (screen !== "player" || vod) return;
      if (!el) {
        el = document.createElement("div");
        el.id = "weakbar";
        el.style.cssText = "position:fixed;top:24px;left:24px;z-index:9998;background:rgba(20,20,28,.92);color:#eee;font-size:26px;line-height:1.35;padding:12px 22px;border-radius:14px;box-shadow:0 4px 18px rgba(0,0,0,.5);pointer-events:none";
        document.body.appendChild(el);
      }
      el.textContent = t("weak_signal");
      el.style.display = "block";
    }, 4e3);
  }
  Player.on("buffering", (on) => {
    clearTimeout(stallTimer);
    weakShow(on && !vod);
    if (on && !vod && !Player.usingWeb()) stallTimer = setTimeout(() => {
      if (screen === "player" && cur >= 0 && !arch) reconnect("buffering 20 s");
    }, stallMs());
  });
  Player.on("playing", () => {
    clearTimeout(stallTimer);
    weakShow(false);
  });
  Player.on("ended", () => {
    if (vod || screen !== "player" || cur < 0) return;
    if (!arch) return reconnect("stream ended");
    const at = archPos();
    if (at < arch.p.e - 6e4 && at < Date.now() - 6e4) archResume(at);
    else archResume(0);
  });
  Player.on("error", playError);
  Player.on("giveup", () => {
    $("pl-spinner").classList.add("hidden");
    if (tryBackupChannel(shown[cur])) return;
    toast(t("play_error"));
  });
  Player.on("frozen", () => {
    const c = shown[cur];
    if (!c || vod || split >= 0 || screen !== "player") return;
    if (!toWebEngine(c, "AVPlay frozen")) reconnect("AVPlay frozen");
  });
  let netDown = false, netTm = 0, netTry = 0;
  function netPlayable() {
    const c = shown[cur];
    return c && !vod && split < 0 && screen === "player" ? c : null;
  }
  function netRestart() {
    clearTimeout(netTm);
    const c = netPlayable();
    if (!c || netDown) return;
    if (Player.isPlaying() && netTry > 0 && !Player.isOpening()) {
      netTry = 0;
      return;
    }
    if (netTry++ >= 5) {
      netTry = 0;
      return playError("network back, channel did not start");
    }
    clearTimeout(retryTimer);
    clearTimeout(stallTimer);
    reconnects = [];
    Player.stop();
    $("pl-spinner").classList.remove("hidden");
    netTm = setTimeout(() => {
      const c2 = netPlayable();
      if (!c2 || netDown) return;
      if (arch) archResume(archPos());
      else {
        const u = streamUrl(c2);
        startChannel(c2, u);
        armRetry(c2, u);
      }
      netTm = setTimeout(netRestart, 14e3);
    }, 2500);
  }
  function netChange(down) {
    if (down === netDown) return;
    netDown = down;
    try {
      Store.addLog((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — " + (down ? "network lost" : "network back"));
    } catch (e) {
    }
    if (down) {
      clearTimeout(netTm);
      clearTimeout(retryTimer);
      clearTimeout(stallTimer);
      if (netPlayable()) {
        $("pl-spinner").classList.remove("hidden");
        weakShow(true);
      }
      return;
    }
    netTry = 0;
    if (netPlayable()) netRestart();
  }
  window.addEventListener("offline", () => netChange(true));
  window.addEventListener("online", () => netChange(false));
  try {
    if (window.webapis && webapis.network && webapis.network.addNetworkStateChangeListener) {
      const NS = webapis.network.NetworkState || {};
      webapis.network.addNetworkStateChangeListener((v) => {
        if (v === NS.GATEWAY_DISCONNECTED || v === NS.LAN_CABLE_DISCONNECTED || v === NS.WIFI_DISCONNECTED) netChange(true);
        else if (v === NS.GATEWAY_CONNECTED || v === NS.INTERNET_CONNECTED || v === NS.CONNECTED) netChange(false);
      });
    }
  } catch (e) {
  }
  function playError(msg) {
    $("pl-spinner").classList.add("hidden");
    weakShow(false);
    if (vod) {
      toast(t("vod_play_error", msg));
      Store.addLog((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — " + vod.titles[vod.idx] + "\n" + msg);
      return;
    }
    if (screen !== "player" || cur < 0) return;
    if (netDown && !vod) {
      $("pl-spinner").classList.remove("hidden");
      return;
    }
    const c = shown[cur];
    if (c && split < 0 && toWebEngine(c, msg)) return;
    if (c && webEngine(c) && Player.usingWeb() && (!Player.everPlayed() || WEB_CANT.test(msg))) {
      webCant(c, msg);
      return;
    }
    if (c && split < 0 && !arch && openRetry(c)) return;
    const d = /* @__PURE__ */ new Date();
    Store.addLog(d.toLocaleDateString(LANG) + " " + hm(d) + " — " + (c ? c.name : "") + "\n" + msg + (c ? "\n" + c.url : ""));
    if (tryBackupChannel(c)) return;
    toast(t("play_error"));
  }
  let opRetry = { c: null, n: 0, t: 0 };
  function openRetry(c) {
    const now = Date.now();
    if (opRetry.c !== c || now - opRetry.t > 3e4) opRetry = { c, n: 0, t: now };
    if (opRetry.n >= 2) return false;
    opRetry.n++;
    $("pl-spinner").classList.remove("hidden");
    setTimeout(() => {
      if (shown[cur] !== c || screen !== "player" || split >= 0 || vod) return;
      startChannel(c, streamUrl(c));
    }, 1500 * opRetry.n);
    return true;
  }
  Player.on("buffering", (on) => $("pl-spinner").classList.toggle("hidden", !on));
  Player.on("playing", () => {
    $("pl-spinner").classList.add("hidden");
    $("guide").classList.toggle("playing", true);
  });
  Player.on("playing", () => {
    const c = shown[cur];
    [1500, 4e3, 8e3].forEach((ms) => setTimeout(() => {
      if (!c || shown[cur] !== c || !Radio.isOn()) return;
      const i = Player.info();
      if (i.w > 0 || i.h > 0) Radio.hide();
    }, ms));
  });
  Player.on("playing", () => {
    const c = shown[cur];
    setTimeout(() => {
      if (vod || split >= 0 || !c || shown[cur] !== c || Radio.isOn()) return;
      const i = Player.info();
      if (i.ch > 0 && !i.w && !i.h) {
        Radio.show(c, dispName(c));
        if (!$("guide").classList.contains("hidden")) Radio.visible(false);
      }
    }, 4e3);
  });
  Player.on("captions", () => autoSubs());
  Player.on("tracks", () => {
    if (manualAudio && manualAudio.c === shown[cur] && Player.usingWeb()) {
      const list = Player.audioTracks();
      let j = manualAudio.lang ? list.findIndex((x) => code(x.lang) === code(manualAudio.lang)) : -1;
      if (j < 0 && manualAudio.i < list.length) j = manualAudio.i;
      if (j >= 0 && !list[j].on) Player.setAudio(j);
      autoSubs();
      return;
    }
    autoAudio();
    autoSubs();
  });
  const unlocked = timedSet();
  function needsPin(c) {
    return !!c && (isLocked(c) && !unlocked.has(favKey(c)) || isGroupLocked(c.group, c._pl) && !unlockedGroups.has(groupKey(c.group, c._pl)));
  }
  function play(i, a) {
    if (!shown.length) return;
    const want = shown[(i + shown.length) % shown.length];
    if (want && !isGroupLocked(want.group, want._pl)) relockFolders();
    if (want !== playingCh && needsPin(want)) {
      const back = Nav.state();
      return checkPin(() => {
        unlocked.add(favKey(want));
        unlockedGroups.add(groupKey(want.group, want._pl));
        play(i, a);
      }, back);
    }
    crashHold = false;
    closeSide();
    arch = a ? { p: a.p, from: a.from || a.p.s } : null;
    const next = (i + shown.length) % shown.length;
    if (!a || !a.from) {
      clearTimeout(seekTimer);
      pendingSeek = 0;
    }
    if (shown[next] !== playingCh) {
      reconnects = [];
      clearTimeout(stallTimer);
      manualAudio = null;
      if (backupChain) backupChain = false;
      else backupTried.clear();
    }
    if (next !== cur) prev = cur;
    cur = next;
    jumped = false;
    const c = shown[cur];
    const auto = !arch && (c !== playingCh || barAuto);
    playingCh = c;
    notePlay(c);
    show("player");
    closeGuide();
    playerScope();
    $("pl-spinner").classList.remove("hidden");
    if (!arch && OkLive.needs(c.url)) {
      Radio.hide();
      Store.saveLast({ pl: pl.id, group, name: c.name, url: c.url });
      archResume(0);
      barAuto = auto;
      return;
    }
    const url = streamUrl(c);
    startChannel(c, url);
    if (Radio.looks(c)) Radio.show(c, dispName(c));
    else Radio.hide();
    armRetry(c, url);
    Store.saveLast({ pl: pl.id, group, name: c.name, url: c.url });
    showBar();
    barAuto = auto;
  }
  let ytBarAt = 0;
  let barAuto = false;
  function showBar() {
    const c = shown[cur];
    if (!c) return;
    barAuto = false;
    if (!arch && OkLive.embedQuery(c.url)) {
      $("bar").classList.add("hidden");
      ytBarAt = Date.now();
      Yt.cmd("bar", 0);
      return;
    }
    $("bar-name").textContent = dispName(c);
    $("bar-group").textContent = "";
    $("bar-num").textContent = cur + 1;
    const lg = $("bar-logo");
    lg.onerror = () => lg.classList.add("hidden");
    if (c.logo) {
      lg.src = c.logo;
      lg.classList.remove("hidden");
    } else lg.classList.add("hidden");
    fillBar();
    $("bar").classList.remove("hidden");
    bubbles();
    clearTimeout(barTimer);
    barTimer = setTimeout(() => $("bar").classList.add("hidden"), Store.barSec() * 1e3);
    const n = Epg.now(c), nx = n && Epg.list(c).find((p) => p.s >= n.cur.e);
    if (arch) say([dispName(c), $("bar-prog").textContent]);
    else say([dispName(c), n ? n.cur.t : t("no_epg"), n && $("bar-left").textContent, nx && hm(nx.s) + " " + nx.t]);
  }
  const rates = /* @__PURE__ */ new Map();
  function snapKbps(k) {
    const std = [24, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
    const n = std.reduce((a, b) => Math.abs(b - k) < Math.abs(a - k) ? b : a);
    return Math.abs(n - k) <= n * 0.1 ? n : k;
  }
  async function segRate(text, base) {
    const lines = text.split(/\r?\n/), segs = [];
    for (let i = lines.length - 1; i >= 0 && segs.length < 3; i--) {
      const m = /^#EXTINF:([\d.]+)/.exec(lines[i]);
      if (!m) continue;
      const uri = lines.slice(i + 1).find((x) => x && !x.startsWith("#"));
      if (uri && parseFloat(m[1]) > 0) segs.push({ u: new URL(uri, base).href, d: parseFloat(m[1]) });
    }
    let bytes = 0, dur = 0;
    for (const sg of segs) {
      try {
        const r = await Promise.race([fetch(sg.u, { method: "HEAD", cache: "no-store" }), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 6e3))]);
        const n = +(r.ok && r.headers.get("content-length")) || 0;
        if (n > 1e3) {
          bytes += n;
          dur += sg.d;
        }
      } catch (e) {
      }
    }
    return dur > 0 ? snapKbps(Math.round(bytes * 8 / dur / 1e3)) : null;
  }
  async function measureStream(url) {
    const get = async (u, bin) => {
      const r = await Promise.race([fetch(u, { cache: "no-store" }), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 1e4))]);
      if (!r.ok) throw new Error("HTTP " + r.status);
      return bin ? r.arrayBuffer() : r.text();
    };
    if (!/m3u8/i.test(url)) {
      if (!Radio.isOn()) return null;
      if (!/^https?:/i.test(url) || typeof AbortController === "undefined") return null;
      const ctl = new AbortController();
      const tm = setTimeout(() => ctl.abort(), 9e3);
      try {
        const r = await fetch(url.split("|")[0], { cache: "no-store", signal: ctl.signal });
        if (!r.ok || !r.body) return null;
        const type = r.headers.get("content-type") || "";
        if (/video|mpegurl|text|html|json/i.test(type)) return null;
        const reader = r.body.getReader();
        const t0 = Date.now();
        let bytes = 0, from = 0;
        for (; ; ) {
          const { value, done } = await reader.read();
          if (done) break;
          const el = Date.now() - t0;
          if (el < 1e3) continue;
          if (!from) from = Date.now();
          bytes += value.byteLength;
          if (Date.now() - from >= 4e3) break;
        }
        const icy = parseInt(String(r.headers.get("icy-br") || "").split(",")[0], 10);
        if (icy > 0 && icy <= 2e3) return { kbps: icy, h: 0 };
        const ms = from ? Date.now() - from : 0;
        const k = ms >= 2e3 ? Math.round(bytes * 8 / ms) : 0;
        return k >= 8 && k <= 2e3 ? { kbps: snapKbps(k), h: 0 } : null;
      } catch (e) {
        return null;
      } finally {
        clearTimeout(tm);
        try {
          ctl.abort();
        } catch (e) {
        }
      }
    }
    let text = await get(url);
    let base = url;
    if (/#EXT-X-STREAM-INF/.test(text)) {
      const lines = text.split(/\r?\n/), vars = [];
      lines.forEach((l, i) => {
        if (!l.startsWith("#EXT-X-STREAM-INF")) return;
        const bw = +((/AVERAGE-BANDWIDTH=(\d+)/.exec(l) || [])[1] || (/[^-]BANDWIDTH=(\d+)/.exec(l) || [])[1] || 0);
        const h = +((/RESOLUTION=\d+x(\d+)/.exec(l) || [])[1] || 0);
        const uri = lines.slice(i + 1).find((x) => x && !x.startsWith("#"));
        vars.push({ bw, h, uri });
      });
      if (!vars.length) return null;
      const ph = Player.info().h;
      const v = ph && vars.find((x) => x.h === ph) || vars.slice().sort((a, b) => b.bw - a.bw)[0];
      const radio = vars.every((x) => !x.h && x.bw && x.bw < 5e5);
      const declared = v.bw && !radio ? { kbps: Math.round(v.bw / 1e3), h: v.h } : null;
      try {
        base = new URL(v.uri, url).href;
        text = await get(base);
        const real2 = await lastSegs(text, base);
        if (real2) return { kbps: real2, h: v.h };
      } catch (e) {
      }
      return declared;
    }
    const real = await lastSegs(text, base);
    return real ? { kbps: real, h: 0 } : null;
  }
  async function lastSegs(text, base) {
    const get = async (u) => {
      const r = await Promise.race([fetch(u, { cache: "no-store" }), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 1e4))]);
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.arrayBuffer();
    };
    const real = await segRate(text, base);
    if (real) return real;
    const lines = text.split(/\r?\n/);
    for (let i = lines.length - 1; i >= 0; i--) {
      const m = /^#EXTINF:([\d.]+)/.exec(lines[i]);
      if (!m) continue;
      const uri = lines.slice(i + 1).find((x) => x && !x.startsWith("#"));
      const dur = parseFloat(m[1]);
      if (!uri || !(dur > 0)) return null;
      const size = (await get(new URL(uri, base).href)).byteLength;
      return snapKbps(Math.round(size * 8 / dur / 1e3));
    }
    return null;
  }
  function streamRate(c) {
    if (!c) return null;
    if (!rates.has(c.url)) {
      rates.set(c.url, null);
      const again = () => setTimeout(() => {
        if (rates.get(c.url) === null) rates.delete(c.url);
      }, 3e4);
      measureStream(c.url).then((r) => {
        rates.set(c.url, r);
        if (!r) again();
        if (!$("bar").classList.contains("hidden")) bubbles();
      }).catch(again);
    }
    return rates.get(c.url);
  }
  let techKey = "", techSettleAt = 0;
  setInterval(() => {
    try {
      if (screen !== "player") return;
      const i = Player.info(), k = (i.w || 0) + "x" + (i.h || 0) + "|" + (cur >= 0 && shown[cur] ? shown[cur].url : "");
      if (k !== techKey) {
        techKey = k;
        techSettleAt = Date.now() + 5e3;
      }
    } catch (e) {
    }
  }, 2e3);
  function bubbles() {
    const box = $("bar-bubbles");
    const i = Player.info();
    const settled = Date.now() >= techSettleAt && techKey === (i.w || 0) + "x" + (i.h || 0) + "|" + (cur >= 0 && shown[cur] ? shown[cur].url : "");
    const r = vod ? null : streamRate(shown[cur]);
    const h = r && r.h || i.h;
    const live = Radio.isOn() && Player.usingWeb() && i.kbps ? snapKbps(i.kbps) : 0;
    const kbps = live || r && r.kbps || (Player.native && !Player.usingWeb() && (i.w || i.h) ? 0 : i.kbps);
    const out = [];
    if (!settled && !live) {
    } else if (i.w && i.h) out.push(i.w + "×" + i.h);
    else if (h) out.push(h >= 2e3 ? "4K" : h >= 1400 ? "1440p" : h >= 1e3 ? "1080p" : h >= 700 ? "720p" : h + "p");
    if (kbps && (settled || live)) out.push(kbps >= 1e3 ? t("bitrate_mbps", (kbps / 1e3).toFixed(1)) : t("bitrate_kbps", kbps));
    if (i.ch) out.push(i.ch === 1 ? t("sound_mono") : i.ch === 2 ? t("sound_stereo") : i.ch === 6 ? "5.1" : i.ch === 8 ? "7.1" : t("sound_channels", i.ch));
    box.innerHTML = "";
    out.forEach((x) => {
      const b = document.createElement("span");
      b.textContent = x;
      box.appendChild(b);
    });
  }
  setInterval(() => {
    if (!$("bar").classList.contains("hidden")) {
      bubbles();
      $("bar-clock").textContent = hm(Date.now());
    }
  }, 1500);
  function hm(ms) {
    const d = new Date(ms);
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }
  function fillBar() {
    const c = shown[cur];
    const n = c && Epg.now(c);
    $("bar-clock").textContent = hm(Date.now());
    const line = (box, p) => {
      box.innerHTML = "";
      if (!p) return;
      const tm = document.createElement("span");
      tm.className = "tm";
      tm.textContent = hm(p.s) + (box.id === "bar-prog" ? "–" + hm(p.e) : "");
      const ti = document.createElement("bdi");
      ti.textContent = p.t;
      box.append(tm, ti);
    };
    if (arch) {
      const p = arch.p, at = archPos();
      $("bar-prog").textContent = t("archive_now", hm(p.s) + "–" + hm(p.e) + "  " + p.t);
      $("bar-next").textContent = (Player.isPaused() ? "⏸  " : "▶  ") + hm(at);
      $("bar-next2").textContent = "";
      $("bar-left").textContent = t("epg_left_min", Math.max(0, Math.round((p.e - at) / 6e4)));
      $("bar-fill").style.width = Math.max(0, Math.min(100, Math.round(100 * (at - p.s) / (p.e - p.s)))) + "%";
      return;
    }
    line($("bar-prog"), n && n.cur);
    if (!n) $("bar-prog").textContent = t("no_epg");
    const after = n ? Epg.list(c).filter((p) => p.s >= n.cur.e).slice(0, 2) : [];
    line($("bar-next"), after[0]);
    line($("bar-next2"), after[1]);
    $("bar-left").textContent = n ? t("epg_left_min", Math.max(0, Math.round((n.cur.e - Date.now()) / 6e4))) : "";
    $("bar-fill").style.width = n ? Math.round(100 * (Date.now() - n.cur.s) / (n.cur.e - n.cur.s)) + "%" : "0";
  }
  function openSchedule(c, back) {
    $("sched").classList.remove("center");
    const box = $("sched-list");
    box.innerHTML = "";
    $("sched-title").textContent = c.name;
    const hasArch = Catchup.has(c);
    const list = Epg.list(c).filter((p) => p.e > Date.now() - (hasArch ? Catchup.days(c) * 864e5 : 36e5));
    let focusEl = null;
    let lastDay = "";
    list.forEach((p) => {
      const day = new Date(p.s).toLocaleDateString(LANG, { weekday: "long", day: "numeric", month: "long" });
      if (day !== lastDay) {
        const h = document.createElement("div");
        h.className = "sched-day";
        h.textContent = day;
        box.appendChild(h);
        lastDay = day;
      }
      const el = document.createElement("div");
      el.className = "sched-item focusable";
      el.tabIndex = 0;
      const live = p.s <= Date.now() && p.e > Date.now();
      if (live) el.classList.add("live");
      el.innerHTML = '<div class="si-time"></div><div class="si-title"></div><div class="si-desc hidden"></div>';
      el.querySelector(".si-time").textContent = hm(p.s);
      el.querySelector(".si-title").textContent = (live ? "● " : "") + p.t;
      const desc = el.querySelector(".si-desc");
      desc.textContent = p.d || t("info_no_desc");
      const inArch = p.e <= Date.now() && Catchup.available(c, p);
      if (inArch) el.querySelector(".si-time").textContent = "⏪ " + hm(p.s);
      const future = p.s > Date.now();
      const remPaint = (on) => {
        el.querySelector(".si-time").textContent = (on ? "🔔 " : "") + hm(p.s);
        el.style.color = on ? "#ffc04d" : "";
      };
      if (future && remHas(c, p)) remPaint(true);
      el.onclick = () => {
        if (inArch) {
          ghostOut("sched");
          $("sched").classList.add("hidden");
          const i = shown.indexOf(c);
          if (i >= 0) playArchive(i, p);
          return;
        }
        if (future) remPaint(remToggle(c, p));
        desc.classList.toggle("hidden");
        if (!DESK && !desc.classList.contains("hidden")) {
          el.blur();
          el.focus({ preventScroll: true });
        }
      };
      box.appendChild(el);
      if (!focusEl && (live || p.s > Date.now())) focusEl = el;
    });
    if (!list.length) box.textContent = t("no_epg_channel");
    $("sched").classList.remove("hidden");
    const close = () => {
      ghostOut("sched");
      $("sched").classList.add("hidden");
      back();
    };
    Nav.setScope($("sched"), close);
    Nav.focus(focusEl || box.querySelector(".focusable"));
  }
  const GUIDE_KEYS = [457, 458, 71, 73];
  let sideGroup = ALL, sideShown = [];
  let sideOther = null;
  function otherChannels(p, g) {
    const d = Store.channels(p.id);
    if (d) Epg.ensure(p.id, d.epg || [], d.channels);
    const own = (c) => Object.assign({ _pl: p.id }, c);
    let list = noAdult(d && d.channels);
    if (g === FAV) {
      const pre = p.id + "|", m = new Map(list.map((c) => [c.name, c]).reverse());
      return Store.favorites().filter((k) => k.startsWith(pre)).map((k) => m.get(k.slice(pre.length))).filter(Boolean).map(own);
    }
    if (g !== ALL) list = list.filter((c) => c.group === g);
    return list.map(own);
  }
  function openSide() {
    sideOther = null;
    sideGroup = group;
    $("side-groups").classList.add("hidden");
    $("side").classList.remove("with-groups");
    $("side").classList.remove("hidden");
    sideScope();
    renderSide(true);
  }
  function sideScope() {
    Nav.setScope($("side"), sideBack, sideKeys);
  }
  function renderSide(focusCurrent) {
    const box = $("side-list");
    box.innerHTML = "";
    $("side-title").textContent = sideOther ? sideOther.p.name + " · " + groupLabel(sideOther.g) : groupLabel(sideGroup);
    sideShown = sideOther ? otherChannels(sideOther.p, sideOther.g) : inGroup(sideGroup);
    const playing = playingCh || shown[cur];
    const idx = playing ? sideShown.findIndex((c) => c === playing || c.url === playing.url && c.name === playing.name) : -1;
    drawSide(Math.max(0, idx));
    if (!sideShown.length) {
      box.textContent = t("panel_empty");
      sideEpg(null);
    }
    Nav.focus(sideRow(Math.max(0, idx)));
  }
  const SIDE_WIN = 200;
  let sideFrom = 0, sideLast = 0;
  function drawSide(center) {
    const box = $("side-list");
    sideFrom = Math.max(0, Math.min(center - SIDE_WIN / 2, sideShown.length - SIDE_WIN));
    box.innerHTML = "";
    sideShown.slice(sideFrom, sideFrom + SIDE_WIN).forEach((c, k) => {
      const i = sideFrom + k;
      const el = channelRow(c, i);
      el._i = i;
      el.onclick = () => sidePlay(i);
      el.addEventListener("focus", () => {
        sideLast = i;
        sideEpg(c);
        const edge = i < sideFrom + 20 && sideFrom > 0 || i >= sideFrom + SIDE_WIN - 20 && sideFrom + SIDE_WIN < sideShown.length;
        if (edge) setTimeout(() => {
          if (document.activeElement !== el) return;
          const off = el.offsetTop - box.scrollTop;
          drawSide(i);
          const now = sideRow(i);
          Nav.focus(now);
          if (now) box.scrollTop = now.offsetTop - off;
        }, 0);
      });
      box.appendChild(el);
    });
  }
  function sideRow(i) {
    if (i < 0 || i >= sideShown.length) return null;
    if (i < sideFrom || i >= sideFrom + SIDE_WIN) drawSide(i);
    return $("side-list").children[i - sideFrom];
  }
  function sidePlay(i, p) {
    if (quadPick >= 0) return quadPicked(sideShown.slice(), i);
    if (splitPending) {
      splitPending = false;
      const list = sideShown.slice();
      const second = list[i];
      if (second && second !== shown[cur] && needsPin(second)) {
        const back = Nav.state();
        return checkPin(
          () => {
            unlocked.add(favKey(second));
            unlockedGroups.add(groupKey(second.group, second._pl));
            closeSide();
            splitStart(list, i);
          },
          () => {
            splitPending = true;
            back();
          }
        );
      }
      closeSide();
      if (list[i] === shown[cur]) {
        playerScope();
        return;
      }
      splitStart(list, i);
      return;
    }
    if (sideOther) {
      const o = sideOther, c = sideShown[i];
      sideOther = null;
      closeSide();
      loadPlaylist(o.p, Store.channels(o.p.id));
      group = o.g;
      setShown(inGroup(group));
      prev = -1;
      let j = shown.findIndex((x) => x.name === c.name && x.url === c.url);
      if (j < 0) {
        group = ALL;
        setShown(inGroup(ALL));
        j = shown.findIndex((x) => x.name === c.name && x.url === c.url);
      }
      if (j < 0) return;
      if (p) playArchive(j, p);
      else play(j);
      return;
    }
    closeSide();
    if (sideGroup !== group) {
      group = sideGroup;
      setShown(sideShown);
      prev = -1;
    }
    if (p) playArchive(i, p);
    else play(i);
  }
  function sideEpg(c) {
    const box = $("side-epg");
    box.innerHTML = "";
    $("side-epg-title").textContent = c ? c.name : "";
    const past = c && Catchup.has(c) ? Epg.list(c).filter((p) => p.e <= Date.now() && Catchup.available(c, p)).slice(-30) : [];
    const list = c ? Epg.list(c).filter((p) => p.e > Date.now()) : [];
    past.forEach((p) => {
      const el = document.createElement("div");
      el.className = "ep-item focusable past";
      el.tabIndex = 0;
      el.innerHTML = '<div class="t"></div><div class="n"></div>';
      el.firstChild.textContent = "⏪ " + hm(p.s);
      el.lastChild.textContent = p.t;
      el.addEventListener("focus", () => sideDesc(p));
      el.onclick = () => {
        const i = sideShown.indexOf(c);
        if (i >= 0) sidePlay(i, p);
      };
      box.appendChild(el);
    });
    list.slice(0, 60).forEach((p) => {
      const el = document.createElement("div");
      el.className = "ep-item focusable" + (p.s <= Date.now() ? " live" : "");
      el.tabIndex = 0;
      el.innerHTML = '<div class="t"></div><div class="n"></div>';
      const paint = (on) => {
        el.firstChild.textContent = (on ? "🔔 " : "") + hm(p.s);
        el.style.color = on ? "#ffc04d" : "";
      };
      paint(p.s > Date.now() && remHas(c, p));
      el.lastChild.textContent = p.t;
      el.addEventListener("focus", () => sideDesc(p));
      el.onclick = () => {
        if (p.s > Date.now()) {
          paint(remToggle(c, p));
          return;
        }
        const i = sideShown.indexOf(c);
        if (i >= 0) sidePlay(i);
      };
      box.appendChild(el);
    });
    if (c && !list.length) box.textContent = t("no_epg_channel");
    sideDesc(list[0] || null);
    const lv = box.querySelector(".ep-item:not(.past)");
    if (lv && past.length) box.scrollTop = lv.offsetTop - box.clientHeight / 3;
  }
  function sideDesc(p) {
    $("sd-title").textContent = p ? p.t : "";
    $("sd-time").textContent = p ? hm(p.s) + "–" + hm(p.e) : "";
    $("sd-text").textContent = p ? p.d || t("info_no_desc") : "";
  }
  let sideExpanded = null;
  function openSideGroups(focusPid) {
    const box = $("side-groups");
    if (focusPid === void 0) sideExpanded = sideOther ? sideOther.p.id : pl ? pl.id : null;
    groupTree(
      box,
      sideExpanded,
      (id, pid) => {
        sideExpanded = id;
        openSideGroups(pid);
      },
      (p, g) => {
        if (!p) {
          relockFolders();
          sideScope();
          sideOther = null;
          sideGroup = GFAV;
          hideSideGroups();
          renderSide(false);
          return;
        }
        openLockedGroup(g, p.id, async () => {
          sideScope();
          if (pl && p.id === pl.id) {
            sideOther = null;
            sideGroup = g;
            hideSideGroups();
            renderSide(false);
            return;
          }
          if (!Store.channels(p.id)) {
            toast(t("refreshing"));
            try {
              Store.saveChannels(p.id, await M3U.load(p, t("no_group"), (n) => t("channel_n", n)));
            } catch (e) {
              toast(t("load_error", errorText(e)).split("\n")[0]);
              return;
            }
          }
          sideOther = { p, g };
          hideSideGroups();
          renderSide(false);
        }, () => {
          sideScope();
          openSideGroups();
        });
      },
      (pid, g) => pid === null ? !sideOther && sideGroup === GFAV : sideOther ? pid === sideOther.p.id && g === sideOther.g : pl && pid === pl.id && g === sideGroup
    );
    box.classList.remove("hidden");
    $("side").classList.add("with-groups");
    if (focusPid !== void 0) {
      const heads = [...box.querySelectorAll(".pl-head")];
      const idx = Store.playlists().filter((p) => !p.off).findIndex((p) => p.id === focusPid);
      if (heads[idx]) {
        Nav.focus(heads[idx]);
        return;
      }
    }
    Nav.focus(box.querySelector(".grp.on") || box.firstChild);
  }
  function hideSideGroups() {
    $("side-groups").classList.add("hidden");
    $("side").classList.remove("with-groups");
  }
  let moving = null;
  function sideKeys(e) {
    const el = document.activeElement;
    if (moving) return moveKeys(e);
    if (digitKey(e, (n) => {
      if (n <= sideShown.length && !$("side").classList.contains("hidden")) sidePlay(n - 1);
    })) return true;
    if (e.keyCode === 13 && el && el.classList.contains("ch") && el.closest("#side-list")) {
      const i = el._i;
      const again = () => {
        sideScope();
        renderSide(false);
        Nav.focus(sideRow(Math.min(i, sideShown.length - 1)));
      };
      return holdOk(e, () => sidePlay(i), () => {
        const c = sideShown[i];
        if (!c) return again();
        chMenu(c, again, {
          split: () => {
            splitPending = true;
            sidePlay(i);
          },
          tracks: true,
          move: !sideOther && sideGroup === FAV ? () => startMove(c) : null
        });
      });
    }
    if (e.keyCode === 13 && el && el._g !== void 0 && el._pid && el.closest("#side-groups")) {
      const pid = el._pid;
      const g = el._g;
      return holdOk(e, () => el.click(), () => groupMenu(g, pid, () => {
        sideScope();
        openSideGroups(pid);
        focusGroup("side-groups", g, pid);
      }));
    }
    if ((e.keyCode === 38 || e.keyCode === 40) && el && el.classList.contains("ch") && el.closest("#side-list")) {
      const i = el._i;
      if (e.keyCode === 40 && i === sideShown.length - 1) {
        Nav.focus(sideRow(0));
        return true;
      }
      if (e.keyCode === 38 && i === 0) {
        Nav.focus(sideRow(sideShown.length - 1));
        return true;
      }
    }
    const where2 = el && (el.closest("#side-groups") ? "groups" : el.closest("#side-epg") ? "epg" : "channels");
    if (e.keyCode === 37) {
      if (where2 === "channels") {
        openSideGroups();
        return true;
      }
      if (where2 === "epg") {
        const c = $("side-epg-title").textContent;
        const i = sideShown.findIndex((x) => x.name === c);
        Nav.focus(sideRow(Math.max(0, i)));
        return true;
      }
      return true;
    }
    if (e.keyCode === 39) {
      if (where2 === "groups") {
        hideSideGroups();
        Nav.focus(sideRow(Math.min(sideLast, sideShown.length - 1)));
        return true;
      }
      if (where2 === "channels") {
        const f = $("side-epg").querySelector(".ep-item:not(.past)") || $("side-epg").querySelector(".ep-item");
        if (f) {
          Nav.focus(f);
          f.scrollIntoView({ block: "center" });
        }
        return true;
      }
      return true;
    }
    return false;
  }
  function startMove(c) {
    moving = favKey(c);
    sideScope();
    renderMove();
    toast(t("move_hint"));
  }
  function renderMove() {
    sideGroup = FAV;
    renderSide(false);
    const i = sideShown.findIndex((c) => favKey(c) === moving);
    const el = sideRow(i);
    if (el) {
      el.classList.add("moving");
      Nav.focus(el);
    }
  }
  function moveKeys(e) {
    const f = Store.favorites();
    const ids = sideShown.map(favKey);
    const i = ids.indexOf(moving);
    const k = e.keyCode;
    let j = i;
    if (k === 38) j = Math.max(0, i - 1);
    else if (k === 40) j = Math.min(ids.length - 1, i + 1);
    else if (k === 37) j = 0;
    else if (k === 39) j = ids.length - 1;
    else if (k === 13 || [27, 8, 10009, 461].includes(k)) {
      moving = null;
      renderSide(false);
      setShown(inGroup(group));
      Nav.focus(sideRow(i));
      return true;
    } else return true;
    if (i < 0 || j === i) return true;
    const near = ids[j];
    f.splice(f.indexOf(moving), 1);
    f.splice(f.indexOf(near) + (j > i ? 1 : 0), 0, moving);
    Store.saveFavorites(f);
    renderMove();
    return true;
  }
  function sideBack() {
    if (!$("side-groups").classList.contains("hidden")) {
      hideSideGroups();
      Nav.focus(sideRow(Math.min(sideLast, sideShown.length - 1)));
      return;
    }
    closeSide();
  }
  function closeSide() {
    if (splitPending && split < 0) {
      splitPending = false;
    }
    if (quadPick >= 0) {
      quadPick = -1;
      setTimeout(quadBack, 0);
    }
    $("side").classList.add("hidden");
    $("side-list").innerHTML = "";
    hideSideGroups();
    if (!$("guide").classList.contains("hidden")) return;
    playerScope();
  }
  const ISO3 = {
    rus: "ru",
    eng: "en",
    heb: "he",
    ara: "ar",
    fra: "fr",
    fre: "fr",
    ita: "it",
    jpn: "ja",
    kor: "ko",
    zho: "zh",
    chi: "zh",
    ukr: "uk",
    deu: "de",
    ger: "de",
    spa: "es",
    tur: "tr",
    pol: "pl",
    por: "pt",
    ron: "ro",
    rum: "ro",
    bul: "bg",
    ces: "cs",
    cze: "cs",
    kaz: "kk",
    uzb: "uz"
  };
  function code(l) {
    l = (l || "").toLowerCase().split(/[-_]/)[0];
    return ISO3[l] || (l === "iw" ? "he" : l);
  }
  function langName(l) {
    const c = code(l);
    if (!c || c === "und" || c === "mis" || c.length > 3) return "";
    try {
      const n = new Intl.DisplayNames([LANG], { type: "language" }).of(c);
      if (n && n !== c) return n.charAt(0).toUpperCase() + n.slice(1);
    } catch (e) {
    }
    return c.toUpperCase();
  }
  function trackLabel(x, i) {
    const ln = langName(x.lang);
    const nm = (x.name || "").trim();
    let en = "";
    try {
      en = new Intl.DisplayNames(["en"], { type: "language" }).of(code(x.lang)) || "";
    } catch (e) {
    }
    const same = (y) => y && nm.toLowerCase() === y.toLowerCase();
    const useful = nm && !/^\?+$/.test(nm) && !same(x.lang) && !same(code(x.lang)) && !same(ln) && !same(en);
    if (ln && useful) return ln + " · " + nm;
    return ln || (useful ? nm : t("track_n", i + 1));
  }
  function autoAudio() {
    const list = Player.audioTracks();
    const mine = !vod && shown[cur] ? chAudio()[favKey(shown[cur])] : null;
    if (mine) {
      let j = mine.i < list.length && (list[mine.i].lang || "") === mine.l ? mine.i : -1;
      if (j < 0 && mine.l && langName(mine.l)) j = list.findIndex((a) => code(a.lang) === code(mine.l));
      if (j < 0 && mine.i < list.length && mine.n === list.length) j = mine.i;
      if (j >= 0) {
        if (!list[j].on) setAudioTrack(j, true);
        return;
      }
    }
    const want = Store.audio();
    if (!want) return;
    const i = list.findIndex((a) => code(a.lang) === code(want));
    if (i >= 0 && !list[i].on) setAudioTrack(i, true);
  }
  function chAudio() {
    try {
      return JSON.parse(localStorage.getItem("lupo.chAudio") || "{}") || {};
    } catch (e) {
      return {};
    }
  }
  function saveChAudio(c, i) {
    const list = Player.audioTracks(), m = chAudio(), k = favKey(c);
    if (!list[i]) return;
    delete m[k];
    m[k] = { i, l: list[i].lang || "", n: list.length };
    const keys = Object.keys(m);
    keys.slice(0, Math.max(0, keys.length - 500)).forEach((x) => delete m[x]);
    try {
      localStorage.setItem("lupo.chAudio", JSON.stringify(m));
    } catch (e) {
    }
  }
  function autoSubs() {
    const tv = !Store.subs() && Player.capOn(), want = Store.subs() || (tv ? LANG : "");
    const list = want ? Player.subTracks() : [];
    let i = want ? list.findIndex((s) => code(s.lang) === code(want)) : -1;
    if (tv && i < 0 && list.length) i = 0;
    Player.setSub(i);
  }
  function openAudioMenu() {
    const list = Player.audioTracks();
    if (!list.length) {
      toast(t("no_tracks"));
      playerScope();
      return;
    }
    if (list.length === 1) {
      toast(t("one_track"));
      playerScope();
      return;
    }
    pick(t("audio_track"), list.map((a, i) => ({ label: trackLabel(a, i), on: a.on })), (i) => {
      if (!vod && shown[cur]) saveChAudio(shown[cur], i);
      setAudioTrack(i);
      playerScope();
    }, playerScope);
  }
  function openSubsMenu() {
    const list = Player.subTracks();
    const c = shown[cur];
    if (!list.length && dvbCan(c)) {
      dvbTracks(c).then((n) => {
        if (shown[cur] !== c || !dvbCan(c)) return;
        if (!n) {
          toast(t("no_subtitles"));
          playerScope();
          return;
        }
        const w = dvbWant(c);
        pick(
          t("choose_subtitles"),
          [{ label: t("subs_off"), on: w < 0 }, ...Array.from({ length: n }, (x, i) => ({ label: langName(dvbLang(c, i)) || t("track_n", i + 1), on: i === Math.min(w, n - 1) }))],
          (i) => {
            saveChSub(c, i - 1);
            if (i) dvbBegin(c);
            else dvbStop();
            playerScope();
          },
          playerScope
        );
      });
      return;
    }
    if (!list.length) {
      toast(t("no_subtitles"));
      playerScope();
      return;
    }
    const items = [{ label: t("subs_off"), on: !list.some((s) => s.on) }, ...list.map((s, i) => ({ label: trackLabel(s, i), on: s.on }))];
    pick(t("choose_subtitles"), items, (i) => {
      Player.setSub(i - 1);
      playerScope();
    }, playerScope);
  }
  const HOLD_MS = 600;
  let hold = null;
  function playerScope() {
    Nav.setScope($("scr-player"), vod ? vodExit : backFromPlayer, playerKeys);
  }
  function playerKeys(e) {
    if (!$("side").classList.contains("hidden")) return false;
    const k = e.keyCode;
    if (ytList && Yt.on()) {
      clearTimeout(ytListT);
      ytListT = setTimeout(() => {
        ytList = false;
        Yt.cmd("close", 0);
      }, 3e4);
      if (k === 38 || k === 427 || k === 33) {
        Yt.cmd("up", 1);
        return true;
      }
      if (k === 40 || k === 428 || k === 34) {
        Yt.cmd("down", 1);
        return true;
      }
      if (k === 37 || k === 39) {
        Yt.cmd(k === 37 ? "left" : "right", 0);
        return true;
      }
      if (k === 13) {
        ytList = false;
        clearTimeout(ytListT);
        Yt.cmd("ok", 0);
        return true;
      }
      ytList = false;
      clearTimeout(ytListT);
      Yt.cmd("close", 0);
    }
    if (!vod && digitKey(e)) return true;
    if (k === 13 || k === 37 || k === 39) {
      if (!hold) hold = { k, fired: false, timer: setTimeout(() => {
        if (hold) {
          hold.fired = true;
          longPress(hold.k);
        }
      }, HOLD_MS) };
      return true;
    }
    if (vod) {
      if (k === 38 || k === 427 || k === 33) {
        vodEpisode(1);
        return true;
      }
      if (k === 40 || k === 428 || k === 34) {
        vodEpisode(-1);
        return true;
      }
      if (k === 415 || k === 19 || k === 10252) {
        Player.pause(k === 415 ? false : k === 19 ? true : void 0);
        vodBar();
        return true;
      }
      if (k === 413) {
        vodExit();
        return true;
      }
      if (k === 412 || k === 417) {
        vodSeekBy(k === 412 ? -1e4 : 3e4);
        return true;
      }
      return false;
    }
    if (arch && (k === 412 || k === 417)) {
      seekBy(k === 412 ? -30 : 30);
      return true;
    }
    if (arch && (k === 415 || k === 19 || k === 10252)) {
      Player.pause(k === 415 ? false : k === 19 ? true : void 0);
      showBar();
      return true;
    }
    if (Yt.on() && (k === 415 || k === 19 || k === 10252)) {
      Yt.cmd("pause", 0);
      showBar();
      return true;
    }
    switch (k) {
      case 38:
      case 427:
      case 33:
        play(cur + 1);
        return true;
      // вверх / канал+ (Samsung 427, LG 33) — следующий номер
      case 40:
      case 428:
      case 34:
        if (k === 40 && Yt.on() && !arch && Date.now() - ytBarAt < 5e3 && /^s=/.test(OkLive.embedQuery((shown[cur] || {}).url) || "")) {
          ytList = true;
          clearTimeout(ytListT);
          ytListT = setTimeout(() => {
            ytList = false;
            Yt.cmd("close", 0);
          }, 3e4);
          Yt.cmd("list", 0);
          return true;
        }
        play(cur - 1);
        return true;
    }
    if (GUIDE_KEYS.includes(k)) {
      openSchedule(shown[cur], playerScope);
      return true;
    }
    return false;
  }
  document.addEventListener("keyup", (e) => {
    if (!hold || hold.k !== e.keyCode) return;
    clearTimeout(hold.timer);
    const h = hold;
    hold = null;
    if (!h.fired) shortPress(h.k);
  });
  function shortPress(k) {
    if (vod) {
      if (k === 13) {
        Player.pause();
        vodBar();
        return;
      }
      if (k === 37 || k === 39) {
        vodSeekBy(k === 37 ? -1e4 : 3e4);
        return;
      }
    }
    if (arch) {
      if (k === 13) {
        Player.pause();
        showBar();
        return;
      }
      if (k === 37 || k === 39) {
        seekBy(k === 37 ? -30 : 30);
        return;
      }
    }
    if ((k === 37 || k === 39) && Yt.on() && Date.now() - ytBarAt < 5e3) {
      ytBarAt = Date.now();
      Yt.cmd("seek", k === 37 ? -30 : 30);
      toast((k === 37 ? "⏪  " : "⏩  ") + t("seek_seconds", k === 37 ? "−30" : "+30"));
      return;
    }
    if (k === 37 && !vod && !arch && !barAuto && !$("bar").classList.contains("hidden") && liveRewind()) return;
    if (k === 13) {
      if (Yt.on()) {
        if (Date.now() - ytBarAt < 5e3) Yt.cmd("pause", 0);
        showBar();
      } else if ($("bar").classList.contains("hidden")) showBar();
      else {
        $("bar").classList.add("hidden");
        openInfo(shown[cur]);
      }
    } else if (k === 37) openSide();
    else if (k === 39) {
      if (!goPrev()) showBar();
    }
  }
  function longPress(k) {
    if (k === 13 && vod) {
      vodMenu();
      return;
    }
    if (k === 13) playerMenu();
    else if ((k === 37 || k === 39) && Yt.on()) {
      Yt.cmd(k === 37 ? "prev" : "next", 0);
      toast(k === 37 ? "⏮" : "⏭");
    } else if (k === 37) openAudioMenu();
    else if (k === 39) openSubsMenu();
  }
  function backFromPlayer() {
    if (hold) {
      clearTimeout(hold.timer);
      hold = null;
    }
    if (ytList && Yt.on()) {
      ytList = false;
      clearTimeout(ytListT);
      Yt.cmd("close", 0);
      return;
    }
    if (!$("bar").classList.contains("hidden")) {
      clearTimeout(barTimer);
      $("bar").classList.add("hidden");
      return;
    }
    openGuide(pl);
  }
  let sayTimer = null;
  function sayLang(x) {
    return /[\u0590-\u05ff]/.test(x) ? "he" : /[\u0600-\u06ff]/.test(x) ? "ar" : /[\u0400-\u04ff]/.test(x) ? /[іїєґ]/i.test(x) ? "uk" : "ru" : LANG;
  }
  function say(parts, ms) {
    if (DESK) return;
    clearTimeout(sayTimer);
    const text = parts.filter(Boolean).join(". ");
    const sc = Nav.scope();
    sayTimer = setTimeout(() => {
      let el = document.getElementById("say");
      if (!el) {
        el = document.createElement("div");
        el.id = "say";
        el.tabIndex = -1;
        el.style.cssText = "position:fixed;left:0;top:0;width:2px;height:2px;overflow:hidden;opacity:0.01;outline:none;pointer-events:none";
        document.body.appendChild(el);
      }
      const a = document.activeElement;
      if (Nav.scope() !== sc || a && a !== document.body && a !== el && a.offsetParent !== null) return;
      el.blur();
      el.lang = sayLang(text);
      el.textContent = text;
      el.focus({ preventScroll: true });
    }, ms || 400);
  }
  function sayWith(el, parts) {
    if (!el || DESK) return;
    el.setAttribute("aria-label", parts.concat(el.textContent).filter(Boolean).join(". ").slice(0, 1500));
    el.addEventListener("blur", () => el.removeAttribute("aria-label"), { once: true });
  }
  let toastTimer = null;
  function toast(text) {
    const el = $("toast");
    el.textContent = text;
    el.classList.remove("hidden");
    if (screen !== "player") document.body.appendChild(el);
    else $("scr-player").appendChild(el);
    el.style.zIndex = 9;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 2500);
  }
  let nbCh = null, nbStart = 0, nbHide = null;
  function nextBannerShow(p) {
    let el = document.getElementById("nextbanner");
    if (!el) {
      el = document.createElement("div");
      el.id = "nextbanner";
      el.style.cssText = "position:fixed;left:50%;bottom:150px;z-index:9997;max-width:70%;background:rgba(20,20,28,.94);color:#fff;border-radius:22px;padding:20px 42px 24px;opacity:0;transform:translate(-50%,40px);transition:opacity .3s ease,transform .3s ease;pointer-events:none;display:none";
      el.innerHTML = '<div class="nb-head" style="font-size:32px;color:#b8c0d0"></div><bdi class="nb-title" style="display:block;font-size:48px;font-weight:700;margin-top:6px"></bdi>';
      document.body.appendChild(el);
    }
    el.querySelector(".nb-head").textContent = t("next_banner_now") + "  ·  " + hm(p.s);
    el.querySelector(".nb-title").textContent = p.t;
    el.style.display = "block";
    void el.offsetWidth;
    el.style.opacity = "1";
    el.style.transform = "translate(-50%,0)";
    clearTimeout(nbHide);
    nbHide = setTimeout(nextBannerHide, 8e3);
  }
  function nextBannerHide() {
    clearTimeout(nbHide);
    const el = document.getElementById("nextbanner");
    if (!el || el.style.display === "none") return;
    el.style.opacity = "0";
    el.style.transform = "translate(-50%,30px)";
    setTimeout(() => {
      if (el.style.opacity === "0") el.style.display = "none";
    }, 320);
  }
  setInterval(() => {
    try {
      remindersTick();
    } catch (e) {
    }
    try {
      const c = screen === "player" && !vod && !arch && cur >= 0 ? shown[cur] : null;
      if (!c || !Store.nextBanner()) {
        nbCh = null;
        nextBannerHide();
        return;
      }
      const n = Epg.now(c);
      const cp = n && n.cur;
      if (c !== nbCh) {
        nbCh = c;
        nbStart = cp ? cp.s : 0;
        nextBannerHide();
        return;
      }
      if (!cp) return;
      if (nbStart && cp.s > nbStart && Date.now() - cp.s < 6e4) nextBannerShow(cp);
      nbStart = cp.s;
    } catch (e) {
    }
  }, 1e3);
  let sleepAt = 0, sleepT1 = null, sleepT2 = null;
  function sleepLeft() {
    return sleepAt ? Math.max(1, Math.ceil((sleepAt - Date.now()) / 6e4)) : 0;
  }
  function sleepSet(min) {
    clearTimeout(sleepT1);
    clearTimeout(sleepT2);
    sleepAt = 0;
    if (!min) return;
    const ms = min * 6e4;
    sleepAt = Date.now() + ms;
    sleepT1 = setTimeout(() => toast(t("sleep_warning")), Math.max(0, ms - 3e4));
    sleepT2 = setTimeout(() => {
      sleepAt = 0;
      exitApp();
    }, ms);
  }
  function sleepMenu(back) {
    const opts = [15, 30, 45, 60, 90, 120];
    const items = opts.map((m) => ({ label: t("minutes_short", m) }));
    if (sleepLeft()) items.push({ label: t("sleep_cancel") });
    $("pick").classList.add("center");
    pick(t("sleep_title") + ": " + (sleepLeft() ? t("sleep_left", sleepLeft()) : t("off")), items, (i) => {
      if (i < opts.length) {
        sleepSet(opts[i]);
        toast(t("sleep_title") + ": " + t("minutes_short", opts[i]));
      } else {
        sleepSet(0);
        toast(t("sleep_title") + ": " + t("off"));
      }
      back();
    }, back);
  }
  function remKey(c, p) {
    return (c._pl || "") + "|" + c.name + "|" + p.s;
  }
  function remHas(c, p) {
    const k = remKey(c, p);
    return Store.reminders().some((r) => r.k === k);
  }
  function remToggle(c, p) {
    const k = remKey(c, p);
    let l = Store.reminders();
    const had = l.some((r) => r.k === k);
    l = l.filter((r) => r.k !== k && r.s + 9e5 > Date.now());
    if (!had) l.push({ k, pl: c._pl || "", pid: c._pl || pl && pl.id || "", n: c.name, s: p.s, t: p.t });
    Store.saveReminders(l);
    toast(had ? t("remind_removed") : t("remind_set", p.t));
    return !had;
  }
  function remindersTick() {
    if (screen !== "player" || vod) return;
    if (document.getElementById("remcard")) return;
    const l = Store.reminders();
    if (!l.length) return;
    const now = Date.now();
    const due = l.filter((r2) => r2.s <= now && r2.s + 9e5 >= now);
    const keep = l.filter((r2) => r2.s > now || due.indexOf(r2) > 0);
    if (!due.length && keep.length === l.length) return;
    Store.saveReminders(keep);
    const r = due[0];
    if (!r) return;
    remCard(r);
  }
  function remCard(r) {
    const back = Nav.state();
    const old = document.getElementById("remcard");
    if (old) old.remove();
    const el = document.createElement("div");
    el.id = "remcard";
    el.style.cssText = "position:fixed;right:48px;bottom:48px;z-index:9998;width:620px;max-width:60%;border-radius:28px;overflow:hidden;background:rgba(21,26,33,calc(var(--panel-alpha) * .96));border:2px solid rgba(123,92,255,.45);color:#F3F6FA";
    const grad = "linear-gradient(90deg,#4C8DFF,#7B5CFF)";
    el.innerHTML = '<div style="height:7px;background:' + grad + '"></div><div style="padding:22px 32px 26px"><div class="rc-head" style="font-size:24px;color:#9FB8FF"></div><bdi class="rc-title" style="display:block;font-size:38px;font-weight:700;margin-top:8px;line-height:1.25"></bdi><bdi class="rc-ch" style="display:block;font-size:26px;color:#8E9AAB"></bdi><div style="margin-top:22px;height:7px;border-radius:4px;background:rgba(255,255,255,.12);overflow:hidden"><div class="rc-bar" style="height:100%;width:100%;background:' + grad + ';transition:width 1s linear"></div></div><div class="rc-count" style="font-size:22px;color:#8E9AAB;margin-top:8px"></div><div style="display:flex;gap:18px;margin-top:22px"><div class="rc-btn rc-watch focusable" tabindex="0"></div><div class="rc-btn rc-later focusable" tabindex="0"></div></div></div>';
    el.querySelector(".rc-head").textContent = "🔔  " + t("remind_now") + " · " + hm(r.s);
    el.querySelector(".rc-title").textContent = r.t;
    el.querySelector(".rc-ch").textContent = r.n;
    const watch = el.querySelector(".rc-watch"), later = el.querySelector(".rc-later");
    watch.textContent = t("watch_now");
    later.textContent = t("remind_later");
    [watch, later].forEach((b, i) => {
      b.style.cssText = "flex:1;text-align:center;font-size:28px;padding:16px 10px;border-radius:18px;border:3px solid transparent;" + (i === 0 ? "background:" + grad + ";color:#fff;font-weight:700" : "background:rgba(255,255,255,.08);color:#D6DEE8");
      b.addEventListener("focus", () => {
        b.style.borderColor = "#fff";
        b.style.transform = "scale(1.05)";
      });
      b.addEventListener("blur", () => {
        b.style.borderColor = "transparent";
        b.style.transform = "";
      });
    });
    document.body.appendChild(el);
    let left = 15, tm = 0;
    const close = () => {
      clearInterval(tm);
      el.remove();
    };
    const go = () => {
      close();
      back();
      ["pick", "sched"].forEach((id) => $(id).classList.add("hidden"));
      $("pick").classList.remove("center");
      if (!$("side").classList.contains("hidden")) closeSide();
      if ($("guide").classList.contains("hidden")) playerScope();
      openByName(r.n, r.pl, r.pid);
    };
    watch.onclick = go;
    later.onclick = () => {
      close();
      back();
    };
    const draw = () => {
      el.querySelector(".rc-count").textContent = t("remind_auto", left);
      el.querySelector(".rc-bar").style.width = left / 15 * 100 + "%";
    };
    draw();
    tm = setInterval(() => {
      left--;
      if (left <= 0) return go();
      draw();
    }, 1e3);
    Nav.setScope(el, () => {
      close();
      back();
    });
    Nav.focus(watch);
  }
  function openByName(name, plId, pid) {
    if (pid && pl && pl.id !== pid && !channels.some((c2) => c2.name === name && c2._pl === pid)) {
      const other = Store.playlists().find((p) => p.id === pid && !p.off);
      if (other) {
        const c2 = ((Store.channels(pid) || {}).channels || []).find((x) => x.name === name);
        Store.saveLast({ pl: pid, group: c2 ? c2.group : ALL, name, url: c2 ? c2.url : "" });
        openGuide(other, null, true);
        return;
      }
    }
    let i = channels.findIndex((c2) => c2.name === name && (c2._pl || "") === (plId || ""));
    if (i < 0) i = channels.findIndex((c2) => c2.name === name);
    if (i < 0) return;
    const c = channels[i];
    if (c.group && groupsOf(channels).includes(c.group)) {
      group = c.group;
      setShown(inGroup(group));
      const j = shown.indexOf(c);
      if (j >= 0) {
        prev = -1;
        play(j);
        return;
      }
    }
    group = ALL;
    setShown(channels);
    prev = -1;
    play(i);
  }
  function findProgramme(back) {
    inputDialog(t("find_prog_title"), "", false, (q) => {
      q = String(q || "").trim().toLowerCase();
      const hits = [];
      if (q.length >= 2) {
        const now = Date.now();
        channels.forEach((c) => {
          Epg.list(c).forEach((p) => {
            if (p.e > now && String(p.t || "").toLowerCase().includes(q)) hits.push({ c, p });
          });
        });
      }
      hits.sort((a, b) => (a.p.s <= Date.now() ? 0 : 1) - (b.p.s <= Date.now() ? 0 : 1) || a.p.s - b.p.s);
      const top = hits.slice(0, 60);
      if (!top.length) {
        toast(t("find_prog_none"));
        return back();
      }
      const sameDay = (ms) => new Date(ms).toDateString() === (/* @__PURE__ */ new Date()).toDateString();
      const when = (ms) => ms <= Date.now() ? hm(ms) + " ▶" : sameDay(ms) ? hm(ms) : new Date(ms).toLocaleDateString(LANG, { day: "numeric", month: "numeric" }) + " " + hm(ms);
      $("pick").classList.add("center");
      pick(t("find_prog_title"), top.map((h) => ({ label: when(h.p.s) + "  " + h.p.t + "  —  " + dispName(h.c) })), (i) => {
        const h = top[i];
        if (h.p.s <= Date.now()) openByName(h.c.name, h.c._pl);
        else {
          remToggle(h.c, h.p);
          back();
        }
      }, back);
    }, back);
  }
  let backupTried = /* @__PURE__ */ new Set(), backupChain = false;
  function bkNorm(s) {
    return String(s || "").toLowerCase().replace(/\(.*?\)|\[.*?\]/g, " ").replace(/\b(hd|fhd|uhd|sd|4k|hevc|h265|orig|original|50fps)\b/g, " ").replace(/[^0-9a-zЀ-ӿ֐-׿؀-ۿ぀-ヿ一-鿿가-힯]/g, "");
  }
  let lastKeyAt = 0;
  document.addEventListener("keydown", () => {
    lastKeyAt = Date.now();
  }, true);
  document.addEventListener("mousedown", () => {
    lastKeyAt = Date.now();
  }, true);
  function tryBackupChannel(c) {
    return false;
    if (!c || vod || arch || split >= 0 || screen !== "player") return false;
    const k0 = bkNorm(c.name);
    if (!k0 || !shown.some((x) => x !== c && x.url !== c.url && !backupTried.has(x.url) && bkNorm(x.name) === k0)) return false;
    const at = Date.now();
    setTimeout(() => {
      if (lastKeyAt > at || playingCh !== c || vod || arch || screen !== "player") return;
      if (!backupNow(c)) toast(t("play_error"));
    }, 4e3);
    toast(t("play_error"));
    return true;
  }
  function backupNow(c) {
    backupTried.add(c.url);
    const k = bkNorm(c.name);
    let best = -1, bd = 1e9;
    shown.forEach((x, i) => {
      if (x === c || x.url === c.url || backupTried.has(x.url)) return;
      const sameN = k && bkNorm(x.name) === k;
      if (!sameN) return;
      const d = Math.abs(i - cur);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    if (best < 0) return false;
    Store.addLog((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — " + c.name + "\n→ " + shown[best].name);
    toast(t("backup_source_on", dispName(shown[best])));
    backupChain = true;
    play(best);
    return true;
  }
  try {
    if (window.tizen && tizen.tvinputdevice) {
      ["ChannelUp", "ChannelDown", "ColorF1Green", "ColorF2Yellow", "MediaPlayPause", "MediaPlay", "MediaPause", "MediaRewind", "MediaFastForward", "Info", "Guide", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9"].forEach((k) => {
        try {
          tizen.tvinputdevice.registerKey(k);
        } catch (e) {
        }
      });
    }
  } catch (e) {
  }
  function clockValue() {
    const c = Store.clock();
    if (c !== "right" && c !== "left") return t("clock_off");
    return t(c === "right" ? "clock_right" : "clock_left") + " · " + t(Store.clockRainbow() ? "clock_rainbow" : "clock_white");
  }
  function chooseClock(back) {
    const vals = ["off", "right", "left"];
    pick(t("st_clock"), vals.map((v) => ({ label: t("clock_" + v), on: v === Store.clock() })), (i) => {
      Store.saveClock(vals[i]);
      applyClock();
      if (i === 0) return back();
      pick(
        t("clock_style"),
        [{ label: t("clock_white"), on: !Store.clockRainbow() }, { label: t("clock_rainbow"), on: Store.clockRainbow() }],
        (j) => {
          Store.saveClockRainbow(j === 1);
          applyClock();
          back();
        },
        back
      );
    }, back);
  }
  function applyClock() {
    const el = $("clock");
    const c = Store.clock();
    el.classList.toggle("hidden", c !== "right" && c !== "left");
    el.classList.toggle("left", c === "left");
    el.classList.toggle("rainbow", Store.clockRainbow());
    el.textContent = hm(Date.now());
  }
  setInterval(() => {
    if (!$("clock").classList.contains("hidden")) $("clock").textContent = hm(Date.now());
  }, 5e3);
  applyClock();
  function epgSettings(back) {
    const list = Store.playlists();
    if (!list.length) {
      doc(t("st_epg"), t("empty_playlists"), back);
      return;
    }
    pick(t("st_epg"), list.map((p) => ({ label: p.name })), (i) => epgOne(list[i], () => epgSettings(back)), back);
  }
  function epgOne(p, back) {
    const data = Store.channels(p.id) || {};
    const own = (p.epg || "").trim();
    const used = data.epg || [];
    const rep = Epg.lastReport(p.id);
    let text = t("epg_used") + "\n" + (used.length ? used.join("\n") : t("epg_none")) + "\n\n" + t("epg_last") + " ";
    if (!rep) text += t("epg_never");
    else {
      text += new Date(rep.time).toLocaleString(LANG);
      (rep.report || []).forEach((r) => {
        text += "\n" + (r.ok ? t("epg_rep_ok", r.url, r.n, r.sec) : r.url + ": " + r.err);
      });
    }
    text += "\n\n" + t("epg_note");
    doc(p.name + " · " + t("st_epg"), text, () => pick(p.name, [{ label: t("epg_own") + (own ? ": " + own.split(/\s+/)[0] + (own.split(/\s+/).length > 1 ? " …" : "") : "") }, { label: t("epg_refresh") }], (j) => {
      if (j === 0) inputDialog(t("epg_own_hint"), own, false, (v) => {
        const all = Store.playlists();
        const x = all.find((q) => q.id === p.id);
        if (x) {
          x.epg = v;
          Store.savePlaylists(all);
        }
        setTimeout(() => epgOne(x || p, back), 0);
      }, () => epgOne(p, back));
      else {
        toast(t("epg_reloading"));
        M3U.load(p, t("no_group"), (n) => t("channel_n", n)).then((fresh) => {
          Store.saveChannels(p.id, fresh);
          return Epg.reload(p.id, fresh.epg || [], fresh.channels);
        }).then(() => {
          toast(t("refreshed"));
          if (pl && pl.id === p.id) refreshProgs();
        }).catch((e) => toast(t("refresh_failed", errorText(e))));
        back();
      }
    }, back));
  }
  function allProfiles() {
    const m = Store.mainProfile() || {};
    return [{ id: "", name: m.name || "", kids: false, pin: m.pin || null }].concat(Store.profiles().filter((x) => x && x.id));
  }
  function activeProfile() {
    const id = Store.profileId();
    return allProfiles().find((x) => x.id === id) || allProfiles()[0];
  }
  function profileName(p) {
    return p.name || (p.id ? "" : t("profile_main")) || t("profile_main");
  }
  function profileLabel(p) {
    return profileName(p) + (p.kids ? " · " + t("profile_kids") : "") + (p.pin ? " 🔒" : "");
  }
  function saveProfile(p) {
    if (!p.id) {
      Store.saveMainProfile({ name: p.name || "", pin: p.pin || null });
      return;
    }
    Store.saveProfiles(Store.profiles().map((x) => x.id === p.id ? p : x));
  }
  function askProfilePin(p, then, back) {
    inputDialog(t("profile_enter_pin", profileName(p)), "", "pin", (v, err) => {
      if (Date.now() < pinLockUntil) {
        err(t("pin_wait", Math.ceil((pinLockUntil - Date.now()) / 1e3)));
        return false;
      }
      if (v !== p.pin) {
        if (++pinFails >= 5) {
          pinFails = 0;
          pinLockUntil = Date.now() + 6e4;
          err(t("pin_wait", 60));
        } else err(t("pin_wrong"));
        pinSave();
        return false;
      }
      pinFails = 0;
      pinSave();
      setTimeout(then, 0);
    }, back, 4);
  }
  function switchProfile(p, back) {
    if (p.id === activeProfile().id) return back();
    const go = () => {
      Store.saveProfileId(p.id);
      toast(t("profile_switched", profileName(p)));
      setTimeout(() => location.reload(), 600);
    };
    if (p.pin) return askProfilePin(p, go, back);
    if (activeProfile().kids && !p.kids && Store.pin()) return checkPin(go, back);
    go();
  }
  function chooseProfile(back) {
    const list = allProfiles(), cur2 = activeProfile();
    const items = list.map((p) => ({ label: profileLabel(p), on: p.id === cur2.id }));
    items.push({ label: "+ " + t("profile_add") }, { label: t("profile_edit") });
    pick(t("st_profile"), items, (i) => {
      if (i < list.length) return switchProfile(list[i], back);
      if (cur2.kids) {
        toast(t("profile_kids_blocked"));
        return back();
      }
      if (i === list.length) return addProfile(back);
      pick(t("profile_edit"), list.map((p) => ({ label: profileLabel(p) })), (j) => editProfile(list[j].id, back), back);
    }, back);
  }
  function addProfile(back) {
    inputDialog(t("profile_name"), "", false, (v) => {
      if (!v) return false;
      const id = Math.random().toString(16).slice(2, 10);
      Store.saveProfiles(Store.profiles().concat([{ id, name: v.slice(0, 40), kids: false, pin: null }]));
      setTimeout(() => editProfile(id, back), 0);
    }, back);
  }
  function editProfile(id, back) {
    const p = allProfiles().find((x) => x.id === id);
    if (!p) return back();
    const again = () => editProfile(id, back);
    const items = [[t("profile_name") + ": " + profileName(p), () => inputDialog(t("profile_name"), profileName(p), false, (v) => {
      if (!v) return false;
      p.name = v.slice(0, 40);
      saveProfile(p);
      setTimeout(again, 0);
    }, again)]];
    if (id) items.push([t("profile_kids_mode") + ": " + t(p.kids ? "on" : "off"), () => {
      p.kids = !p.kids;
      saveProfile(p);
      again();
    }]);
    if (p.pin) items.push([t("profile_remove_pin"), () => askProfilePin(p, () => {
      p.pin = null;
      saveProfile(p);
      again();
    }, again)]);
    else items.push([t("profile_set_pin"), () => newPin((v) => {
      p.pin = v;
      saveProfile(p);
      again();
    }, again)]);
    if (id && id !== activeProfile().id) items.push([t("profile_delete"), () => ask(t("profile_delete_confirm", profileName(p)), t("profile_delete"), () => {
      const del = () => {
        Store.saveProfiles(Store.profiles().filter((x) => x.id !== id));
        try {
          ["fav@" + id, "last@" + id].forEach((k) => localStorage.removeItem("lupo." + k));
        } catch (e) {
        }
        back();
      };
      if (p.pin) askProfilePin(p, del, again);
      else del();
    }, again)]);
    pick(profileLabel(p), items.map((x) => ({ label: x[0] })), (i) => items[i][1](), back);
  }
  function chooseParental(back) {
    const toggle = () => {
      const on = !Store.parental();
      const apply = () => {
        Store.saveParental(on);
        if (pl) {
          const d = Store.channels(pl.id);
          if (d) {
            channels = noAdult(d.channels);
            keepGroup();
            setShown(inGroup(group));
          }
        }
        toast(t(on ? "parental_on" : "parental_off"));
        back();
      };
      if (on) ensurePin(apply, back);
      else checkPin(apply, back);
    };
    if (!Store.pin()) return toggle();
    pick(
      t("st_parental"),
      [{ label: t(Store.parental() ? "parental_show_adult" : "parental_hide_adult") }, { label: t("parental_change_pin") }],
      (i) => i === 0 ? toggle() : changePin(back),
      back
    );
  }
  function changePin(back) {
    checkPin(() => newPin((v) => {
      Store.savePin(v);
      toast(t("parental_pin_changed"));
      back();
    }, back), back);
  }
  function newPin(done, back) {
    inputDialog(t("pin_new"), "", "pin", (v, err) => {
      if (!/^\d{4}$/.test(v)) {
        err(t("pin_new"));
        return false;
      }
      setTimeout(() => inputDialog(t("pin_repeat"), "", "pin", (w, err2) => {
        if (w !== v) {
          err2(t("pin_mismatch"));
          return false;
        }
        setTimeout(() => done(v), 0);
      }, back, v.length), 0);
    }, back, 4);
  }
  function askAppPin(then) {
    if (!Store.appPin()) return then();
    const ask2 = () => inputDialog(t("pin_enter"), "", "pin", (v, err) => {
      if (Date.now() < pinLockUntil) {
        err(t("pin_wait", Math.ceil((pinLockUntil - Date.now()) / 1e3)));
        return false;
      }
      if (v === Store.appPin()) {
        pinFails = 0;
        pinSave();
        setTimeout(then, 0);
        return;
      }
      if (++pinFails >= 5) {
        pinFails = 0;
        pinLockUntil = Date.now() + 6e4;
        err(t("pin_wait", 60));
      } else err(t("pin_wrong"));
      pinSave();
      return false;
    }, () => askExit(ask2), Store.appPin().length);
    $("pin-cover").classList.remove("hidden");
    ask2();
  }
  const LEGAL_VERSION = 5;
  function legalAccepted() {
    try {
      return (+localStorage.getItem("lupo.legal") || 0) >= LEGAL_VERSION;
    } catch (e) {
      return false;
    }
  }
  function guideOnce() {
    let seen = true;
    try {
      seen = localStorage.getItem("lupo.guideSeen") === "1";
      localStorage.setItem("lupo.guideSeen", "1");
    } catch (e) {
    }
    return !seen;
  }
  function requireLegal(then) {
    if (legalAccepted()) return guideOnce() ? doc(t("guide_title"), t("guide_text"), then, [[t("ok"), then]]) : then();
    $("pin-cover").classList.remove("hidden");
    let checked = false;
    const render = (focusId) => {
      const btns = $("doc-btns");
      btns.innerHTML = "";
      const old = $("legal-check");
      if (old) old.remove();
      $("doc-title").textContent = t("legal_title");
      $("doc-text").textContent = t("legal_intro");
      $("doc-text").scrollTop = 0;
      const check = document.createElement("div");
      check.id = "legal-check";
      check.className = "pick-item focusable" + (checked ? " on" : "");
      check.tabIndex = 0;
      check.textContent = (checked ? "☑  " : "☐  ") + t("legal_check");
      $("doc").insertBefore(check, btns);
      const mk = (label, primary, act) => {
        const b = document.createElement("button");
        b.className = "btn" + (primary ? " primary" : "");
        b.textContent = label;
        b.onclick = act;
        btns.appendChild(b);
        return b;
      };
      const read = mk(t("legal_read"), false, () => {
        const back = () => render("read");
        check.remove();
        $("doc").classList.add("hidden");
        pick(t("legal_read"), [{ label: t("legal_terms") }, { label: t("legal_privacy") }], (i) => {
          if (i === 0) doc(t("legal_terms"), t("legal_terms_text") + "\n\n" + t("legal_terms_extra") + "\n\n" + t("legal_terms_extra2"), back);
          else doc(t("legal_privacy"), t("legal_privacy_text") + "\n\n" + t("legal_privacy_extra") + "\n\n" + t("legal_privacy_extra2") + "\n\n" + t("legal_privacy_tv"), back);
        }, back);
      });
      mk(t("exit_app"), false, exitApp);
      const ok = mk(t("legal_continue"), true, () => {
        if (!checked) return;
        try {
          localStorage.setItem("lupo.legal", String(LEGAL_VERSION));
          localStorage.setItem("lupo.legalAt", String(Date.now()));
        } catch (e) {
        }
        check.remove();
        $("doc").classList.add("hidden");
        let seen = false;
        try {
          seen = localStorage.getItem("lupo.featSeen") === "1";
          localStorage.setItem("lupo.featSeen", "1");
        } catch (e) {
        }
        const guide = () => guideOnce() ? doc(t("guide_title"), t("guide_text"), then, [[t("ok"), then]]) : then();
        if (seen) guide();
        else doc(t("features_title"), t("features_text"), guide, [[t("ok"), guide]]);
      });
      ok.disabled = !checked;
      check.onclick = () => {
        checked = !checked;
        render("check");
      };
      btns.classList.remove("hidden");
      $("doc").classList.remove("hidden");
      Nav.setScope($("doc"), () => askExit(() => render("check")));
      Nav.focus(focusId === "read" ? read : checked && focusId === "check" ? ok : check);
    };
    render("check");
  }
  function exitApp() {
    Player.stop();
    try {
      if (window.tizen) tizen.application.getCurrentApplication().exit();
    } catch (e) {
    }
    try {
      if (window.webOS) webOS.platformBack();
    } catch (e) {
    }
    try {
      window.close();
    } catch (e) {
    }
  }
  function splash(then) {
    const el = $("splash");
    el.classList.remove("hidden");
    setTimeout(() => {
      el.classList.add("out");
      setTimeout(() => {
        el.classList.add("hidden");
        then();
      }, 350);
    }, 1300);
  }
  const UPDATE_URL = "https://raw.githubusercontent.com/Marik4elove4ek/tvplayer-apk/main/tv/";
  function newerVer(a, b) {
    const x = String(a || "0").split(".").map(Number), y = String(b || "0").split(".").map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const d = (x[i] || 0) - (y[i] || 0);
      if (d) return d > 0;
    }
    return false;
  }
  function updText(url, ms) {
    const ac = typeof AbortController === "function" ? new AbortController() : null;
    const get = async () => {
      const r = await fetch(url, ac ? { cache: "no-store", signal: ac.signal } : { cache: "no-store" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.text();
    };
    return Promise.race([get(), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]).catch((e) => {
      try {
        if (ac) ac.abort();
      } catch (x) {
      }
      throw e;
    });
  }
  async function saveUpdate(v, files) {
    const d = await new Promise((res, rej) => {
      const r = indexedDB.open("lupo-update", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("files");
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    await new Promise((res, rej) => {
      const tx = d.transaction("files", "readwrite");
      tx.objectStore("files").put({ v, files, list: Object.keys(files), bad: null, at: Date.now() }, "current");
      tx.oncomplete = res;
      tx.onerror = tx.onabort = () => rej(tx.error);
    });
  }
  const UPD_PUBKEY = "2fad02aeff31c7a2452af0657b2b0c44aa5f71a672be7560a54ffdb166475204";
  const updUtf8 = (str) => {
    const b = unescape(encodeURIComponent(str)), a = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
    return a;
  };
  const updUnhex = (h) => {
    if (typeof h !== "string" || h.length % 2 || /[^0-9a-f]/i.test(h)) throw new Error("bad hex");
    const a = new Uint8Array(h.length / 2);
    for (let i = 0; i < a.length; i++) a[i] = parseInt(h.substr(i * 2, 2), 16);
    return a;
  };
  const updHex = (a) => {
    let r = "";
    for (let i = 0; i < a.length; i++) r += (a[i] < 16 ? "0" : "") + a[i].toString(16);
    return r;
  };
  function updNacl() {
    if (window.nacl) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "js/nacl-fast.min.js";
      s.onload = () => window.nacl ? res() : rej(new Error("no nacl"));
      s.onerror = () => rej(new Error("cannot load nacl"));
      document.body.appendChild(s);
    });
  }
  async function updVerify(info) {
    if (!info || typeof info.manifest !== "string" || typeof info.sig !== "string") throw new Error("update is not signed");
    await updNacl();
    if (!nacl.sign.detached.verify(updUtf8(info.manifest), updUnhex(info.sig), updUnhex(UPD_PUBKEY))) throw new Error("bad update signature");
    const m = JSON.parse(info.manifest);
    if (!m || !/^\d{1,3}(\.\d{1,3}){1,2}$/.test(String(m.v)) || !/^\d[\d.]*\/$/.test(String(m.base)) || !Array.isArray(m.files) || !m.files.length || !m.h) throw new Error("bad manifest");
    for (const f of m.files) if (!/^(body\.html|css\/[A-Za-z0-9_.-]+|js\/[A-Za-z0-9_.-]+)$/.test(f) || !/^[0-9a-f]{128}$/.test(m.h[f] || "")) throw new Error("bad manifest entry");
    return m;
  }
  async function updFiles(info) {
    const m = await updVerify(info);
    const files = {};
    for (const f of m.files) {
      files[f] = await updText(UPDATE_URL + m.base + f, 3e4);
      if (updHex(nacl.hash(updUtf8(files[f]))) !== m.h[f]) throw new Error("file does not match signature: " + f);
    }
    if (!files["js/app.js"] || !files["js/app.js"].includes("VERSION = '" + m.v + "'") || !files["body.html"] || !files["css/app.css"]) throw new Error("files of another version");
    return { v: m.v, files };
  }
  let updBusy = false;
  async function checkUpdate(back) {
    if (updBusy) return;
    if (DESK) return deskUpdate(back);
    updBusy = true;
    toast(t("update_checking"));
    let info;
    try {
      info = JSON.parse(await updText(UPDATE_URL + "version.json?t=" + Date.now(), 1e4));
    } catch (e) {
      updBusy = false;
      if (screen !== "settings") return;
      toast(t("update_check_failed"));
      Store.addLog((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — update check\n" + (e && (e.message || e.name) || e));
      back();
      return;
    }
    updBusy = false;
    if (screen !== "settings") return;
    let sv = null;
    try {
      sv = (await updVerify(info)).v;
    } catch (e) {
      Store.addLog((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — update check\n" + (e && (e.message || e.name) || e));
    }
    if (screen !== "settings") return;
    if (!sv || !newerVer(sv, VERSION)) {
      toast(t("update_latest", VERSION));
      back();
      return;
    }
    info = { v: sv, manifest: info.manifest, sig: info.sig };
    $("pick").classList.add("center");
    pick(t("update_title", info.v) + "\n" + t("update_msg"), [{ label: t("update_btn") }, { label: t("update_later") }], async (i) => {
      if (i !== 0) return back();
      toast(t("update_downloading"));
      try {
        const up = await updFiles(info);
        await saveUpdate(up.v, up.files);
        Player.stop();
        location.reload();
      } catch (e) {
        toast(t("update_failed"));
        Store.addLog((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — update " + info.v + "\n" + (e && (e.message || e.name) || e));
        back();
      }
    }, back);
  }
  async function deskUpdate(back) {
    updBusy = true;
    toast(t("update_checking"));
    let r = null;
    try {
      r = await DESK.check();
    } catch (e) {
      r = { err: String(e && e.message || e) };
    }
    updBusy = false;
    if (screen !== "settings") return;
    if (!r || r.err) {
      toast(t("update_check_failed"));
      Store.addLog((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — update check\n" + (r && r.err || "?"));
      return back();
    }
    if (!r.v) {
      toast(t("update_latest", SHOWN_VERSION));
      return back();
    }
    $("pick").classList.add("center");
    pick(t("update_title", r.v) + "\n" + t("update_msg"), [{ label: t("update_btn") }, { label: t("update_later") }], async (i) => {
      if (i !== 0) return back();
      toast(t("update_downloading"));
      try {
        const d = await DESK.download();
        if (!d || d.err) throw new Error(d && d.err || "download");
        Player.stop();
        DESK.install();
      } catch (e) {
        toast(t("update_failed"));
        Store.addLog((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — update " + r.v + "\n" + (e && (e.message || e.name) || e));
        back();
      }
    }, back);
  }
  const T_START = Date.now();
  let lastUpdCheck = 0, updReady = false, updRunning = false;
  function badNow(v) {
    try {
      return localStorage.getItem("lupo.badVersion") === v && Date.now() - (+localStorage.getItem("lupo.badAt") || 0) < 12 * 36e5;
    } catch (e) {
      return false;
    }
  }
  async function quietUpdate(why) {
    if (DESK) return;
    if (updRunning || updBusy) return;
    if (updReady) {
      if (why === "return" || Date.now() - T_START < 18e4) {
        Player.stop();
        location.reload();
      }
      return;
    }
    if (Date.now() - lastUpdCheck < 2 * 6e4) return;
    lastUpdCheck = Date.now();
    updRunning = true;
    try {
      const info = JSON.parse(await updText(UPDATE_URL + "version.json?t=" + Date.now(), 1e4));
      const sv = (await updVerify(info)).v;
      if (newerVer(sv, VERSION) && !badNow(sv)) {
        const up = await updFiles(info);
        await saveUpdate(up.v, up.files);
        updReady = true;
        Store.addNote((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — update " + up.v + " downloaded (" + why + ")");
        if (why === "return" || document.hidden || Date.now() - T_START < 18e4) {
          Player.stop();
          location.reload();
        }
      }
    } catch (e) {
      Store.addLog((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — update (" + why + ")\n" + (e && (e.message || e.name) || e));
    }
    updRunning = false;
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (updReady && !DESK) location.reload();
      return;
    }
    quietUpdate("return");
    if (pl && Date.now() - plFreshAt > 3 * 36e5) staleRefresh(pl);
  });
  setTimeout(() => quietUpdate("start"), 3e4);
  setTimeout(() => quietUpdate("start"), 18e4);
  setInterval(() => quietUpdate("hourly"), 36e5);
  let tight = 0;
  try {
    tight = +localStorage.getItem("lupo.tight") || 0;
  } catch (e) {
  }
  async function memoryGuard() {
    try {
      const u = await navigator.storage.estimate();
      if (!u.quota) return;
      const part = u.usage / u.quota;
      const lvl = part > 0.85 ? 2 : part > 0.7 ? 1 : 0;
      const was = tight;
      if (lvl > tight) tight = lvl;
      else if (part < 0.4) tight = 0;
      if (tight !== was) {
        try {
          localStorage.setItem("lupo.tight", String(tight));
        } catch (e) {
        }
        Store.addNote((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — memory " + Math.round(u.usage / 1e6) + " / " + Math.round(u.quota / 1e6) + " MB → mode " + tight + (TV_MODEL ? " · " + TV_MODEL : ""));
      }
      Epg.setTight(tight >= 1);
      if (!lvl || !pl) return;
      if (tight >= 1) Epg.prune([pl.id]);
      if (tight >= 2) Store.pruneChannels([pl.id], true);
    } catch (e) {
    }
  }
  setInterval(memoryGuard, 30 * 6e4);
  async function preloadPlaylists() {
    for (const p of Store.playlists().filter((x) => !x.off)) {
      if (Store.channels(p.id) || pl && pl.id === p.id) continue;
      try {
        Store.saveChannels(p.id, await M3U.load(p, t("no_group"), (n) => t("channel_n", n)), tight >= 2);
        if (group === GFAV && cur >= 0) {
          setShown(inGroup(GFAV));
          if (!$("guide").classList.contains("hidden")) renderGuide();
        }
      } catch (e) {
        Store.addLog((/* @__PURE__ */ new Date()).toLocaleString(LANG) + " — " + p.name + "\n" + errorText(e));
      }
    }
  }
  async function devPlaylists() {
    if (Store.playlists().length) return;
    try {
      const r = await fetch("dev.json", { cache: "no-store" });
      if (!r.ok) return;
      const list = (await r.json()).playlists || [];
      if (list.length) Store.savePlaylists(list.map((p, i) => Object.assign({ id: "dev" + i, type: "m3u", epg: "" }, p)));
    } catch (e) {
    }
  }
  Promise.all([Store.ready(), autoRestore().then(devPlaylists), new Promise((r) => splash(r))]).then(() => new Promise((r) => requireLegal(r))).then(() => new Promise((r) => askAppPin(r))).then(() => {
    $("pin-cover").classList.add("hidden");
    const ids = Store.playlists().map((p) => p.id);
    Store.pruneChannels(ids);
    Epg.prune(ids);
    Epg.setTight(tight >= 1);
    setTimeout(memoryGuard, 3e3);
    setTimeout(preloadPlaylists, 8e3);
    const on = Store.playlists().filter((p) => !p.off);
    const last = Store.last();
    const lastPl = last && on.find((p) => p.id === last.pl) || on[0];
    if (!lastPl) return openPlaylists();
    const died = Player.died();
    if (died && died.ph === "open") {
      const track = died.w === "track" && died.e === "av" && !!died.k;
      if (track) {
        const l = noTrackList().filter((k) => k !== died.k);
        l.push(died.k);
        try {
          localStorage.setItem("lupo.noTrack", JSON.stringify(l.slice(-300)));
        } catch (e) {
        }
      }
      const toWeb = !track && died.e === "av" && !!died.k && !webList().includes(died.k) && !noWebList().includes(died.k);
      if (toWeb) {
        const l = webList();
        l.push(died.k);
        try {
          localStorage.setItem("lupo.webEngine", JSON.stringify(l.slice(-300)));
        } catch (e) {
        }
      } else if (!track) crashHold = true;
      const d = new Date(died.t || Date.now());
      Store.addLog(d.toLocaleDateString(LANG) + " " + hm(d) + " — " + (died.n || "") + "\n" + (died.e === "web" ? "hls.js" : "AVPlay") + (died.w === "track" ? ": the TV closed the app while switching the audio track or subtitles" : ": the TV closed the app while the channel was opening") + (toWeb ? " → hls.js" : "") + (died.u ? "\n" + died.u : ""));
    }
    openGuide(lastPl, null, !crashHold && last && last.pl === lastPl.id);
  });
  window.LUPO_OK = true;
})();
