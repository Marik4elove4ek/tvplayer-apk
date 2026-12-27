const Player = (() => {
  const video = document.getElementById("video");
  const subBox = document.getElementById("subs");
  const av = (() => {
    try {
      return window.webapis && webapis.avplay ? webapis.avplay : null;
    } catch (e) {
      return null;
    }
  })();
  const lg = !av && /Web0S|webOS/i.test(navigator.userAgent);
  const handlers = {};
  let avClosedAt = 0, avClosedHost = "", avTry = 0;
  function hostOf(u) {
    try {
      return new URL(String(u).split("|")[0]).host;
    } catch (e) {
      return "";
    }
  }
  let hls = null, ts = null, token = 0, avSub = -1, buffer = "medium", rect = null;
  let playing = false, avBuf = false, opening = false;
  let videoHidden = false;
  function hideVideo(on2) {
    on2 = !!on2;
    if (on2 === videoHidden) return;
    videoHidden = on2;
    video.style.visibility = on2 ? "hidden" : "";
    if (av && playing) {
      if (on2) {
        try {
          av.setDisplayRect(0, 0, 1, 1);
        } catch (e) {
        }
      } else avRect();
    }
  }
  function ratioK(v) {
    const p = String(v).split(":");
    if (p.length !== 2) return 0;
    const a = parseFloat(p[0]), b = parseFloat(p[1]);
    return a > 0 && b > 0 ? a / b : 0;
  }
  function boxOf(r) {
    const b = r || { x: 0, y: 0, w: 1920, h: 1080 };
    if (size === "cinema") {
      const w = Math.round(b.w * 4 / 3), h2 = Math.round(b.h * 4 / 3);
      return { x: b.x - Math.round((w - b.w) / 2), y: b.y - Math.round((h2 - b.h) / 2), w, h: h2 };
    }
    const k = ratioK(size);
    if (!k) return b;
    if (b.w / b.h > k) {
      const w = Math.round(b.h * k);
      return { x: b.x + Math.round((b.w - w) / 2), y: b.y, w, h: b.h };
    }
    const h = Math.round(b.w / k);
    return { x: b.x, y: b.y + Math.round((b.h - h) / 2), w: b.w, h };
  }
  let introHide = false;
  const INTRO_MS = 2200;
  function avRect() {
    if (introHide) return;
    const b = boxOf(rect);
    try {
      av.setDisplayRect(b.x, b.y, b.w, b.h);
    } catch (e) {
      const f = rect || { x: 0, y: 0, w: 1920, h: 1080 };
      try {
        av.setDisplayRect(f.x, f.y, f.w, f.h);
      } catch (e2) {
      }
    }
  }
  let splitOn = false;
  function placeVideo() {
    if (splitOn) return;
    const s = video.style, b = boxOf(rect);
    if (rect || ratioK(size) > 0 || size === "cinema") {
      s.position = "absolute";
      s.left = b.x + "px";
      s.top = b.y + "px";
      s.width = b.w + "px";
      s.height = b.h + "px";
    } else {
      s.position = "";
      s.left = "";
      s.top = "";
      s.width = "";
      s.height = "";
    }
  }
  video.addEventListener("playing", () => {
    if (engineWeb) placeVideo();
  });
  function setRect(r) {
    rect = r;
    placeVideo();
    if (av && playing && !videoHidden) avRect();
  }
  function fail(msg) {
    playing = false;
    opening = false;
    mark(null);
    emit("error", msg);
  }
  function emit(name, arg) {
    (handlers[name] || []).forEach((f) => {
      try {
        f(arg);
      } catch (e) {
      }
    });
  }
  function on(name, f) {
    (handlers[name] = handlers[name] || []).push(f);
  }
  const tvi = (() => {
    try {
      return window.webapis && webapis.tvinfo && webapis.tvinfo.TvInfoMenuKey ? webapis.tvinfo : null;
    } catch (e) {
      return null;
    }
  })();
  function capGet(key) {
    try {
      return tvi.getMenuValue(tvi.TvInfoMenuKey[key]);
    } catch (e) {
      return void 0;
    }
  }
  function capIs(v, name) {
    return v !== void 0 && v !== null && tvi.TvInfoMenuValue && v === tvi.TvInfoMenuValue[name];
  }
  function capPick(v, map, def) {
    for (const n in map) if (capIs(v, n)) return map[n];
    return def;
  }
  function capOn() {
    return !!tvi && capIs(capGet("CAPTION_ONOFF_KEY"), "CAPTION_ON");
  }
  const CAP_RGB = {
    CAPTION_COLOR_WHITE: "255,255,255",
    CAPTION_COLOR_BLACK: "0,0,0",
    CAPTION_COLOR_RED: "255,0,0",
    CAPTION_COLOR_GREEN: "0,255,0",
    CAPTION_COLOR_BLUE: "0,0,255",
    CAPTION_COLOR_YELLOW: "255,255,0",
    CAPTION_COLOR_MAGENTA: "255,0,255",
    CAPTION_COLOR_CYAN: "0,255,255"
  };
  const CAP_OP = {
    CAPTION_OPACITY_SOLID: 1,
    CAPTION_OPACITY_FLASH: 1,
    CAPTION_OPACITY_SLIGHTLY_TRANSLUCENT: 0.75,
    CAPTION_OPACITY_TRANSLUCENT: 0.5,
    CAPTION_OPACITY_HIGHLY_TRANSLUCENT: 0.25,
    CAPTION_OPACITY_TRANSPARENT: 0
  };
  function capStyle() {
    const s = subBox.style;
    ["fontSize", "color", "background", "fontFamily", "fontVariant", "textShadow", "width", "margin", "padding"].forEach((k) => {
      s[k] = "";
    });
    if (!capOn()) return;
    const size2 = capPick(capGet("CAPTION_FONT_SIZE_KEY"), { CAPTION_SIZE_EXTRA_SMALL: 0.5, CAPTION_SIZE_SMALL: 0.75, CAPTION_SIZE_STANDARD: 1, CAPTION_SIZE_LARGE: 1.5, CAPTION_SIZE_EXTRA_LARGE: 2 }, 0);
    if (size2) s.fontSize = Math.round(40 * size2) + "px";
    const fg = capPick(capGet("CAPTION_FG_COLOR_KEY"), CAP_RGB, ""), fo = capPick(capGet("CAPTION_FG_OPACITY_KEY"), CAP_OP, 1);
    if (fg || fo < 1) s.color = "rgba(" + (fg || "255,255,255") + "," + fo + ")";
    const bo = capPick(capGet("CAPTION_BG_OPACITY_KEY"), CAP_OP, -1), bg = capPick(capGet("CAPTION_BG_COLOR_KEY"), CAP_RGB, "");
    const wo = capPick(capGet("CAPTION_WINDOW_OPACITY_KEY"), CAP_OP, -1), wc = capPick(capGet("CAPTION_WINDOW_COLOR_KEY"), CAP_RGB, "");
    if (bo > 0 || bo < 0 && bg) s.background = "rgba(" + (bg || "0,0,0") + "," + (bo < 0 ? 1 : bo) + ")";
    else if (wo > 0) s.background = "rgba(" + (wc || "0,0,0") + "," + wo + ")";
    if (s.background) {
      s.width = "fit-content";
      s.margin = "0 auto";
      s.padding = "4px 18px";
    }
    const f = capPick(capGet("CAPTION_FONT_STYLE_KEY"), {
      CAPTION_FONT_STYLE0: '"Courier New",Courier,monospace',
      CAPTION_FONT_STYLE1: '"Times New Roman",Times,serif',
      CAPTION_FONT_STYLE2: "Consolas,Menlo,monospace",
      CAPTION_FONT_STYLE3: "Arial,Helvetica,sans-serif",
      CAPTION_FONT_STYLE4: '"Comic Sans MS",fantasy',
      CAPTION_FONT_STYLE5: '"Brush Script MT",cursive',
      CAPTION_FONT_STYLE6: "caps"
    }, "");
    if (f === "caps") s.fontVariant = "small-caps";
    else if (f) s.fontFamily = f;
    const ec = "rgb(" + capPick(capGet("CAPTION_EDGE_COLOR_KEY"), CAP_RGB, "0,0,0") + ")";
    const ed = capPick(capGet("CAPTION_EDGE_TYPE_KEY"), {
      CAPTION_EDGE_NONE: "none",
      CAPTION_EDGE_RAISED: "1px 1px 0 E,2px 2px 0 E",
      CAPTION_EDGE_DEPRESSED: "-1px -1px 0 E,-2px -2px 0 E",
      CAPTION_EDGE_UNIFORM: "-2px 0 0 E,2px 0 0 E,0 -2px 0 E,0 2px 0 E",
      CAPTION_EDGE_DROP_SHADOWED: "3px 3px 4px E"
    }, "");
    if (ed) s.textShadow = ed.replace(/E/g, ec);
  }
  if (tvi) {
    try {
      tvi.showCaption(true);
    } catch (e) {
    }
    capStyle();
    ["ONOFF", "FONT_SIZE", "FONT_STYLE", "FG_COLOR", "FG_OPACITY", "BG_COLOR", "BG_OPACITY", "EDGE_TYPE", "EDGE_COLOR", "WINDOW_COLOR", "WINDOW_OPACITY"].forEach((k) => {
      try {
        tvi.addCaptionChangeListener(tvi.TvInfoMenuKey["CAPTION_" + k + "_KEY"], () => {
          capStyle();
          if (k === "ONOFF") emit("captions");
        });
      } catch (e) {
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        try {
          tvi.showCaption(true);
        } catch (e) {
        }
        capStyle();
      }
    });
  }
  function showSub(text) {
    subBox.textContent = text || "";
    subBox.classList.toggle("hidden", !text);
  }
  const MARK = "lupo.avOpen";
  let died = null, markCur = null, markT = null, nextTag = null;
  try {
    died = JSON.parse(localStorage.getItem(MARK) || "null");
    localStorage.removeItem(MARK);
  } catch (e) {
    died = null;
  }
  function markWrite() {
    try {
      if (markCur) localStorage.setItem(MARK, JSON.stringify(markCur));
      else localStorage.removeItem(MARK);
    } catch (e) {
    }
  }
  function mark(o) {
    clearTimeout(markT);
    markCur = o || null;
    markWrite();
  }
  function guard() {
    if (!markCur) return;
    clearTimeout(markT);
    markCur.ph = "open";
    markCur.w = "track";
    markCur.t = Date.now();
    markWrite();
    const my = token;
    markT = setTimeout(() => {
      if (my === token && markCur) {
        markCur.ph = "play";
        delete markCur.w;
        markWrite();
      }
    }, 15e3);
  }
  function setTag(x) {
    nextTag = x || null;
  }
  on("playing", () => {
    if (!markCur || markCur.ph !== "open") return;
    const my = token;
    clearTimeout(markT);
    markT = setTimeout(() => {
      if (my === token && markCur) {
        markCur.ph = "play";
        markWrite();
      }
    }, 3e4);
  });
  document.addEventListener("visibilitychange", () => {
    if (!markCur) return;
    if (document.hidden) {
      try {
        localStorage.removeItem(MARK);
      } catch (e) {
      }
    } else if (playing) {
      markCur.ph = "play";
      markWrite();
    }
  });
  const BUF = { small: 2, medium: 4, large: 8 };
  const AV_GAP = 900;
  function setBuffer(b) {
    buffer = BUF[b] ? b : "medium";
  }
  function stop() {
    introHide = false;
    const wasAv = !!av && !engineWeb && (playing || opening);
    token++;
    playing = false;
    opening = false;
    avBuf = false;
    mark(null);
    showSub("");
    splitStop();
    if (av) {
      try {
        av.stop();
      } catch (e) {
      }
      try {
        av.close();
      } catch (e) {
      }
      if (wasAv) {
        avClosedAt = Date.now();
        avClosedHost = hostOf(curUrl);
      }
    }
    if (hls) {
      hls.destroy();
      hls = null;
    }
    if (ts) {
      try {
        ts.destroy();
      } catch (e) {
      }
      ts = null;
    }
    video.removeAttribute("src");
    try {
      video.load();
    } catch (e) {
    }
    document.documentElement.classList.remove("av-on");
  }
  let engineWeb = false;
  let guessedFmt = null, triedTs = null;
  function fmtGet(u) {
    try {
      const v = JSON.parse(localStorage.getItem("lupo.fmt") || "{}")[u];
      return v === "hls" || v === "ts" ? v : null;
    } catch (e) {
      return null;
    }
  }
  function fmtSet(u, v) {
    try {
      const m = JSON.parse(localStorage.getItem("lupo.fmt") || "{}");
      if (m[u] === v) return;
      m[u] = v;
      const k = Object.keys(m);
      if (k.length > 600) delete m[k[0]];
      localStorage.setItem("lupo.fmt", JSON.stringify(m));
    } catch (e) {
    }
  }
  function fmtGuessHls(u) {
    const path = String(u).split("|")[0].split("?")[0].split("#")[0].replace(/\/+$/, "");
    if (!/^https?:/i.test(path)) return false;
    if (/\.[A-Za-z0-9]{2,4}$/.test(path.split("/").pop())) return false;
    return !/\/(movie|series)\/|\/live\/[^/]+\/[^/]+\/\d+$/i.test(path);
  }
  let nextUa = "";
  function setUa(u) {
    nextUa = u || "";
  }
  const tries = {};
  function tooMany(url) {
    const now = Date.now(), l = tries[url] = (tries[url] || []).filter((x) => now - x < 9e4);
    if (l.length >= 6) return true;
    l.push(now);
    const k = Object.keys(tries);
    if (k.length > 50) delete tries[k[0]];
    return false;
  }
  let curUrl = "";
  function mediaUrl() {
    try {
      if (hls && hls.levels && hls.levels.length) {
        const l = hls.levels[hls.currentLevel >= 0 ? hls.currentLevel : Math.max(0, hls.loadLevel)];
        const u = l && (l.uri || l.url);
        if (u) return Array.isArray(u) ? u[0] : u;
      }
    } catch (e) {
    }
    return playing ? curUrl : "";
  }
  let realKbps = 0;
  function start(url, opts) {
    const tag = nextTag;
    nextTag = null;
    if (tooMany(url)) {
      stop();
      playing = false;
      emit("giveup", url);
      return;
    }
    stop();
    realKbps = 0;
    curUrl = String(url || "").split("|")[0];
    const my = ++token;
    paused = false;
    everPlayed = false;
    engineWeb = !!(opts && opts.web) || !(av || lg);
    if (av) mark({ u: curUrl, k: tag ? tag.k : "", n: tag ? tag.n : "", e: engineWeb ? "web" : "av", ph: "open", t: Date.now() });
    avTry = 0;
    if (av && !engineWeb) {
      const wait = hostOf(url) && hostOf(url) === avClosedHost ? AV_GAP - (Date.now() - avClosedAt) : 0;
      if (wait > 0) {
        opening = true;
        setTimeout(() => {
          if (my === token) startAv(url, my);
        }, wait);
        return;
      }
      return startAv(url, my);
    }
    if (lg && !engineWeb) {
      video.src = url;
      playing = true;
      video.play().catch(() => {
      });
      if (!/\.(mp4|mkv|avi|mov|m4v|webm)(\?|$)|\/(movie|series)\//i.test(url)) setTimeout(() => {
        if (my === token && !everPlayed) fail("video: no picture in 12 s");
      }, 12e3);
      return;
    }
    const mem = opts && opts.tryTs ? "ts" : fmtGet(url);
    triedTs = opts && opts.tryTs ? url : null;
    guessedFmt = !/m3u8/i.test(url) && (mem === "hls" || !mem && fmtGuessHls(url)) ? url : null;
    const isHls = /m3u8/i.test(url) || mem === "hls" || !mem && fmtGuessHls(url);
    const isTs = !isHls && (mem === "ts" || /\.ts(\?|$)/i.test(url) || /\/live\/[^/]+\/[^/]+\/\d+(\?|$)/i.test(url));
    const sec = BUF[buffer];
    const oneView = /:\/\/(live\.uspeh\.my|[^/]*brdgstealth\.online)\//i.test(url);
    const slowEdge = oneView || /:\/\/([^/]*\.)?(usp11|wallantis)\.com\//i.test(url);
    if (isHls && window.Hls && Hls.isSupported()) {
      hls = new Hls({
        liveSyncDurationCount: slowEdge ? 3 : Math.max(2, Math.round(sec / 2)),
        maxBufferLength: sec * 6,
        enableWorker: true,
        startFragPrefetch: true,
        manifestLoadingMaxRetry: 4,
        levelLoadingMaxRetry: 6,
        fragLoadingMaxRetry: 8,
        nudgeMaxRetry: 10
      });
      let netRetries = 0, mediaRetries = 0;
      hls.on(Hls.Events.FRAG_LOADED, (ev, d) => {
        netRetries = 0;
        try {
          const f = d && d.frag, bytes = f && f.stats && f.stats.loaded || d.payload && d.payload.byteLength || 0;
          if (f && f.duration >= 0.5 && f.duration <= 60 && bytes) {
            const k = bytes * 8 / f.duration / 1e3;
            if (k >= 8) realKbps = realKbps ? realKbps * 0.7 + k * 0.3 : k;
          }
        } catch (e) {
        }
      });
      hls.subtitleDisplay = true;
      hls.on(Hls.Events.ERROR, (ev, d) => {
        if (!d.fatal) return;
        if (d.type === Hls.ErrorTypes.MEDIA_ERROR && !/bufferAppend|bufferAddCodec|IncompatibleCodecs/i.test(d.details || "") && mediaRetries++ < 2) hls.recoverMediaError();
        else if (d.type === Hls.ErrorTypes.MEDIA_ERROR) fail("HLS: " + (d.details || d.type));
        else if (d.type === Hls.ErrorTypes.NETWORK_ERROR && everPlayed && netRetries++ < 5) setTimeout(() => {
          if (my === token && hls) hls.startLoad();
        }, oneView ? 15e3 : 1e3);
        else if (guessedFmt === url && !everPlayed) {
          if (/ParsingError/i.test(d.details || "")) {
            fmtSet(url, "ts");
            start(url, opts);
          } else start(url, Object.assign({}, opts, { tryTs: true }));
        } else fail("HLS: " + (d.details || d.type) + (d.response && d.response.code ? " (" + d.response.code + ")" : ""));
      });
      hls.on(Hls.Events.MANIFEST_PARSED, (ev, d) => {
        const lv = d && d.levels || [];
        if (lv.length > 1 && lv.every((l) => !l.width && !l.height && !l.videoCodec)) {
          let top = 0;
          lv.forEach((l, i) => {
            if ((l.bitrate || 0) > (lv[top].bitrate || 0)) top = i;
          });
          try {
            hls.currentLevel = top;
          } catch (e) {
          }
        }
      });
      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => emit("tracks"));
      hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, () => emit("tracks"));
      if (video.textTracks) video.textTracks.onaddtrack = () => {
        if (my === token && hls && !hls.subtitleTracks.length) emit("tracks");
      };
      hls.loadSource(url);
      hls.attachMedia(video);
    } else if (isTs && window.mpegts && mpegts.isSupported()) {
      ts = mpegts.createPlayer({ type: "mpegts", isLive: true, url }, { enableWorker: true, liveBufferLatencyChasing: true });
      ts.on(mpegts.Events.ERROR, (type, detail) => fail("TS: " + type + " " + (detail || "")));
      ts.attachMediaElement(video);
      ts.load();
    } else {
      video.src = url;
    }
    playing = true;
    video.play().catch(() => {
    });
  }
  video.addEventListener("error", () => {
    if ((!av || engineWeb) && !hls && !ts && video.error) fail("video: " + (video.error.message || video.error.code));
  });
  video.addEventListener("loadedmetadata", () => {
    if (!hls) emit("tracks");
  });
  video.addEventListener("playing", () => {
    everPlayed = true;
    if (guessedFmt && hls) fmtSet(guessedFmt, "hls");
    if (triedTs && ts) {
      fmtSet(triedTs, "ts");
      triedTs = null;
    }
    if (lg && avBuf) {
      avBuf = false;
      emit("buffering", false);
    }
    emit("playing");
  });
  video.addEventListener("waiting", () => {
    if (lg && !engineWeb && playing && everPlayed) {
      avBuf = true;
      emit("buffering", true);
    }
  });
  let avT = -1, avStuck = 0;
  setInterval(() => {
    if (!(av || lg) || engineWeb || !playing || paused || sp.length || !everPlayed || avBuf) {
      avStuck = 0;
      avT = -1;
      return;
    }
    let t = -1, st = "";
    try {
      if (av) {
        t = av.getCurrentTime();
        st = av.getState();
      } else {
        t = video.currentTime;
        st = video.paused || video.ended ? "PAUSED" : "";
      }
    } catch (e) {
      return;
    }
    if (st === "PAUSED") {
      avStuck = 0;
      return;
    }
    if (t !== avT) {
      avT = t;
      avStuck = 0;
      return;
    }
    avStuck += 2;
    if (avStuck >= 8) {
      avStuck = 0;
      avT = -1;
      emit("frozen");
    }
  }, 2e3);
  let everPlayed = false, lastT = -1, stuck = 0, webWeak = false;
  setInterval(() => {
    if (!playing || !engineWeb || paused || sp.length || !(hls || ts)) {
      if (webWeak) {
        webWeak = false;
        emit("buffering", false);
      }
      stuck = 0;
      lastT = -1;
      return;
    }
    const t = video.currentTime;
    if (t !== lastT) {
      lastT = t;
      stuck = 0;
      if (webWeak) {
        webWeak = false;
        emit("buffering", false);
      }
      return;
    }
    stuck += 2;
    if (stuck === 4 && everPlayed && !webWeak) {
      webWeak = true;
      emit("buffering", true);
    }
    if (stuck === 6 && hls) {
      try {
        hls.startLoad();
        if (hls.liveSyncPosition) video.currentTime = hls.liveSyncPosition;
        video.play().catch(() => {
        });
      } catch (e) {
      }
    }
    if (stuck >= 20) {
      stuck = 0;
      webWeak = false;
      emit("ended");
    }
  }, 2e3);
  video.addEventListener("ended", () => emit("ended"));
  function avFail(url, my, msg) {
    if (my !== token) return;
    if (/CONNECTION_FAILED/.test(String(msg)) && avTry < 2) {
      avTry++;
      try {
        av.stop();
      } catch (e) {
      }
      try {
        av.close();
      } catch (e) {
      }
      avClosedAt = Date.now();
      avClosedHost = hostOf(url);
      opening = true;
      setTimeout(() => {
        if (my === token) startAv(url, my);
      }, /uspeh\.my|brdgstealth/i.test(url) ? 15e3 : 2e3);
      return;
    }
    fail("AVPlay: " + msg);
  }
  function resolveRedirect(url, done) {
    let fin = false, got = false;
    const t0 = Date.now();
    const end = (u) => {
      if (fin) return;
      fin = true;
      done(u);
    };
    try {
      const x = new XMLHttpRequest();
      x.open("GET", url, true);
      x.timeout = 4e3;
      x.onreadystatechange = () => {
        if (x.readyState < 2 || fin || got) return;
        const r = x.responseURL, st = x.status;
        got = true;
        try {
          x.abort();
        } catch (e) {
        }
        const ok = r && /^https?:\/\//i.test(r) && !/^(0|[45]\d\d)$/.test(String(st)) || r && /^https?:\/\//i.test(r) && hostOf(r) && hostOf(r) !== hostOf(url);
        try {
          Store.addLog((/* @__PURE__ */ new Date()).toLocaleString() + " — redirect\n" + hostOf(url) + " → " + (r ? hostOf(r) : "?") + " (HTTP " + st + (ok ? "" : ", не использован") + ") " + (Date.now() - t0) + " ms");
        } catch (e) {
        }
        end(ok ? r : url);
      };
      x.onerror = x.ontimeout = () => {
        try {
          Store.addLog((/* @__PURE__ */ new Date()).toLocaleString() + " — redirect\n" + hostOf(url) + ": запрос не прошёл (" + (Date.now() - t0) + " ms)");
        } catch (e) {
        }
        end(url);
      };
      x.send();
      setTimeout(() => end(url), 4500);
    } catch (e) {
      end(url);
    }
  }
  let warmUrl = "", warmAt = 0;
  function warmUp(url) {
    try {
      const u0 = String(url).split("|")[0];
      const path = u0.split("?")[0].split("#")[0];
      if (!/^https?:.*\.m3u8$/i.test(path) || /\/(movie|series)\//i.test(path)) return;
      const now = Date.now();
      if (u0 === warmUrl && now - warmAt < 2e4) return;
      warmUrl = u0;
      warmAt = now;
      const get = (u, cb) => {
        const x = new XMLHttpRequest();
        x.open("GET", u);
        x.timeout = 8e3;
        x.onload = () => cb(x.status < 400 ? x.responseText : "");
        x.onerror = x.ontimeout = () => cb("");
        x.send();
      };
      get(u0, (t) => {
        if (!t) return;
        const lines = t.split("\n").map((l) => l.trim()).filter((l) => l && l[0] !== "#");
        if (!lines.length) return;
        const one = (base, txt) => {
          if (/#EXT-X-ENDLIST/.test(txt)) return;
          lines.length = 0;
          txt.split("\n").map((l) => l.trim()).filter((l) => l && l[0] !== "#").slice(-3).forEach((s) => {
            const sx = new XMLHttpRequest();
            try {
              sx.open("GET", new URL(s, base).href);
              sx.timeout = 15e3;
              sx.send();
            } catch (e) {
            }
          });
        };
        if (/\.m3u8(\?|$)/i.test(lines[0])) {
          const next = new URL(lines[0], u0).href;
          get(next, (t2) => {
            if (t2) one(next, t2);
          });
        } else one(u0, t);
      });
    } catch (e) {
    }
  }
  function startAv(url, my, resolved) {
    introHide = false;
    if (false) {
      opening = true;
      resolveRedirect(url, (u) => {
        if (my === token) startAv(u, my, true);
      });
      return;
    }
    document.documentElement.classList.add("av-on");
    opening = true;
    let sized = false;
    try {
      av.open(url);
      if (nextUa) {
        try {
          av.setStreamingProperty("USER_AGENT", nextUa);
        } catch (e) {
        }
      }
      if (videoHidden) av.setDisplayRect(0, 0, 1, 1);
      else avRect();
      applySize();
      const live = !/\/(movie|series)\//i.test(url);
      try {
        av.setBufferingParam("PLAYER_BUFFER_FOR_PLAY", "PLAYER_BUFFER_SIZE_IN_SECOND", live ? Math.max(8, BUF[buffer]) : BUF[buffer]);
      } catch (e) {
      }
      try {
        av.setBufferingParam("PLAYER_BUFFER_FOR_RESUME", "PLAYER_BUFFER_SIZE_IN_SECOND", live ? Math.max(12, BUF[buffer] * 2) : Math.max(8, BUF[buffer] * 2));
      } catch (e) {
      }
      av.setListener({
        onbufferingstart() {
          if (my === token) {
            avBuf = true;
            emit("buffering", true);
          }
        },
        onbufferingcomplete() {
          if (my === token) {
            avBuf = false;
            emit("buffering", false);
            if (playing && !sized) {
              sized = true;
              applySize();
              if (!videoHidden) avRect();
            }
          }
        },
        onstreamcompleted() {
          if (my === token) emit("ended");
        },
        onerror(e) {
          avFail(url, my, e);
        },
        onsubtitlechange(duration2, text) {
          if (my === token && avSub >= 0) showSub(text);
        },
        onevent() {
        }
      });
      av.prepareAsync(() => {
        if (my !== token) return;
        try {
          av.play();
          playing = true;
          opening = false;
          everPlayed = true;
        } catch (e) {
          fail("AVPlay play: " + (e.message || e.name || e));
          return;
        }
        emit("playing");
        if (!/\/(movie|series)\//i.test(url)) {
          introHide = true;
          try {
            av.setDisplayRect(0, 0, 1, 1);
          } catch (e) {
          }
          setTimeout(() => {
            if (my !== token) return;
            introHide = false;
            if (playing && !videoHidden) avRect();
          }, INTRO_MS);
        }
        const again = () => {
          if (my !== token || !playing) return;
          applySize();
          if (!videoHidden) avRect();
        };
        again();
        setTimeout(again, 1e3);
        setTimeout(again, 3e3);
        setTimeout(() => {
          if (my === token) emit("tracks");
        }, 600);
      }, (e) => {
        avFail(url, my, e && (e.message || e.name) || e);
      });
    } catch (e) {
      fail("AVPlay: " + (e.message || e.name || e));
    }
  }
  function avInfo(x) {
    let o = {};
    try {
      o = JSON.parse(x.extra_info);
    } catch (e) {
      const m = /"?(?:track_lang|language)"?\s*:\s*"([^"]*)"/.exec(x.extra_info || "");
      if (m) o.language = m[1];
    }
    return { lang: o.language || o.track_lang || "", name: "" };
  }
  function avList(type) {
    try {
      return webapis.avplay.getTotalTrackInfo().filter((x) => x.type === type);
    } catch (e) {
      return [];
    }
  }
  function avCurrent(type) {
    try {
      const c = av.getCurrentStreamInfo().find((x) => x.type === type);
      return c ? c.index : -1;
    } catch (e) {
      return -1;
    }
  }
  function audioTracks() {
    if (av && !engineWeb) {
      const cur = avCurrent("AUDIO");
      return avList("AUDIO").map((x) => Object.assign(avInfo(x), { on: x.index === cur }));
    }
    if (hls) return hls.audioTracks.map((a, i) => ({ lang: a.lang, name: a.name, on: i === hls.audioTrack }));
    const at = video.audioTracks;
    if (!at) return [];
    return [...Array(at.length).keys()].map((i) => ({ lang: at[i].language, name: at[i].label, on: at[i].enabled }));
  }
  function setAudio(i) {
    if (av && !engineWeb) {
      const x = avList("AUDIO")[i];
      if (x) try {
        guard();
        av.setSelectTrack("AUDIO", x.index);
      } catch (e) {
        emit("error", "AVPlay audio: " + (e.message || e));
      }
      return;
    }
    if (hls) {
      hls.audioTrack = i;
      return;
    }
    const at = video.audioTracks;
    if (at) for (let j = 0; j < at.length; j++) at[j].enabled = j === i;
  }
  function textTracks() {
    return [...video.textTracks || []].filter((x) => x.kind === "subtitles" || x.kind === "captions");
  }
  function subTracks() {
    if (av && !engineWeb) return avList("TEXT").map((x) => Object.assign(avInfo(x), { on: x.index === avSub }));
    if (hls && hls.subtitleTracks.length) return hls.subtitleTracks.map((s, i) => ({ lang: s.lang, name: s.name, on: i === hls.subtitleTrack }));
    return textTracks().map((x) => ({ lang: x.language, name: x.label, on: x.mode === "showing" }));
  }
  function setSub(i) {
    if (av && !engineWeb) {
      const x = avList("TEXT")[i];
      avSub = x ? x.index : -1;
      try {
        if (x) {
          guard();
          av.setSelectTrack("TEXT", x.index);
          av.setSilentSubtitle(false);
        } else av.setSilentSubtitle(true);
      } catch (e) {
      }
      if (!x) showSub("");
      return;
    }
    if (hls && hls.subtitleTracks.length) {
      hls.subtitleTrack = i;
      hls.subtitleDisplay = i >= 0;
      return;
    }
    textTracks().forEach((x, j) => {
      x.mode = j === i ? "showing" : "disabled";
    });
  }
  function info() {
    const r = { w: 0, h: 0, kbps: 0, ch: 0 };
    try {
      if (av && !engineWeb) {
        av.getCurrentStreamInfo().forEach((x) => {
          let o = {};
          try {
            o = JSON.parse(x.extra_info);
          } catch (e) {
            (x.extra_info || "").replace(/"?(\w+)"?\s*:\s*"([^"]*)"/g, (m, k, v) => {
              o[k] = v;
            });
          }
          if (x.type === "VIDEO") {
            r.w = +o.Width || 0;
            r.h = +o.Height || 0;
            r.kbps = Math.round((+o.Bit_rate || 0) / 1e3);
          }
          if (x.type === "AUDIO") {
            r.ch = +o.channels || 0;
            const ab = Math.round((+o.bit_rate || +o.Bit_rate || +o.bitrate || 0) / 1e3);
            if (ab && !r.kbps) r.akbps = ab;
          }
        });
        if (!r.w && !r.h && r.akbps) r.kbps = r.akbps;
        delete r.akbps;
      } else {
        r.w = video.videoWidth;
        r.h = video.videoHeight;
        if (hls) {
          const l = hls.levels && hls.levels[hls.currentLevel];
          if (l && l.bitrate) r.kbps = Math.round(l.bitrate / 1e3);
          if (!r.w && !r.h && realKbps) r.kbps = Math.round(realKbps);
          const a = hls.audioTracks && hls.audioTracks[hls.audioTrack];
          if (a && a.channels) r.ch = parseInt(a.channels, 10) || 0;
        } else if (ts) {
          const m = ts.mediaInfo || {};
          r.ch = m.audioChannelCount || 0;
          const st = ts.statisticsInfo || {};
          if (st.speed) r.kbps = Math.round(st.speed * 8);
        }
      }
    } catch (e) {
    }
    return r;
  }
  let ac = null, comp = null, src = null;
  function setLeveler(on2) {
    if (av || lg) return;
    try {
      if (on2 && !ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        src = ac.createMediaElementSource(video);
        comp = ac.createDynamicsCompressor();
        comp.threshold.value = -30;
        comp.knee.value = 20;
        comp.ratio.value = 6;
        comp.attack.value = 0.01;
        comp.release.value = 0.4;
        const gain = ac.createGain();
        gain.gain.value = 1.6;
        src.connect(comp);
        comp.connect(gain);
        gain.connect(ac.destination);
        comp._out = gain;
      } else if (ac) {
        src.disconnect();
        src.connect(on2 ? comp : ac.destination);
      }
      if (ac && ac.state === "suspended") ac.resume();
    } catch (e) {
    }
  }
  let paused = false;
  function pause(on2) {
    paused = on2 === void 0 ? !paused : on2;
    try {
      if (av && !engineWeb) {
        paused ? av.pause() : av.play();
      } else {
        paused ? video.pause() : video.play().catch(() => {
        });
      }
    } catch (e) {
    }
    return paused;
  }
  function pos() {
    try {
      return av && !engineWeb ? av.getCurrentTime() : Math.round(video.currentTime * 1e3);
    } catch (e) {
      return 0;
    }
  }
  function duration() {
    try {
      return av && !engineWeb ? av.getDuration() : isFinite(video.duration) ? Math.round(video.duration * 1e3) : 0;
    } catch (e) {
      return 0;
    }
  }
  function seekTo(ms) {
    try {
      if (av && !engineWeb) av.seekTo(Math.max(0, ms));
      else video.currentTime = Math.max(0, ms / 1e3);
    } catch (e) {
    }
  }
  let size = "fit";
  function applySize() {
    const m = { fit: "PLAYER_DISPLAY_MODE_AUTO_ASPECT_RATIO", stretch: "PLAYER_DISPLAY_MODE_FULL_SCREEN", zoom: "PLAYER_DISPLAY_MODE_CROPPED_FULL", "16:9": "PLAYER_DISPLAY_MODE_FULL_SCREEN", "4:3": "PLAYER_DISPLAY_MODE_FULL_SCREEN", "16:10": "PLAYER_DISPLAY_MODE_FULL_SCREEN", "21:9": "PLAYER_DISPLAY_MODE_FULL_SCREEN", cinema: "PLAYER_DISPLAY_MODE_FULL_SCREEN" };
    if (av) {
      try {
        av.setDisplayMethod(ratioK(size) > 0 ? "PLAYER_DISPLAY_MODE_FULL_SCREEN" : m[size]);
      } catch (e) {
        try {
          av.setDisplayMethod("PLAYER_DISPLAY_MODE_LETTER_BOX");
        } catch (e2) {
        }
      }
    }
    video.style.objectFit = size === "zoom" ? "cover" : size === "fit" ? "contain" : "fill";
    placeVideo();
  }
  function setSize(v) {
    size = ["fit", "stretch", "zoom", "cinema"].includes(v) || ratioK(v) > 0 ? v : "fit";
    applySize();
    if (av && playing && !videoHidden) avRect();
  }
  const store = (() => {
    try {
      return window.webapis && webapis.avplaystore ? webapis.avplaystore : null;
    } catch (e) {
      return null;
    }
  })();
  let sp = [], splitWeb = null, video2 = null, quadEls = [];
  function splitStop() {
    sp.forEach((p) => {
      try {
        p.stop();
      } catch (e) {
      }
      try {
        p.close();
      } catch (e) {
      }
    });
    sp = [];
    if (splitWeb) {
      try {
        splitWeb.destroy();
      } catch (e) {
      }
      splitWeb = null;
    }
    if (video2) {
      try {
        video2.remove();
      } catch (e) {
      }
      video2 = null;
    }
    quadEls.slice(2).forEach((el) => {
      try {
        el.remove();
      } catch (e) {
      }
    });
    quadEls.forEach((el) => {
      try {
        el.classList.remove("qsel");
        el.muted = false;
      } catch (e) {
      }
    });
    quadEls = [];
    video.style.visibility = "";
    document.documentElement.classList.remove("split-web", "split-right-audio", "split-quad");
    splitOn = false;
    video.muted = false;
    video.muted = false;
    const s = video.style, r = rect;
    if (r) {
      s.position = "absolute";
      s.left = r.x + "px";
      s.top = r.y + "px";
      s.width = r.w + "px";
      s.height = r.h + "px";
    } else {
      s.position = "";
      s.left = "";
      s.top = "";
      s.width = "";
      s.height = "";
    }
  }
  function avSplitPlayer(p, u, i, my, res) {
    p.open(u);
    if (res) p.setStreamingProperty("IN_APP_MULTIVIEW", res);
    p.setDisplayRect(i ? 960 : 0, 270, 960, 540);
    try {
      p.setDisplayMethod("PLAYER_DISPLAY_MODE_LETTER_BOX");
    } catch (e) {
    }
    try {
      p.setBufferingParam("PLAYER_BUFFER_FOR_PLAY", "PLAYER_BUFFER_SIZE_IN_SECOND", 6);
    } catch (e) {
    }
    p.setListener({
      onerror(e) {
        if (my === token) emit("splitError", { i, msg: "AVPlay " + (i + 1) + ": " + e });
      },
      onstreamcompleted() {
      },
      onbufferingstart() {
      },
      onbufferingcomplete() {
      },
      onevent() {
      }
    });
    p.prepareAsync(() => {
      if (my !== token) return;
      try {
        p.play();
        if (i === 0) emit("playing");
      } catch (e) {
        emit("splitError", { i, msg: "play " + (i + 1) + ": " + (e.message || e.name || e) });
      }
    }, (e) => {
      if (my === token) emit("splitError", { i, msg: "prepare " + (i + 1) + ": " + (e && (e.message || e.name) || e) });
    });
  }
  function splitAudio(i) {
    if (!video2) return false;
    if (quadEls.length) return quadAudio(i);
    video.muted = i === 1;
    video2.muted = i !== 1;
    try {
      video.volume = video2.volume = Math.max(video.volume, video2.volume);
    } catch (e) {
    }
    document.documentElement.classList.toggle("split-right-audio", i === 1);
    return true;
  }
  function splitReplace(i, u) {
    if (!video2 || !splitWeb || !splitWeb.replace) return false;
    if (i >= 2 && !quadEls[i]) return false;
    splitWeb.replace(i, u);
    return true;
  }
  function splitAudioSide() {
    return video2 && !video2.muted ? 1 : 0;
  }
  function splitState() {
    const out = [];
    sp.forEach((p, i) => {
      let st = "?", tm = -1;
      try {
        st = p.getState();
      } catch (e) {
      }
      try {
        tm = p.getCurrentTime();
      } catch (e) {
      }
      out.push({ i, state: st, time: tm });
    });
    if (video2) [video, video2].forEach((v, i) => out.push({ i, state: "video rs" + v.readyState + (v.error ? " err" + v.error.code : "") + " " + v.videoWidth + "x" + v.videoHeight, time: Math.round(v.currentTime * 1e3), web: true, pic: v.videoWidth > 0 }));
    return out;
  }
  function quad(urls) {
    split(urls[0], urls[1], "web2");
    if (!splitWeb || !video2) return;
    document.documentElement.classList.add("split-quad");
    quadEls = [video, video2];
    for (let i = 2; i < urls.length && i < 4; i++) {
      const el = document.createElement("video");
      el.id = "video" + (i + 1);
      el.muted = true;
      el.playsInline = true;
      video.parentNode.insertBefore(el, quadEls[quadEls.length - 1].nextSibling);
      quadEls.push(el);
      splitWeb.add(el, urls[i], i);
      el.play().catch(() => {
      });
    }
    quadAudio(0);
  }
  function quadAudio(i) {
    if (!quadEls.length) return false;
    quadEls.forEach((el, k) => {
      el.muted = k !== i;
      el.classList.toggle("qsel", k === i);
    });
    try {
      const v = Math.max(...quadEls.map((e) => e.volume));
      quadEls.forEach((e) => {
        e.volume = v;
      });
    } catch (e) {
    }
    return true;
  }
  function quadCount() {
    return quadEls.length;
  }
  function split(url1, url2, mode) {
    stop();
    splitStop();
    const my = ++token;
    document.documentElement.classList.add("av-on");
    try {
      if (mode === "web2") {
        document.documentElement.classList.remove("av-on");
        document.documentElement.classList.add("split-web");
        splitOn = true;
        const mk = (el, u, x, i) => {
          const st = el.style;
          st.position = "absolute";
          st.left = x + "px";
          st.top = "270px";
          st.width = "960px";
          st.height = "540px";
          st.background = "#000";
          const tsLike = /\.ts(\?|$)/i.test(u) || /\/live\/[^/]+\/[^/]+\/\d+(\?|$)/i.test(u) || fmtGet(u) === "ts";
          if (tsLike && window.mpegts && mpegts.isSupported()) {
            const m = mpegts.createPlayer({ type: "mpegts", isLive: true, url: u }, { enableWorker: true, liveBufferLatencyChasing: true });
            let tries2 = 0;
            m.on(mpegts.Events.ERROR, (type, detail) => {
              if (my !== token) return;
              if (el.videoWidth > 0 && tries2++ < 20) {
                setTimeout(() => {
                  if (my !== token) return;
                  try {
                    m.unload();
                    m.load();
                    el.play().catch(() => {
                    });
                  } catch (e) {
                  }
                }, 1500);
                return;
              }
              emit("splitError", { i, msg: "TS: " + type + " " + (detail || "") });
            });
            m.attachMediaElement(el);
            m.load();
            return { destroy() {
              try {
                m.destroy();
              } catch (e) {
              }
            } };
          }
          if ((/m3u8/i.test(u) || fmtGet(u) === "hls" || fmtGuessHls(u)) && window.Hls && Hls.isSupported()) {
            const h = new Hls({ enableWorker: true, liveSyncDurationCount: 4, maxBufferLength: 30, backBufferLength: 10, capLevelToPlayerSize: true });
            let tries2 = 0;
            h.on(Hls.Events.ERROR, (ev, d) => {
              if (!d.fatal || my !== token) return;
              if (el.videoWidth > 0 && tries2++ < 20) {
                setTimeout(() => {
                  if (my !== token) return;
                  try {
                    if (d.type === Hls.ErrorTypes.MEDIA_ERROR) h.recoverMediaError();
                    else h.startLoad(-1);
                    el.play().catch(() => {
                    });
                  } catch (e) {
                  }
                }, 1500);
                return;
              }
              emit("splitError", { i, msg: "HLS: " + (d.details || d.type) });
            });
            el.addEventListener("playing", () => {
              tries2 = 0;
            });
            h.loadSource(u);
            h.attachMedia(el);
            return h;
          }
          el.src = u;
          return { destroy() {
            el.removeAttribute("src");
            try {
              el.load();
            } catch (e) {
            }
          } };
        };
        video2 = document.createElement("video");
        video2.id = "video2";
        video2.muted = true;
        video2.playsInline = true;
        video.muted = false;
        video.parentNode.insertBefore(video2, video.nextSibling);
        const hs = [mk(video, url1, 0, 0), mk(video2, url2, 960, 1)];
        const elOf = (i) => i === 0 ? video : i === 1 ? video2 : quadEls[i];
        splitWeb = {
          destroy() {
            hs.forEach((h) => {
              try {
                h.destroy();
              } catch (e) {
              }
            });
          },
          add(el, u, i) {
            hs[i] = mk(el, u, i % 2 ? 960 : 0, i);
          },
          // 12.12 (Марк): сменить канал только в одной половине — вторая играет дальше, не гаснет и не начинается заново
          replace(i, u) {
            const el = elOf(i);
            el.style.visibility = "hidden";
            const show = () => {
              el.style.visibility = "";
            };
            const tmo = setTimeout(show, 15e3);
            const onPlay = () => {
              el.removeEventListener("playing", onPlay);
              if (!el.videoWidth) {
                clearTimeout(tmo);
                show();
                return;
              }
              let n = 0;
              const step = () => {
                if (++n >= 3) {
                  clearTimeout(tmo);
                  show();
                } else if (el.requestVideoFrameCallback) el.requestVideoFrameCallback(step);
                else setTimeout(step, 120);
              };
              if (el.requestVideoFrameCallback) el.requestVideoFrameCallback(step);
              else setTimeout(step, 120);
            };
            el.addEventListener("playing", onPlay);
            try {
              hs[i].destroy();
            } catch (e) {
            }
            try {
              el.removeAttribute("src");
              el.load();
            } catch (e) {
            }
            hs[i] = mk(el, u, i % 2 ? 960 : 0, i);
            el.play().catch(() => {
            });
          }
        };
        video.play().catch(() => {
        });
        video2.play().catch(() => {
        });
        return;
      }
      [url1, url2].forEach((u, i) => {
        const p = store.getPlayer();
        sp.push(p);
        avSplitPlayer(p, u, i, my, i ? "VIDEO_VIEW_RESOURCE_SUB" : "VIDEO_VIEW_RESOURCE_MAIN");
      });
    } catch (e) {
      emit("splitError", { i: 1, msg: e.message || e.name || String(e) });
    }
  }
  function liveInfo() {
    if (!av || engineWeb) return { ct: pos(), live: "" };
    let ct = 0, live = "";
    try {
      ct = av.getCurrentTime();
    } catch (e) {
    }
    try {
      live = String(av.getStreamingProperty("GET_LIVE_DURATION") || "");
    } catch (e) {
    }
    return { ct, live };
  }
  return { quad, quadAudio, quadCount, emitTracks: () => emit("tracks"), splitAudio, splitReplace, splitAudioSide, liveInfo, died: () => died, setTag, hideVideo, mediaUrl, av: !!av, lg, everPlayed: () => everPlayed, splitState, usingWeb: () => engineWeb, pause, pos, duration, seekTo, setSize, isPaused: () => paused, split, splitStop, setLeveler, info, start, setUa, stop, on, audioTracks, setAudio, subTracks, setSub, capOn, setBuffer, setRect, isPlaying: () => playing, isOpening: () => opening, native: !!av || lg };
})();
