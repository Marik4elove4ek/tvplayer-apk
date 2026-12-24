'use strict';
// Обновление самой программы для Windows через интернет.
// В открытом хранилище Лупо лежит win/version.json: manifest (строка с версией, адресом установщика и SHA-512) и sig
// (подпись Ed25519 владельца — тем же ключом, что и обновления для телевизоров). Подпись или отпечаток не сошлись —
// файл не берётся. Скачанный установщик ставится при СЛЕДУЮЩЕМ запуске (идущий просмотр никто не прерывает).
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const VER_RE = /^\d{1,3}(\.\d{1,3}){1,2}$/;
// 19.12: та же программа для Linux — обновление там одним файлом .AppImage (в Windows — установщик .exe, как раньше)
const EXT = process.platform === 'linux' ? '.AppImage' : '.exe';
const URL_RE = process.platform === 'linux'
  ? /^https:\/\/github\.com\/Marik4elove4ek\/tvplayer-apk\/releases\/download\/[A-Za-z0-9._\/-]+\.AppImage$/
  : /^https:\/\/github\.com\/Marik4elove4ek\/tvplayer-apk\/releases\/download\/[A-Za-z0-9._\/-]+\.exe$/;
const MAX_BYTES = 400 * 1024 * 1024;

function newer(a, b) {
  const x = String(a || '0').split('.').map(Number), y = String(b || '0').split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0; }
  return false;
}

function get(url, { asBuffer = true, toFile = null, hops = 6, timeout = 30000 } = {}) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'LupoPlayer-Desktop', 'Cache-Control': 'no-cache' } }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        if (hops <= 0) return reject(new Error('too many redirects'));
        const next = new URL(res.headers.location, url).toString();
        if (!/^https:/.test(next)) return reject(new Error('redirect not https'));
        return resolve(get(next, { asBuffer, toFile, hops: hops - 1, timeout }));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
      if (toFile) {
        const h = crypto.createHash('sha512'); let n = 0;
        const out = fs.createWriteStream(toFile);
        res.on('data', c => { n += c.length; h.update(c); if (n > MAX_BYTES) { req.destroy(new Error('too big')); } });
        res.pipe(out);
        out.on('finish', () => resolve({ sha512: h.digest('hex'), bytes: n }));
        out.on('error', reject); res.on('error', reject);
      } else {
        const parts = []; let n = 0;
        res.on('data', c => { n += c.length; if (n > 1e6) req.destroy(new Error('too big')); parts.push(c); });
        res.on('end', () => resolve(Buffer.concat(parts).toString('utf8')));
        res.on('error', reject);
      }
    });
    req.setTimeout(timeout, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

function verifySig(manifest, sigHex, pubHex) {
  if (typeof manifest !== 'string' || !/^[0-9a-f]{128}$/i.test(sigHex || '')) return false;
  const der = Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(pubHex, 'hex')]);
  const key = crypto.createPublicKey({ key: der, format: 'der', type: 'spki' });
  return crypto.verify(null, Buffer.from(manifest, 'utf8'), key, Buffer.from(sigHex, 'hex'));
}

// Проверить и, если есть новее, скачать в папку dir. Возвращает версию, если скачано, иначе null
async function checkAndDownload({ feed, pubHex, current, dir, urlRe = URL_RE, quiet = false, log = () => { } }) {
  const info = JSON.parse(await get(feed + '?t=' + Date.now(), { timeout: 10000 }));
  if (!info || typeof info.manifest !== 'string' || typeof info.sig !== 'string') throw new Error('not signed');
  if (!verifySig(info.manifest, info.sig, pubHex)) throw new Error('bad signature');
  const m = JSON.parse(info.manifest);
  if (!m || !VER_RE.test(String(m.v)) || !urlRe.test(String(m.url)) || !/^[0-9a-f]{128}$/.test(String(m.sha512))) throw new Error('bad manifest');
  if (!newer(m.v, current)) return null;
  if (quiet && failedRecently({ dir, v: m.v })) return null;
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, 'Setup.part'), fin = path.join(dir, 'Setup' + EXT), meta = path.join(dir, 'pending.json');
  try { fs.unlinkSync(meta); } catch (e) { }
  const r = await get(m.url, { toFile: tmp, timeout: 60000 });
  if (r.sha512 !== m.sha512) { try { fs.unlinkSync(tmp); } catch (e) { } throw new Error('file does not match signature'); }
  fs.renameSync(tmp, fin);
  fs.writeFileSync(meta, JSON.stringify({ v: m.v, sha512: m.sha512 }));
  log('update downloaded ' + m.v);
  return m.v;
}

// Только узнать номер новой версии (подпись проверена), ничего не скачивая. null — новее нет
async function latest({ feed, pubHex, current, urlRe = URL_RE }) {
  const info = JSON.parse(await get(feed + '?t=' + Date.now(), { timeout: 10000 }));
  if (!info || typeof info.manifest !== 'string' || typeof info.sig !== 'string') throw new Error('not signed');
  if (!verifySig(info.manifest, info.sig, pubHex)) throw new Error('bad signature');
  const m = JSON.parse(info.manifest);
  if (!m || !VER_RE.test(String(m.v)) || !urlRe.test(String(m.url)) || !/^[0-9a-f]{128}$/.test(String(m.sha512))) throw new Error('bad manifest');
  return newer(m.v, current) ? m.v : null;
}

// Есть ли скачанный и проверенный установщик новее текущей версии: путь к нему или null
function pending({ dir, current }) {
  try {
    const meta = JSON.parse(fs.readFileSync(path.join(dir, 'pending.json'), 'utf8'));
    const f = path.join(dir, 'Setup' + EXT);
    if (!newer(meta.v, current)) { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { } return null; }
    const h = crypto.createHash('sha512').update(fs.readFileSync(f)).digest('hex');
    return h === meta.sha512 ? f : null;
  } catch (e) { return null; }
}

// 24.12: счёт попыток установки скачанного обновления. true — можно пробовать; больше max раз — обновление убирается
function takeAttempt({ dir, max }) {
  const meta = path.join(dir, 'pending.json');
  try {
    const m = JSON.parse(fs.readFileSync(meta, 'utf8'));
    const n = (+m.tries || 0) + 1;
    if (n > max) {
      fs.writeFileSync(path.join(dir, 'failed.json'), JSON.stringify({ v: m.v, at: Date.now() }));
      fs.unlinkSync(meta);
      return false;
    }
    fs.writeFileSync(meta, JSON.stringify({ ...m, tries: n }));
    return true;
  } catch (e) { return false; }
}
// Версия, которая не установилась: сутки сама не скачивается (кнопкой «Проверить обновление» — можно сразу)
function failedRecently({ dir, v }) {
  try { const f = JSON.parse(fs.readFileSync(path.join(dir, 'failed.json'), 'utf8')); return f.v === v && Date.now() - f.at < 24 * 3600000; } catch (e) { return false; }
}

module.exports = { checkAndDownload, latest, pending, takeAttempt, verifySig, newer, URL_RE };
