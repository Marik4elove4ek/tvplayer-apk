const Backup = (() => {
  const BUILT_IN = "LupoPlayerbackup2026";
  const ITER = 1e5;
  const te = new TextEncoder(), td = new TextDecoder();
  function b64(buf) {
    let s = "";
    new Uint8Array(buf).forEach((b) => {
      s += String.fromCharCode(b);
    });
    return btoa(s);
  }
  function unb64(s) {
    const r = atob(s);
    const a = new Uint8Array(r.length);
    for (let i = 0; i < r.length; i++) a[i] = r.charCodeAt(i);
    return a;
  }
  async function key(pass, salt) {
    const base = await crypto.subtle.importKey("raw", te.encode(pass), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: ITER, hash: "SHA-1" },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }
  async function pack(data, pass) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const enc = await crypto.subtle.encrypt({ name: "AES-GCM", iv, tagLength: 128 }, await key(pass || BUILT_IN, salt), te.encode(JSON.stringify(data)));
    return JSON.stringify({ app: "TVPlayer", v: 1, np: !pass, salt: b64(salt), iv: b64(iv), data: b64(enc) });
  }
  async function unpack(text, pass) {
    const f = JSON.parse(text.replace(/^[﻿\s]+/, ""));
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: unb64(f.iv), tagLength: 128 },
      await key(f.np ? BUILT_IN : pass || "", unb64(f.salt)),
      unb64(f.data)
    );
    return JSON.parse(td.decode(plain));
  }
  function needsPassword(text) {
    try {
      return !JSON.parse(text.replace(/^[﻿\s]+/, "")).np;
    } catch (e) {
      return false;
    }
  }
  function fileName() {
    const d = /* @__PURE__ */ new Date();
    const p = (n) => String(n).padStart(2, "0");
    return "Lupo-Player-backup-".concat(d.getFullYear(), "-").concat(p(d.getMonth() + 1), "-").concat(p(d.getDate()), ".tvpb");
  }
  const fs = (() => {
    try {
      return window.tizen && tizen.filesystem && tizen.filesystem.openFile ? tizen.filesystem : null;
    } catch (e) {
      return null;
    }
  })();
  function tvWrite(name, text) {
    const h = fs.openFile("downloads/" + name, "w");
    try {
      h.writeString(text);
    } finally {
      h.close();
    }
    return name;
  }
  function tvRead(path) {
    const h = fs.openFile(path, "r");
    try {
      return h.readData();
    } finally {
      h.close();
    }
  }
  function listDir(dir) {
    return new Promise((res) => {
      try {
        fs.listDirectory(dir, (names) => res(names.map((n) => dir + "/" + n)), () => res([]));
      } catch (e) {
        res([]);
      }
    });
  }
  const COPY = /\.(tvpb|zip|tmb|tvz|tbk|bak|backup|json|db|sqlite)$/i;
  function storages() {
    return new Promise((res) => {
      try {
        fs.listStorages((list) => res(list.filter((s) => s.type === "EXTERNAL" && s.state === "MOUNTED").map((s) => s.label)), () => res([]));
      } catch (e) {
        res([]);
      }
    });
  }
  async function tvFind() {
    const dirs = ["downloads", ...await storages()];
    const all = [];
    for (const d of dirs) (await listDir(d)).forEach((p) => {
      if (COPY.test(p) || /backup/i.test(p.split("/").pop())) all.push(p);
    });
    return all.sort().reverse().sort((a, b) => (/\.tvpb$/i.test(b) ? 1 : 0) - (/\.tvpb$/i.test(a) ? 1 : 0));
  }
  function browserDownload(name, text) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "application/octet-stream" }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1e3);
    return name;
  }
  function browserPick() {
    return new Promise((res) => {
      const i = document.createElement("input");
      i.type = "file";
      i.onchange = () => {
        const f = i.files[0];
        if (!f) return res(null);
        const r = new FileReader();
        r.onload = () => res(new Uint8Array(r.result));
        r.readAsArrayBuffer(f);
      };
      i.click();
    });
  }
  return {
    pack,
    unpack,
    needsPassword,
    fileName,
    onTv: !!fs,
    save: (name, text) => fs ? tvWrite(name, text) : browserDownload(name, text),
    find: () => fs ? tvFind() : Promise.resolve([]),
    read: (path) => tvRead(path),
    pickFile: browserPick
  };
})();
