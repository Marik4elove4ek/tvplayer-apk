var __defProp = Object.defineProperty;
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
(function() {
  if (!/Web0S|webOS/i.test(navigator.userAgent) || !window.fetch || window._lupoFetch) return;
  const real = window._lupoFetch = window.fetch.bind(window);
  window.fetch = function(url, opts) {
    return real(url, opts).catch((err) => {
      if (typeof url !== "string" || opts && opts.method && opts.method !== "GET") throw err;
      if (opts && opts.signal && opts.signal.aborted) throw err;
      return new Promise((res, rej) => {
        const x = new XMLHttpRequest();
        x.open("GET", url);
        x.responseType = "arraybuffer";
        x.onload = () => {
          try {
            const r = new Response(x.response, { status: x.status >= 200 && x.status <= 599 ? x.status : 200 });
            try {
              Object.defineProperty(r, "url", { value: x.responseURL || url });
            } catch (e) {
            }
            res(r);
          } catch (e) {
            rej(err);
          }
        };
        x.onerror = x.ontimeout = () => rej(err);
        if (opts && opts.signal) opts.signal.addEventListener("abort", () => {
          try {
            x.abort();
          } catch (e) {
          }
          rej(err);
        });
        x.send();
      });
    });
  };
})();
const M3U = /* @__PURE__ */ (() => {
  const ATTR = /([\w-]+)="([^"]*)"/g;
  const STREAM = /^\s*[A-Za-z][A-Za-z0-9+.\-]*:\/\//;
  function attrs(line) {
    const m = {};
    let a;
    ATTR.lastIndex = 0;
    while (a = ATTR.exec(line)) m[a[1].toLowerCase()] = a[2];
    return m;
  }
  function nameComma(line) {
    let q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"') q = !q;
      else if (c === "," && !q) return i;
    }
    return -1;
  }
  function parse(text, noGroup, channelName) {
    const channels = [];
    const epg = [];
    let name = null, logo = null, group = null, tvgId = null, cu = null, ua = null;
    let defCu = null;
    for (let raw of text.split(/\r?\n/)) {
      const line = raw.trim().replace(/^﻿/, "");
      if (!line) continue;
      if (/^#EXTM3U/i.test(line)) {
        const h = attrs(line);
        const hType = h.catchup || h["catchup-type"], hDays = cuDays(h);
        if (hType || h["catchup-source"] || hDays) defCu = { type: hType || null, src: h["catchup-source"] || null, days: hDays };
        for (const k of ["url-tvg", "x-tvg-url", "tvg-url"]) {
          if (h[k]) h[k].split(",").map((s) => s.trim()).filter((s) => /^http/i.test(s)).forEach((s) => {
            if (!epg.includes(s)) epg.push(s);
          });
        }
      } else if (/^#EXTINF/i.test(line)) {
        const a = attrs(line);
        logo = a["tvg-logo"] || null;
        group = a["group-title"] || null;
        tvgId = a["tvg-id"] || null;
        const days = cuDays(a), type = a.catchup || a["catchup-type"];
        cu = type || a["catchup-source"] || days ? { type: type || null, src: a["catchup-source"] || null, days } : null;
        if (cu && /^(disabled|none)$/i.test(cu.type || "")) cu = null;
        const c = nameComma(line);
        name = c >= 0 ? line.substring(c + 1).trim() : null;
        if (!name) name = a["tvg-name"] || null;
      } else if (/^#EXTGRP:/i.test(line)) {
        group = line.substring(line.indexOf(":") + 1).trim();
      } else if (/^#EXTVLCOPT:\s*http-user-agent=/i.test(line)) {
        ua = line.slice(line.indexOf("=") + 1).trim() || null;
      } else if (line.startsWith("#")) {
      } else if (STREAM.test(line)) {
        channels.push(__spreadValues(__spreadValues(__spreadValues({
          name: name || channelName(channels.length + 1),
          url: fixUrl(line.split("|")[0].trim(), line),
          logo,
          group: group || noGroup,
          epgId: tvgId
        }, catchupFields(cu || defCu)), ua ? { ua } : {}), userAgentOf(line)));
        name = logo = group = tvgId = cu = ua = null;
      }
    }
    return { channels, epg };
  }
  const PROXY = "https://lupo-ritsa.kobozevmark.workers.dev";
  const PROXY2 = "https://lupo-proxy.vercel.app";
  const PROXY_REFS = ["ritsatv.ru", "gtrkvainah.ru"];
  function fixUrl(u, line) {
    if (/^https:\/\/ritsatv\.ru\/(oklive2|vlive2)\/[\w-]+\/\d+$/.test(u)) return PROXY2 + u.slice("https://ritsatv.ru".length);
    if (/^https:\/\/[\w-]+\.cdnvideo\.ru\/europaplus\//.test(u)) return PROXY2 + "/api/ritsa?u=" + encodeURIComponent(u);
    if (u.indexOf("https://ritsatv.ru") === 0) return PROXY + u.slice("https://ritsatv.ru".length);
    const m = /\|.*?Referer=([^&|]+)/i.exec(line || "");
    if (!m) return u;
    try {
      const ref = new URL(decodeURIComponent(m[1])).host, x = /^https:\/\/([^/]+)(\/.*)?$/i.exec(u);
      if (ref && x && PROXY_REFS.includes(ref.replace(/^www\./i, "").toLowerCase())) return PROXY + "/h/" + ref + "/" + x[1] + (x[2] || "/");
    } catch (e) {
    }
    return u;
  }
  function userAgentOf(line) {
    const m = /\|.*?User-Agent=([^&|]+)/i.exec(line);
    if (!m) return {};
    try {
      return { ua: decodeURIComponent(m[1]) };
    } catch (e) {
      return {};
    }
  }
  function cuDays(a) {
    const n = (v) => {
      const x = parseInt(String(v || "").trim(), 10);
      return x > 0 ? x : 0;
    };
    return n(a["catchup-days"]) || n(a.timeshift) || (n(a["tvg-rec"]) > 1 ? n(a["tvg-rec"]) : String(a["tvg-rec"] || "").trim() === "1" ? 7 : 0);
  }
  function catchupFields(c) {
    return c ? { catchup: c.type || "", catchupSource: c.src || null, catchupDays: c.days || 0 } : {};
  }
  function normalizeServer(input) {
    let s = input.trim().replace(/\s+/g, "").split("?")[0];
    for (const tail of ["/get.php", "/player_api.php", "/xmltv.php", "/panel_api.php", "/c/", "/live/"]) {
      const i = s.toLowerCase().indexOf(tail);
      if (i > 0) s = s.substring(0, i);
    }
    s = s.replace(/\/+$/, "");
    if (!/^https?:\/\//i.test(s)) s = "http://" + s;
    return s;
  }
  async function getText(url) {
    let r;
    const ac = typeof AbortController === "function" ? new AbortController() : null;
    const tm = ac ? setTimeout(() => {
      try {
        ac.abort();
      } catch (e) {
      }
    }, 6e4) : 0;
    try {
      r = await fetch(url, ac ? { cache: "no-store", signal: ac.signal } : { cache: "no-store" });
      if (!r.ok) throw new LupoError("err_http", r.status);
      return await r.text();
    } catch (e) {
      if (e instanceof LupoError) throw e;
      throw new LupoError("err_no_connection");
    } finally {
      clearTimeout(tm);
    }
  }
  async function loadXtream(p, noGroup, channelName) {
    const base = normalizeServer(p.server);
    const u = encodeURIComponent(p.user), pw = encodeURIComponent(p.pass);
    const api = "".concat(base, "/player_api.php?username=").concat(u, "&password=").concat(pw);
    let auth;
    try {
      auth = JSON.parse(await getText(api));
    } catch (e) {
      if (e instanceof LupoError) throw e;
      throw new LupoError("err_not_xtream");
    }
    const info = auth && auth.user_info;
    if (!info || Number(info.auth) !== 1) throw new LupoError("err_bad_login");
    if (info.status && !/^active$/i.test(info.status)) throw new LupoError("err_inactive", info.status);
    try {
      const tz = auth.server_info && auth.server_info.timezone;
      const host = new URL(base).host.toLowerCase();
      if (tz && host) {
        new Intl.DateTimeFormat("en-US", { timeZone: tz });
        const all = JSON.parse(localStorage.getItem("lupo.xtz") || "{}");
        if (all[host] !== tz) {
          all[host] = tz;
          localStorage.setItem("lupo.xtz", JSON.stringify(all));
        }
      }
    } catch (e) {
    }
    const cats = {};
    try {
      JSON.parse(await getText(api + "&action=get_live_categories")).forEach((c) => {
        cats[c.category_id] = c.category_name;
      });
    } catch (e) {
    }
    let list;
    try {
      list = JSON.parse(await getText(api + "&action=get_live_streams"));
    } catch (e) {
      if (e instanceof LupoError) throw e;
      throw new LupoError("err_not_xtream");
    }
    if (!Array.isArray(list)) throw new LupoError("err_no_channels");
    const channels = list.filter((o) => o.stream_id != null).map((o) => __spreadValues({
      name: o.name || channelName(o.stream_id),
      url: "".concat(base, "/live/").concat(u, "/").concat(pw, "/").concat(o.stream_id, ".m3u8"),
      logo: o.stream_icon || null,
      group: cats[o.category_id] || noGroup,
      epgId: o.epg_channel_id || null
    }, Number(o.tv_archive) === 1 ? { catchup: "xc", catchupDays: +o.tv_archive_duration || 0 } : {}));
    if (!channels.length) throw new LupoError("err_no_channels");
    return { channels, epg: ["".concat(base, "/xmltv.php?username=").concat(u, "&password=").concat(pw)] };
  }
  function guessEpg(url, channels) {
    try {
      const u = new URL(url);
      const user2 = u.searchParams.get("username"), pass2 = u.searchParams.get("password");
      if (/get\.php$/i.test(u.pathname) && user2 && pass2)
        return u.origin + "/xmltv.php?username=" + encodeURIComponent(user2) + "&password=" + encodeURIComponent(pass2);
    } catch (e) {
    }
    const counts = /* @__PURE__ */ new Map();
    channels.slice(0, 300).forEach((c) => {
      const m = /^(https?:\/\/[^/]+)\/(?:live\/)?([^/]+)\/([^/]+)\/\d+(\.\w+)?(\?|$)/.exec(c.url || "");
      if (m) {
        const k = m[1] + "|" + m[2] + "|" + m[3];
        counts.set(k, (counts.get(k) || 0) + 1);
      }
    });
    let best = null, n = 0;
    counts.forEach((v, k) => {
      if (v > n) {
        n = v;
        best = k;
      }
    });
    if (!best || n < Math.min(5, channels.length)) return null;
    const [origin, user, pass] = best.split("|");
    const enc = (v) => {
      try {
        return encodeURIComponent(decodeURIComponent(v));
      } catch (e) {
        return encodeURIComponent(v);
      }
    };
    return origin + "/xmltv.php?username=" + enc(user) + "&password=" + enc(pass);
  }
  async function load(p, noGroup, channelName) {
    const own = (p.epg || "").split(/[,\n ;]/).map((s) => s.trim()).filter((s) => /^http/i.test(s));
    let res;
    if (p.type === "xtream") res = await loadXtream(p, noGroup, channelName);
    else {
      res = parse(await getText(p.url.trim()), noGroup, channelName);
      if (!res.channels.length) throw new LupoError("err_empty_playlist");
      if (!res.epg.length) {
        const g = guessEpg(p.url.trim(), res.channels);
        if (g) res.epg.push(g);
      }
    }
    res.epgPlaylist = res.epg.slice();
    if (own.length) res.epg = own;
    return res;
  }
  return { parse, load, normalizeServer };
})();
class LupoError extends Error {
  constructor(key, arg) {
    super(key);
    this.key = key;
    this.arg = arg;
  }
}
