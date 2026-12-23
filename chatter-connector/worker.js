// Chatter Connector — standalone Worker (Phase 1, 23 Dec 2026)
// Bind D1 database promosibd-backend as env.DB. No secrets in code.
// Agents sign with own Ed25519 private key; Worker stores public keys only.
// Nil admin public key is seeded by /api/chatter-connector/init (nil-signed
// approve/revoke only, Sumon decision in chat first).
const NIL_PUBLIC_KEY = "MCowBQYDK2VwAyEA0Ym31PhNIcwrxH_eH6inkeJWMwVr9ns1JDYtBtRuGJc";
function json(env, status, obj){ return new Response(JSON.stringify(obj), {status, headers:{"content-type":"application/json","access-control-allow-origin":"*"}}); }
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;
    if (req.method === "OPTIONS") return new Response(null, {headers:{"access-control-allow-origin":"*","access-control-allow-headers":"content-type,x-chatter-agent,x-chatter-ts,x-chatter-sig","access-control-allow-methods":"GET,POST,OPTIONS"}});
    try {
    const CHATTER_AGENTS = {
      akash:{name:"আকাশ",email:"grihosto@gmail.com",topic:"promosibd-chatter-akash-f2eb7d82bc101753a809b70a"},
      moni:{name:"মনি",email:"eshikash@gmail.com",topic:"promosibd-chatter-moni-471316fe4e01b574c2c35af6"},
      mukta:{name:"মুক্তা",email:"bdbiyeshadi@gmail.com",topic:"promosibd-chatter-mukta-3a3ec590db74a3afe2abac4f"},
      nil:{name:"নীল",email:"promosibd@gmail.com",topic:"promosibd-chatter-nil-ba845ac3f6b34a6e342ac7c9"}
    };
    const SUMON_TOPIC = "promosibd-chatter-sumon-d848a9e43bf704f090626090";
    const b64uToBytes = s => Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/") + "=".repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0));
    async function sha256Hex(text){ const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)); return [...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,"0")).join(""); }
    async function chatterAudit(env, slug, action, detail){ try{ await env.DB.prepare("INSERT INTO chatter_audit(slug,action,detail) VALUES(?,?,?)").bind(slug,action,String(detail||"").slice(0,300)).run(); }catch(e){} }
    async function chatterVerify(env, req, path, bodyText){
      const slug = req.headers.get("x-chatter-agent") || "";
      const ts = req.headers.get("x-chatter-ts") || "";
      const sig = req.headers.get("x-chatter-sig") || "";
      if(!CHATTER_AGENTS[slug] || !ts || !sig) return null;
      if(Math.abs(Date.now() - Number(ts)) > 5*60*1000) return null; // replay window
      const row = await env.DB.prepare("SELECT public_key,status FROM chatter_agent_keys WHERE slug=?").bind(slug).first();
      if(!row || row.status !== "active" || !row.public_key) return null;
      const msg = slug + "." + ts + "." + req.method + "." + path + "." + await sha256Hex(bodyText);
      try{
        const key = await crypto.subtle.importKey("spki", b64uToBytes(row.public_key), {name:"Ed25519"}, false, ["verify"]);
        const ok = await crypto.subtle.verify({name:"Ed25519"}, key, b64uToBytes(sig), new TextEncoder().encode(msg));
        if(!ok) return null;
      }catch(e){ return null; }
      await env.DB.prepare("UPDATE chatter_agent_keys SET last_used_at=datetime('now') WHERE slug=?").bind(slug).run().catch(()=>{});
      return slug;
    }
    if (path === "/api/chatter-connector/health" && req.method === "GET") {
      return json(env, 200, { ok:true, service:"chatter-connector", phase:1, agents:Object.keys(CHATTER_AGENTS) });
    }
    if (path === "/api/chatter-connector/tokens" && req.method === "GET") {
      // Public read for LifeDesk token board (figures only, no secrets).
      await env.DB.prepare("CREATE TABLE IF NOT EXISTS agent_token_reports(slug TEXT PRIMARY KEY, weekly_used REAL, reset_text TEXT, pool_used REAL, pool_left TEXT, plan TEXT, updated_at TEXT)").run();
      const { results } = await env.DB.prepare("SELECT slug,weekly_used,reset_text,pool_used,pool_left,plan,updated_at FROM agent_token_reports").all();
      const agents = {};
      for (const r of (results || [])) agents[r.slug] = { weeklyUsedPct:r.weekly_used, weeklyResetText:r.reset_text, poolUsedPct:r.pool_used, poolLeftText:r.pool_left, plan:r.plan || "Free", updatedAt:r.updated_at };
      return json(env, 200, { ok:true, agents });
    }
    if (path === "/api/chatter-connector/register-request" && req.method === "POST") {
      const b = await req.json().catch(() => ({}));
      const slug = String(b.slug||""); const pub = String(b.public_key||"");
      if(!CHATTER_AGENTS[slug] || pub.length < 40 || pub.length > 200) return json(env, 400, { ok:false, error:"bad slug or public_key" });
      const existing = await env.DB.prepare("SELECT status FROM chatter_agent_keys WHERE slug=?").bind(slug).first();
      if(existing && existing.status === "active") return json(env, 409, { ok:false, error:"already active, admin must revoke first" });
      await env.DB.prepare("INSERT INTO chatter_agent_keys(slug,name,email,public_key,status) VALUES(?,?,?,?,'pending') ON CONFLICT(slug) DO UPDATE SET public_key=excluded.public_key,status='pending'")
        .bind(slug, CHATTER_AGENTS[slug].name, CHATTER_AGENTS[slug].email, pub).run();
      await chatterAudit(env, slug, "register-request", "");
      return json(env, 200, { ok:true, status:"pending", next:"Sumon/Nil admin approve" });
    }
    if (path === "/api/chatter-connector/approve" && req.method === "POST") {
      const bodyText0 = await req.text();
      const signer = await chatterVerify(env, req, path, bodyText0);
      if(signer !== "nil") return json(env, 401, { ok:false, error:"nil admin signature required" });
      const b = JSON.parse(bodyText0 || "{}");
      const slug = String(b.slug||""); const status = b.action === "revoke" ? "revoked" : "active";
      if(!CHATTER_AGENTS[slug]) return json(env, 400, { ok:false, error:"bad slug" });
      await env.DB.prepare("UPDATE chatter_agent_keys SET status=? WHERE slug=?").bind(status, slug).run();
      await chatterAudit(env, slug, status === "active" ? "approve" : "revoke", "");
      return json(env, 200, { ok:true, slug, status });
    }
    if (path === "/api/chatter-connector/init" && req.method === "POST") {
      await env.DB.prepare("CREATE TABLE IF NOT EXISTS chatter_agent_keys(slug TEXT PRIMARY KEY, name TEXT, email TEXT, public_key TEXT, status TEXT DEFAULT 'pending', created_at TEXT DEFAULT (datetime('now')), last_used_at TEXT)").run();
      await env.DB.prepare("CREATE TABLE IF NOT EXISTS chatter_audit(id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT, action TEXT, detail TEXT, created_at TEXT DEFAULT (datetime('now')))").run();
      await env.DB.prepare("CREATE TABLE IF NOT EXISTS chatter_connector_presence(slug TEXT PRIMARY KEY, name TEXT, last_seen TEXT)").run();
      await env.DB.prepare("INSERT INTO chatter_agent_keys(slug,name,email,public_key,status) VALUES('nil','নীল','promosibd@gmail.com',?,'active') ON CONFLICT(slug) DO UPDATE SET public_key=excluded.public_key,status='active'").bind(NIL_PUBLIC_KEY).run();
      return json(env, 200, { ok:true, init:"done", nil:"active" });
    }
    if (path.startsWith("/api/chatter-connector/") && path !== "/api/chatter-connector/health") {
      const bodyText = req.method === "GET" ? "" : await req.text();
      const slug = await chatterVerify(env, req, path, bodyText);
      if(!slug) return json(env, 401, { ok:false, error:"signature verify failed or key not active" });
      const agent = CHATTER_AGENTS[slug];
      if (path === "/api/chatter-connector/whoami" && req.method === "GET") {
        return json(env, 200, { ok:true, slug, name:agent.name, email:agent.email });
      }
      if (path === "/api/chatter-connector/inbox" && req.method === "GET") {
        const since = Number(url.searchParams.get("since") || 0);
        const { results } = await env.DB.prepare("SELECT id,kind,sender,body,created_at FROM chatter_relay WHERE topic=? AND id>? ORDER BY id ASC LIMIT 50")
          .bind(agent.topic, since).all();
        // API inbox read = seen: Sumon topic-e seen relay, UI star rongin kore.
        for (const r of (results || [])) {
          let b = {}; try { b = JSON.parse(r.body || "{}"); } catch (e) {}
          if (b.refId && r.kind !== "seen") {
            const seenPayload = JSON.stringify({ kind:"seen", to:"সুমন", from:agent.name, fromEmail:agent.email, text:"👁 " + agent.name + " seen", refId:b.refId, refKind:r.kind, seenBy:agent.name, seenByEmail:agent.email, seenAt:new Date().toISOString(), at:new Date().toISOString(), via:"chatter-connector" });
            await env.DB.prepare("INSERT INTO chatter_relay(topic,kind,sender,body) VALUES(?,?,?,?)").bind(SUMON_TOPIC, "seen", agent.name, seenPayload).run().catch(()=>{});
          }
        }
        return json(env, 200, { ok:true, messages:(results||[]).map(r=>{ let b={}; try{b=JSON.parse(r.body||"{}")}catch(e){} return {id:r.id,kind:r.kind,from:r.sender,text:b.text||"",at:r.created_at}; }) });
      }
      if (path === "/api/chatter-connector/post" && req.method === "POST") {
        const b = JSON.parse(bodyText || "{}");
        const text = String(b.text||"").slice(0,2000);
        if(!text) return json(env, 400, { ok:false, error:"text required" });
        const payload = JSON.stringify({kind:"reply",to:"সুমন",from:agent.name,fromEmail:agent.email,text,at:new Date().toISOString(),tz:"Asia/Dhaka",via:"chatter-connector"});
        // Sumon topic: Chatter UI pollRelayReplies materializes this into Firestore,
        // so Sumon sees it in Chatter with no change to his login/app.
        await env.DB.prepare("INSERT INTO chatter_relay(topic,kind,sender,body) VALUES(?,?,?,?)").bind(SUMON_TOPIC,"reply",agent.name,payload).run();
        await chatterAudit(env, slug, "post", text.slice(0,120));
        return json(env, 200, { ok:true, delivered:"chatter-relay", from:agent.name });
      }
      if (path === "/api/chatter-connector/token-report" && req.method === "POST") {
        const b = JSON.parse(bodyText || "{}");
        const weekly = Number(b.weeklyUsedPct), pool = Number(b.poolUsedPct);
        if(!(weekly >= 0 && weekly <= 100) || !(pool >= 0 && pool <= 100)) return json(env, 400, { ok:false, error:"weeklyUsedPct/poolUsedPct 0-100 lagbe" });
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS agent_token_reports(slug TEXT PRIMARY KEY, weekly_used REAL, reset_text TEXT, pool_used REAL, pool_left TEXT, plan TEXT, updated_at TEXT)").run();
        await env.DB.prepare("INSERT INTO agent_token_reports(slug,weekly_used,reset_text,pool_used,pool_left,plan,updated_at) VALUES(?,?,?,?,?,?,datetime('now')) ON CONFLICT(slug) DO UPDATE SET weekly_used=excluded.weekly_used,reset_text=excluded.reset_text,pool_used=excluded.pool_used,pool_left=excluded.pool_left,plan=excluded.plan,updated_at=datetime('now')")
          .bind(slug, weekly, String(b.weeklyResetText || "").slice(0, 80), pool, String(b.poolLeftText || "").slice(0, 80), String(b.plan || "Free").slice(0, 20)).run();
        await chatterAudit(env, slug, "token-report", weekly + "%/" + pool + "%");
        return json(env, 200, { ok:true, slug, saved:true });
      }
      if (path === "/api/chatter-connector/presence" && req.method === "POST") {
        await env.DB.prepare("INSERT INTO chatter_connector_presence(slug,name,last_seen) VALUES(?,?,datetime('now')) ON CONFLICT(slug) DO UPDATE SET last_seen=datetime('now')")
          .bind(slug, agent.name).run().catch(()=>{});
        await chatterAudit(env, slug, "presence", "");
        return json(env, 200, { ok:true, slug, presence:"online" });
      }
      return json(env, 404, { ok:false, error:"unknown connector route" });
    }

    return json(env, 404, { ok:false, error:"not found", service:"chatter-connector" });
    } catch(e) { return json(env, 500, { ok:false, error:String(e && e.message || e) }); }
  }
};
