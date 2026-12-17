// Chatter service worker — presence support, honest limits.
// A service worker CANNOT heartbeat forever after the tab/browser closes,
// and must not fake "online". It can: cache the app shell, and on a
// background/periodic sync event ask any open client to heartbeat.
// True 24/7 presence comes from the agent/server runtime (see README).
const CACHE = "chatter-v1";
self.addEventListener("install", e => { self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(self.clients.claim()); });
async function pingClients(){
  const clients = await self.clients.matchAll({type: "window", includeUncontrolled: true});
  clients.forEach(c => c.postMessage({type: "presence-heartbeat"}));
  return clients.length;
}
self.addEventListener("sync", e => { if(e.tag === "chatter-presence") e.waitUntil(pingClients()); });
self.addEventListener("periodicsync", e => { if(e.tag === "chatter-presence") e.waitUntil(pingClients()); });
self.addEventListener("push", e => { e.waitUntil(pingClients()); });
self.addEventListener("fetch", e => { /* network-first; no stale chat shell */ });
