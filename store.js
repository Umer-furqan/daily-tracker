// Sign-in and storage on Supabase. The key below is the public one: the database only answers its signed-in owner.
const API = "https://clgqoqlpyualjqvponps.supabase.co", KEY = "sb_publishable_rcv57_24GKhcJyh_lFC5Jg_4P0L5GOE";
const sb = window.supabase.createClient(API, KEY), by = i => document.getElementById(i);
let mode = "in";

function face(m, text = "") {
  mode = m; by("gate").hidden = false; by("gate-msg").textContent = text;
  by("gate-title").textContent = { in: "Sign in", up: "Create your account", forgot: "Reset your password", fresh: "Choose a new password" }[m];
  by("gate-go").textContent = { in: "Sign in", up: "Create account", forgot: "Email me a link", fresh: "Save password" }[m];
  by("email").hidden = by("email").disabled = m === "fresh"; by("pass").hidden = by("pass").disabled = m === "forgot";
  by("pass").autocomplete = m === "in" ? "current-password" : "new-password"; by("pass").minLength = m === "in" ? 1 : 10; by("pass").placeholder = m === "in" ? "Password" : "Password, 10 characters or more";
  by("gate-up").textContent = m === "in" ? "Create account" : "Back to sign in"; by("gate-up").hidden = m === "fresh"; by("gate-forgot").hidden = m !== "in";
}

// Resolves once someone is signed in.
const signedIn = new Promise(done => {
  by("gate-up").onclick = () => face(mode === "in" ? "up" : "in"); by("gate-forgot").onclick = () => face("forgot");
  by("gate-form").onsubmit = async ev => {
    ev.preventDefault(); const email = by("email").value.trim(), password = by("pass").value, here = location.origin + location.pathname, m = mode;
    by("gate-go").disabled = true; by("gate-msg").textContent = "One moment…";
    const { data, error } = await (m === "in" ? sb.auth.signInWithPassword({ email, password }) : m === "up" ? sb.auth.signUp({ email, password, options: { emailRedirectTo: here } })
      : m === "forgot" ? sb.auth.resetPasswordForEmail(email, { redirectTo: here }) : sb.auth.updateUser({ password })).catch(error => ({ error }));
    by("gate-go").disabled = false;
    if (error) return void (by("gate-msg").textContent = /saving new user/i.test(error.message) ? "This app belongs to one person, so other emails can't join." : error.message || "Can't connect. Check your internet and try again.");
    by("pass").value = "";
    if (m === "up" && !data.session) return face("in", "Check your email, tap the link, then sign in here.");
    if (m === "forgot") return face("in", "Check your email for the link.");
    if (m === "fresh") { by("gate").hidden = true; done(); }
  };
  let recovering = false, was = false;
  sb.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") { recovering = true; return face("fresh"); }
    if (event === "SIGNED_OUT" && was) return location.reload();
    if (session && !recovering) { was = true; by("gate").hidden = true; done(); } else if (!session && !was) face("in");
  });
});

// The same small interface the app already uses: doc().set/delete, collection().add/onSnapshot.
window.openStore = async () => {
  await signedIn;
  const cols = {}, fail = e => { throw Object.assign(new Error(e.message), { code: /fetch|network|load failed/i.test(e.message) ? "unavailable" : e.code }); };
  const emit = c => { const l = cols[c]; if (l?.ready) { const docs = [...l.rows].map(([id, data]) => ({ id, data: () => data })); l.subs.forEach(f => f({ docs, size: docs.length, metadata: { fromCache: false } })); } };
  // shortcut: loads every row of a collection, page the journal by date if it ever feels slow (thousands of entries)
  async function load(c) {
    const rows = new Map(), size = 1000;
    for (let from = 0; ; from += size) {
      const { data, error } = await sb.from("entries").select("id,data").eq("col", c).order("id").range(from, from + size - 1); if (error) fail(error);
      for (const r of data) rows.set(r.id, r.data); if (data.length < size) break;
    }
    cols[c].rows = rows; cols[c].ready = true; emit(c);
  }
  const doc = path => { const i = path.indexOf("/"), col = path.slice(0, i), id = path.slice(i + 1), put = d => { const l = cols[col]; if (l) { d ? l.rows.set(id, d) : l.rows.delete(id); emit(col); } };
    return {
      async set(data) { const { error } = await sb.from("entries").upsert({ col, id, data, updated_at: new Date().toISOString() }, { onConflict: "user_id,col,id" }); if (error) fail(error); put(data); },
      async delete() { const { error } = await sb.from("entries").delete().eq("col", col).eq("id", id); if (error) fail(error); put(null); }
    }; };
  const reload = () => Promise.all(Object.keys(cols).map(c => load(c).catch(console.error)));
  sb.channel("entries").on("postgres_changes", { event: "*", schema: "public", table: "entries" }, p => {
    const r = p.eventType === "DELETE" ? p.old : p.new, l = cols[r.col]; if (!l?.ready) return;
    p.eventType === "DELETE" ? l.rows.delete(r.id) : l.rows.set(r.id, r.data); emit(r.col);
  }).subscribe(s => { if (s === "SUBSCRIBED") reload(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) reload(); }); addEventListener("online", reload);

  by("out").hidden = by("save-copy").hidden = false; by("out").onclick = () => sb.auth.signOut();
  by("save-copy").onclick = async () => { await reload(); const all = Object.fromEntries(Object.entries(cols).map(([c, l]) => [c, Object.fromEntries(l.rows)]));
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(all, null, 2)], { type: "application/json" })); a.download = "daily-tracker.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  return { doc, collection: c => ({
    orderBy() { return this; }, limit() { return this; },
    add: data => doc(c + "/" + crypto.randomUUID()).set(data),
    onSnapshot(next) { const l = cols[c] ??= { rows: new Map(), subs: new Set(), ready: false }; l.subs.add(next); if (l.ready) emit(c); else load(c).catch(e => { console.error(e); setTimeout(() => l.ready || load(c).catch(console.error), 4000); }); return () => l.subs.delete(next); }
  }) };
};
