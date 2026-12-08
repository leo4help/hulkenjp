/**
 * Hulken JP 廣告成效週報 — Cloudflare Pages advanced-mode worker (added 2026-10-14, W41).
 * Same approach as the innodanc weekly report: Insight & Suggestion is editable online,
 * stored in Cloudflare D1.
 *
 *   GET    /api/insights           -> { me, canEdit, insights: { "2026-10-08": {blocks, _by, _at} } }
 *   PUT    /api/insights           -> body { week: "YYYY-MM-DD" (report week start, Thursday), data: { blocks: { overall:{rows,actions}, metaTest:{rows}, metaCreative:{rows}, kol:{rows}, shopify:{rows} } } }
 *   DELETE /api/insights?week=...  -> delete the online version (page falls back to the built-in insights.json draft)
 *   GET    /api/highlights         -> { me, canEdit, highlights: { "2026-10-29": {title, lead, bullets, _by, _at} } }   (W44+, 本週 Highlight 文字)
 *   PUT    /api/highlights         -> body { week, data: { title, lead, bullets: [..] } }   (ALLOWED_EDITORS only)
 *   DELETE /api/highlights?week=.. -> back to the built-in highlights.json text
 *   GET/PUT /api/publish           -> 週報發佈／封存（W45 起，見 handlePublish）
 *   GET/POST/DELETE /api/links     -> short links for go.hulken.co.jp (see handleLinks at the bottom)
 *   anything else                  -> static files (env.ASSETS; clean URLs like /all keep working)
 *
 * Pages settings (project hulkenjp):
 *   D1 binding DB              -> D1 database hulken-report
 *   var CF_ACCESS_TEAM_DOMAIN  -> lucky-sun-db7c.cloudflareaccess.com
 *   var CF_ACCESS_AUD          -> Access application "hulkenjp.pages.dev" AUD tag
 *   var ALLOWED_EDITORS        -> ads@wakazocorp.com   (only this email can edit; other @wakazocorp.com viewers read only)
 *
 * Identity comes only from the signature-verified Cloudflare Access JWT (Cf-Access-Jwt-Assertion).
 * Tables are created on first call; every save / revert also writes a history row.
 */
const KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_BYTES = 60000;

/* D1 occasionally fails a query with a transient error such as "D1_ERROR: Network connection lost."
 * (seen 2026-12-07 on /api/links). Cloudflare's guidance is to retry these. Added 2026-12-07. */
const TRANSIENT_D1_RE = /network connection lost|storage caused object to be reset|reset because its code was updated|internal error|timed out|timeout|overloaded|too many requests|please retry/i;
function isTransientD1(e) {
  return TRANSIENT_D1_RE.test(String((e && e.message) || e || ""));
}
async function withD1Retry(fn, attempts = 3) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
      if (!isTransientD1(e) || i === attempts - 1) throw e;
      await new Promise((r) => setTimeout(r, 150 * Math.pow(3, i))); // 150ms, 450ms
    }
  }
  throw lastErr;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const API = {
      "/api/insights": () => handleInsights(request, env, url),
      "/api/highlights": () => handleHighlights(request, env, url),
      "/api/links": () => handleLinks(request, env, url, ctx),
      "/api/publish": () => handlePublish(request, env),
    };
    if (API[url.pathname]) {
      try {
        // GET is read-only, so a transient D1 failure can safely be retried server-side.
        return await withD1Retry(API[url.pathname], request.method === "GET" ? 3 : 1);
      } catch (e) {
        const msg = e && e.message ? e.message : String(e);
        return json({ error: "server error: " + msg, retryable: isTransientD1(e) }, isTransientD1(e) ? 503 : 500);
      }
    }
    try {
      const gated = await gateStatic(request, env, url);
      if (gated) return gated;
    } catch (e) {
      // fail closed for gated weeks only
      const m = url.pathname.match(WEEK_PATH_RE);
      if (m && m[1] >= GATE_FROM) return notPublished(m[1]);
    }
    return env.ASSETS.fetch(request);
  },
};

/* ------------------------------------------------------------------ publish / archive (added 2026-11-11, W45)
 * Weekly reports from GATE_FROM on start ARCHIVED (only ALLOWED_EDITORS can open them) until an editor
 * presses 「發佈」. Editors can 「封存」 again at any time. Older weeks are always public.
 *   GET /api/publish                     -> { me, canEdit, gateFrom, status: { "2026W45": "published"|"archived", ... } }
 *   PUT /api/publish  body {folder, status}  (ALLOWED_EDITORS only)
 * Enforced server side: archived week folders return a "尚未發佈" page to viewers, and
 * /weeks.json + /manifest.json are filtered for viewers so archived weeks are not listed / not "latest".
 */
const GATE_FROM = "2026W45";
const WEEK_PATH_RE = /^\/(\d{4}W\d{2})(\/|$)/;
const FOLDER_RE = /^\d{4}W\d{2}$/;
let publishSchemaReady = false;
async function ensurePublishSchema(db) {
  if (publishSchemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS publish_state (
      folder TEXT PRIMARY KEY, status TEXT NOT NULL, updated_by TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS publish_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT, folder TEXT NOT NULL, status TEXT NOT NULL, updated_by TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')))`),
  ]);
  publishSchemaReady = true;
}
async function publishMap(env) {
  if (!env.DB) return {};
  await ensurePublishSchema(env.DB);
  const { results } = await env.DB.prepare("SELECT folder, status, updated_by, updated_at FROM publish_state").all();
  const m = {};
  for (const r of results || []) m[r.folder] = { status: r.status, by: r.updated_by, at: r.updated_at };
  return m;
}
const statusOf = (folder, map) => (folder < GATE_FROM ? "published" : (map[folder] && map[folder].status === "published" ? "published" : "archived"));
async function viewerIsEditor(request, env) {
  try { const u = await getUser(request, env); return !u.error && u.canEdit; } catch (e) { return false; }
}
function notPublished(folder) {
  const html = `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>尚未發佈</title></head><body style="font-family:-apple-system,'Noto Sans TC',sans-serif;background:#f6f1e6;color:#3d3220;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0">
<div style="text-align:center;padding:24px"><h1 style="font-size:22px">這一週的週報（${folder}）尚未發佈</h1><p style="color:#6b6255">發佈後即可查看。</p><p><a href="/" style="color:#a9822e;font-weight:700">回到最新週報 →</a></p></div></body></html>`;
  return new Response(html, { status: 404, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
const noStore = (res) => { const r = new Response(res.body, res); r.headers.set("cache-control", "no-store"); return r; };

async function gateStatic(request, env, url) {
  const p = url.pathname;
  const m = p.match(WEEK_PATH_RE);
  if (m) {
    const folder = m[1];
    if (folder < GATE_FROM) return null;
    if (await viewerIsEditor(request, env)) return noStore(await env.ASSETS.fetch(request));
    const map = await publishMap(env);
    if (statusOf(folder, map) !== "published") return notPublished(folder);
    return noStore(await env.ASSETS.fetch(request));
  }
  if (p === "/weeks.json" || p === "/manifest.json") {
    const editor = await viewerIsEditor(request, env);
    const map = await publishMap(env);
    const wr = await env.ASSETS.fetch(new Request(new URL("/weeks.json", url), request));
    if (!wr.ok) return null;
    let weeks = await wr.json();
    weeks = weeks.map((w) => ({ ...w, status: statusOf(String(w.file).split("/")[0], map) }));
    const visible = editor ? weeks : weeks.filter((w) => w.status === "published");
    if (p === "/weeks.json") return json(visible);
    const mr = await env.ASSETS.fetch(request);
    const man = mr.ok ? await mr.json() : {};
    const latest = visible[0];
    if (latest) {
      const [fold, file] = String(latest.file).split("/");
      Object.assign(man, { latestFolder: fold, latestFile: file });
    }
    return json(man);
  }
  return null;
}

async function handlePublish(request, env) {
  if (!env.DB) return json({ error: "server misconfigured: D1 binding DB missing" }, 500);
  const user = await getUser(request, env);
  if (user.error) return json({ error: user.error }, user.status);
  const map = await publishMap(env);
  if (request.method === "GET") {
    const status = {};
    for (const [k, v] of Object.entries(map)) status[k] = v.status;
    return json({ me: user.email, canEdit: user.canEdit, gateFrom: GATE_FROM, status, detail: map });
  }
  if (request.method === "PUT") {
    if (!user.canEdit) return json({ error: "沒有編輯權限" }, 403);
    const body = await request.json().catch(() => null);
    if (!body || !FOLDER_RE.test(body.folder || "")) return json({ error: "folder must be like 2026W45" }, 400);
    if (body.folder < GATE_FROM) return json({ error: `${GATE_FROM} 以前的週報一律公開` }, 400);
    if (!["published", "archived"].includes(body.status)) return json({ error: "status must be published or archived" }, 400);
    const at = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO publish_state (folder, status, updated_by, updated_at) VALUES (?1, ?2, ?3, ?4)
        ON CONFLICT(folder) DO UPDATE SET status = excluded.status, updated_by = excluded.updated_by, updated_at = excluded.updated_at`)
        .bind(body.folder, body.status, user.email, at),
      env.DB.prepare("INSERT INTO publish_history (folder, status, updated_by, updated_at) VALUES (?1, ?2, ?3, ?4)")
        .bind(body.folder, body.status, user.email, at),
    ]);
    return json({ ok: true, folder: body.folder, status: body.status, by: user.email, at });
  }
  return json({ error: "method not allowed" }, 405);
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

/* ------------------------------------------------------------------ auth */
let jwksCache = null, jwksAt = 0, jwksFor = "";
async function getKeys(team) {
  if (jwksCache && jwksFor === team && Date.now() - jwksAt < 3600e3) return jwksCache;
  const r = await fetch(`https://${team}/cdn-cgi/access/certs`);
  if (!r.ok) throw new Error("cannot load Access certs");
  jwksCache = (await r.json()).keys || [];
  jwksAt = Date.now();
  jwksFor = team;
  return jwksCache;
}
function b64urlToBytes(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const b64urlJson = (s) => JSON.parse(new TextDecoder().decode(b64urlToBytes(s)));

function allowed(email, env) {
  const list = String(env.ALLOWED_EDITORS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!list.length) return false; // fail closed: nobody edits unless explicitly listed
  return list.some((x) => (x.startsWith("@") ? email.endsWith(x) : email === x));
}

async function getUser(request, env) {
  const team = (env.CF_ACCESS_TEAM_DOMAIN || "").trim();
  const aud = (env.CF_ACCESS_AUD || "").trim();
  if (!team || !aud) return { error: "server misconfigured: CF_ACCESS_TEAM_DOMAIN / CF_ACCESS_AUD", status: 500 };
  const token = request.headers.get("cf-access-jwt-assertion");
  if (!token) return { error: "not signed in", status: 401 };
  const parts = token.split(".");
  if (parts.length !== 3) return { error: "bad token", status: 401 };
  const header = b64urlJson(parts[0]);
  const payload = b64urlJson(parts[1]);
  const keys = await getKeys(team);
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) return { error: "unknown signing key", status: 401 };
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5", key, b64urlToBytes(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1])
  );
  if (!ok) return { error: "invalid signature", status: 401 };
  const now = Math.floor(Date.now() / 1000);
  if (payload.exp && payload.exp < now) return { error: "token expired", status: 401 };
  const auds = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!auds.includes(aud)) return { error: "wrong audience", status: 401 };
  if (payload.iss && payload.iss !== `https://${team}`) return { error: "wrong issuer", status: 401 };
  const email = String(payload.email || "").toLowerCase();
  if (!email) return { error: "no email in token", status: 403 };
  return { email, canEdit: allowed(email, env) };
}

/* ------------------------------------------------------------------ db */
let schemaReady = false;
async function ensureSchema(db) {
  if (schemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS insights (
      week TEXT PRIMARY KEY, data TEXT NOT NULL, updated_by TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS insights_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT, week TEXT NOT NULL, data TEXT,
      action TEXT NOT NULL, updated_by TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')))`),
  ]);
  schemaReady = true;
}

// W45+ (v2 format): groupC / groupB / groupA / recap (recap carries actions)
const BLOCK_KEYS = ["overall", "metaTest", "metaCreative", "kol", "shopify", "groupC", "groupB", "groupA", "recap"];

function validRows(rows) {
  if (!Array.isArray(rows)) return "rows must be an array";
  for (const r of rows) {
    if (!r || typeof r !== "object") return "row must be an object";
    for (const k of ["channel", "title", "insight", "suggestion"]) {
      if (r[k] !== undefined && typeof r[k] !== "string") return `row.${k} must be a string`;
    }
  }
  return null;
}

// v2 (2026-10-14): data = { blocks: { overall: {rows, actions}, metaTest: {rows}, metaCreative: {rows}, kol: {rows}, shopify: {rows} } }
function validate(data) {
  if (!data || typeof data !== "object" || !data.blocks || typeof data.blocks !== "object") return "data.blocks must be an object";
  for (const [k, v] of Object.entries(data.blocks)) {
    if (!BLOCK_KEYS.includes(k)) return `unknown block ${k}`;
    if (!v || typeof v !== "object") return `block ${k} must be an object`;
    const e = validRows(v.rows);
    if (e) return `${k}: ${e}`;
    if (v.actions !== undefined) {
      if (!Array.isArray(v.actions)) return `${k}.actions must be an array`;
      for (const a of v.actions) if (typeof a !== "string") return "actions must be strings";
    }
  }
  return null;
}

function cleanData(data) {
  const blocks = {};
  for (const k of BLOCK_KEYS) {
    const v = data.blocks[k];
    if (!v) continue;
    blocks[k] = {
      rows: v.rows.map((r) => ({ channel: r.channel || "", title: r.title || "", insight: r.insight || "", suggestion: r.suggestion || "" })),
    };
    if (Array.isArray(v.actions)) blocks[k].actions = v.actions;
  }
  return { blocks };
}

async function handleInsights(request, env, url) {
  if (!env.DB) return json({ error: "server misconfigured: D1 binding DB missing" }, 500);
  const user = await getUser(request, env);
  if (user.error) return json({ error: user.error }, user.status);
  await ensureSchema(env.DB);

  if (request.method === "GET") {
    const { results } = await env.DB.prepare("SELECT week, data, updated_by, updated_at FROM insights").all();
    const insights = {};
    for (const r of results || []) {
      try { insights[r.week] = { ...JSON.parse(r.data), _by: r.updated_by, _at: r.updated_at }; } catch (e) { /* skip */ }
    }
    return json({ me: user.email, canEdit: user.canEdit, insights });
  }

  if (!user.canEdit) return json({ error: "沒有編輯權限" }, 403);

  if (request.method === "PUT") {
    const body = await request.json().catch(() => null);
    if (!body || !KEY_RE.test(body.week || "")) return json({ error: "week must be YYYY-MM-DD" }, 400);
    const err = validate(body.data);
    if (err) return json({ error: err }, 400);
    const clean = cleanData(body.data);
    const text = JSON.stringify(clean);
    if (text.length > MAX_BYTES) return json({ error: "content too long" }, 413);
    const at = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO insights (week, data, updated_by, updated_at) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(week) DO UPDATE SET data = excluded.data, updated_by = excluded.updated_by, updated_at = excluded.updated_at`
      ).bind(body.week, text, user.email, at),
      env.DB.prepare(
        "INSERT INTO insights_history (week, data, action, updated_by, updated_at) VALUES (?1, ?2, 'save', ?3, ?4)"
      ).bind(body.week, text, user.email, at),
    ]);
    return json({ ok: true, item: { ...clean, _by: user.email, _at: at } });
  }

  if (request.method === "DELETE") {
    const week = url.searchParams.get("week") || "";
    if (!KEY_RE.test(week)) return json({ error: "week must be YYYY-MM-DD" }, 400);
    const at = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    await env.DB.batch([
      env.DB.prepare("DELETE FROM insights WHERE week = ?1").bind(week),
      env.DB.prepare(
        "INSERT INTO insights_history (week, data, action, updated_by, updated_at) VALUES (?1, NULL, 'revert', ?2, ?3)"
      ).bind(week, user.email, at),
    ]);
    return json({ ok: true });
  }

  return json({ error: "method not allowed" }, 405);
}

/* ------------------------------------------------------------------ short links (added 2026-10-26)
 * Short links are served publicly by the separate Pages project hulken-go (golinks/_worker.js) at
 * https://go.hulken.co.jp/<slug>. They are created / deleted only here, behind Cloudflare Access.
 *
 *   GET    /api/links              -> { me, isAdmin, links: [{slug,url,note,clicks,created_by,created_at,last_click_at}] }
 *   POST   /api/links              -> body { url, slug? (auto 6 chars if empty), note? }   (anyone signed in through Access)
 *   DELETE /api/links?slug=...     -> delete the link (click log in link_clicks is kept)   (the link's creator, or ALLOWED_EDITORS)
 *
 * Permissions are independent of Insight editing (2026-10-27, user request): every @wakazocorp.com
 * account that passes Cloudflare Access can create short links; ALLOWED_EDITORS stays Insight-only
 * plus "admin" for deleting anyone's link.
 */
const LINK_SLUG_RE = /^[A-Za-z0-9_-]{1,64}$/;
const LINK_RESERVED = new Set(["api", "robots", "favicon", "admin", "www"]);
const LINK_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // no 0/o/1/l/i to avoid confusion on print

/* KV backup of slug -> url for go.hulken.co.jp (added 2026-12-07). hulken-go reads it only when D1 fails.
 * Binding LINKS_KV (namespace hulken-golinks) on both Pages projects. Every create/delete here mirrors to KV,
 * and GET /api/links back-fills any link missing from KV (one-time per link, tracked with the key "__synced").
 * All KV calls are best-effort: a KV problem never blocks creating/deleting a link. */
const KV_SYNC_MARK = "__synced_v1";
async function kvPutLink(env, slug, target) {
  if (!env.LINKS_KV) return;
  try { await env.LINKS_KV.put(String(slug).toLowerCase(), target); } catch (e) { /* best effort */ }
}
async function kvDeleteLink(env, slug) {
  if (!env.LINKS_KV) return;
  try { await env.LINKS_KV.delete(String(slug).toLowerCase()); } catch (e) { /* best effort */ }
}
async function kvBackfill(env, rows) {
  if (!env.LINKS_KV || !rows || !rows.length) return;
  try {
    const raw = await env.LINKS_KV.get(KV_SYNC_MARK);
    const done = new Set(raw ? JSON.parse(raw) : []);
    const todo = rows.filter((r) => !done.has(String(r.slug).toLowerCase()));
    if (!todo.length) return;
    for (const r of todo.slice(0, 200)) {
      await env.LINKS_KV.put(String(r.slug).toLowerCase(), r.url);
      done.add(String(r.slug).toLowerCase());
    }
    await env.LINKS_KV.put(KV_SYNC_MARK, JSON.stringify([...done]));
  } catch (e) { /* best effort */ }
}

let linksSchemaReady = false;
async function ensureLinksSchema(db) {
  if (linksSchemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS links (
      slug TEXT PRIMARY KEY COLLATE NOCASE, url TEXT NOT NULL, note TEXT,
      active INTEGER NOT NULL DEFAULT 1, clicks INTEGER NOT NULL DEFAULT 0,
      created_by TEXT, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
      last_click_at TEXT)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS link_clicks (
      id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL,
      at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
      country TEXT, referer TEXT, is_bot INTEGER NOT NULL DEFAULT 0)`),
  ]);
  linksSchemaReady = true;
}

function randomSlug(n = 6) {
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  let s = "";
  for (const b of bytes) s += LINK_ALPHABET[b % LINK_ALPHABET.length];
  return s;
}

async function handleLinks(request, env, url, ctx) {
  if (!env.DB) return json({ error: "server misconfigured: D1 binding DB missing" }, 500);
  const user = await getUser(request, env);
  if (user.error) return json({ error: user.error }, user.status);
  await ensureLinksSchema(env.DB);

  if (request.method === "GET") {
    const { results } = await env.DB.prepare(
      `SELECT slug, url, note, clicks, created_by, created_at, last_click_at
       FROM links WHERE active = 1 ORDER BY created_at DESC LIMIT 500`
    ).all();
    if (ctx && ctx.waitUntil) ctx.waitUntil(kvBackfill(env, results || []));
    return json({ me: user.email, isAdmin: user.canEdit, links: results || [] });
  }

  if (request.method === "POST") {
    const body = await request.json().catch(() => null);
    if (!body) return json({ error: "bad request" }, 400);
    const target = String(body.url || "").trim();
    let parsed;
    try { parsed = new URL(target); } catch (e) { return json({ error: "目標網址格式不正確" }, 400); }
    if (!/^https?:$/.test(parsed.protocol)) return json({ error: "目標網址必須是 http(s)" }, 400);
    if (target.length > 2000) return json({ error: "目標網址太長" }, 400);
    const note = String(body.note || "").slice(0, 200);

    let slug = String(body.slug || "").trim();
    if (slug) {
      if (!LINK_SLUG_RE.test(slug)) return json({ error: "短網址結尾只能用英文、數字、- 和 _（最多 64 字）" }, 400);
      if (LINK_RESERVED.has(slug.toLowerCase())) return json({ error: `「${slug}」是保留字，請換一個` }, 400);
      const exists = await env.DB.prepare("SELECT slug FROM links WHERE slug = ?1").bind(slug).first();
      if (exists) return json({ error: `go.hulken.co.jp/${slug} 已經被使用，請換一個` }, 409);
    } else {
      for (let i = 0; i < 8 && !slug; i++) {
        const cand = randomSlug();
        const exists = await env.DB.prepare("SELECT slug FROM links WHERE slug = ?1").bind(cand).first();
        if (!exists) slug = cand;
      }
      if (!slug) return json({ error: "產生短網址失敗，請再試一次" }, 500);
    }
    const at = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    await env.DB.prepare(
      "INSERT INTO links (slug, url, note, created_by, created_at) VALUES (?1, ?2, ?3, ?4, ?5)"
    ).bind(slug, target, note, user.email, at).run();
    await kvPutLink(env, slug, target);
    return json({ ok: true, link: { slug, url: target, note, clicks: 0, created_by: user.email, created_at: at, last_click_at: null } });
  }

  if (request.method === "DELETE") {
    const slug = url.searchParams.get("slug") || "";
    if (!LINK_SLUG_RE.test(slug)) return json({ error: "bad slug" }, 400);
    const row = await env.DB.prepare("SELECT created_by FROM links WHERE slug = ?1").bind(slug).first();
    if (!row) return json({ ok: true });
    if (!user.canEdit && String(row.created_by || "").toLowerCase() !== user.email) {
      return json({ error: "只能刪除自己建立的短網址" }, 403);
    }
    await env.DB.prepare("DELETE FROM links WHERE slug = ?1").bind(slug).run();
    await kvDeleteLink(env, slug);
    return json({ ok: true });
  }

  return json({ error: "method not allowed" }, 405);
}


/* ------------------------------------------------------------------ highlights (本週 Highlight 文字, 2026-11-04) */
let hlSchemaReady = false;
async function ensureHlSchema(db) {
  if (hlSchemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS highlights (
      week TEXT PRIMARY KEY, data TEXT NOT NULL, updated_by TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS highlights_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT, week TEXT NOT NULL, data TEXT,
      action TEXT NOT NULL, updated_by TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')))`),
  ]);
  hlSchemaReady = true;
}

function cleanHighlight(d) {
  if (!d || typeof d !== "object") return null;
  const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
  if (d.bullets !== undefined && !Array.isArray(d.bullets)) return null;
  const bullets = (d.bullets || []).filter((b) => typeof b === "string").map((b) => b.slice(0, 1000)).filter((b) => b.trim()).slice(0, 12);
  return { title: str(d.title, 200), lead: str(d.lead, 2000), bullets };
}

async function handleHighlights(request, env, url) {
  if (!env.DB) return json({ error: "server misconfigured: D1 binding DB missing" }, 500);
  const user = await getUser(request, env);
  if (user.error) return json({ error: user.error }, user.status);
  await ensureHlSchema(env.DB);

  if (request.method === "GET") {
    const { results } = await env.DB.prepare("SELECT week, data, updated_by, updated_at FROM highlights").all();
    const highlights = {};
    for (const r of results || []) {
      try { highlights[r.week] = { ...JSON.parse(r.data), _by: r.updated_by, _at: r.updated_at }; } catch (e) { /* skip */ }
    }
    return json({ me: user.email, canEdit: user.canEdit, highlights });
  }

  if (!user.canEdit) return json({ error: "沒有編輯權限" }, 403);
  const at = new Date().toISOString().replace(/\.\d+Z$/, "Z");

  if (request.method === "PUT") {
    const body = await request.json().catch(() => null);
    if (!body || !KEY_RE.test(body.week || "")) return json({ error: "week must be YYYY-MM-DD" }, 400);
    const clean = cleanHighlight(body.data);
    if (!clean) return json({ error: "data must be {title, lead, bullets[]}" }, 400);
    const text = JSON.stringify(clean);
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO highlights (week, data, updated_by, updated_at) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(week) DO UPDATE SET data = excluded.data, updated_by = excluded.updated_by, updated_at = excluded.updated_at`
      ).bind(body.week, text, user.email, at),
      env.DB.prepare("INSERT INTO highlights_history (week, data, action, updated_by, updated_at) VALUES (?1, ?2, 'save', ?3, ?4)")
        .bind(body.week, text, user.email, at),
    ]);
    return json({ ok: true, item: { ...clean, _by: user.email, _at: at } });
  }

  if (request.method === "DELETE") {
    const week = url.searchParams.get("week") || "";
    if (!KEY_RE.test(week)) return json({ error: "week must be YYYY-MM-DD" }, 400);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM highlights WHERE week = ?1").bind(week),
      env.DB.prepare("INSERT INTO highlights_history (week, data, action, updated_by, updated_at) VALUES (?1, NULL, 'revert', ?2, ?3)")
        .bind(week, user.email, at),
    ]);
    return json({ ok: true });
  }

  return json({ error: "method not allowed" }, 405);
}
