// Phone mode. The host (a TV, a laptop, or somebody's phone) makes a 4 digit code, phones join with it, everybody gets the same
// questions, and every screen shows who won. Phones talk straight to the host's browser using PeerJS.
// The host can play too. Its player is room.me, and it skips the network.
// Each phone sends its whole status every couple of seconds, so a phone that naps just catches up.
const Party = (() => {
  const $ = id => document.getElementById(id);
  const PRE = "famtrivia-cb90-", HOURS4 = 4 * 3600e3;
  const clamp = (n, a, b) => Math.min(b, Math.max(a, Math.floor(+n) || 0));
  let app;                                  // { mem, save, show, paint, CATS, ALL, esc, shuffle, any, bulbs, startRound, home, cats, pick, saw, LOBBY }
  let peer = null, timer = null, awake = null;
  const options = () => Object.assign({ debug: 0 }, window.PEER_OPTIONS || {});
  const stayAwake = async () => { try { if (navigator.wakeLock && document.visibilityState === "visible") awake = await navigator.wakeLock.request("screen"); } catch (e) {} };
  const rank = ps => ps.slice().sort((a, b) => b.score - a.score || a.ms - b.ms);
  const names = ps => ps.map(p => p.name).join(", ");

  // ================= host side =================
  const conns = new Map();                  // player id -> connection
  let onStage = false, opened = false, status = "";
  const room = () => app.mem.room;
  const players = () => Object.values(room().players);
  const state = () => { const r = room(); return { phase: r.phase, gid: r.gid, cat: r.cat, n: r.keys.length, keys: r.phase === "play" ? r.keys : [], players: players(), totals: totals() }; };
  const tell = () => { const s = state(); conns.forEach(c => { if (c.open) c.send(s); }); };
  const ME = "host";
  const myRound = () => { const r = room(), q = app.mem.round; return r && r.me && q && q.party === r.gid ? q : null; };
  const playing = () => { const q = myRound(); return !!q && !q.over && room().phase === "play"; };
  const newCode = () => String(1000 + Math.floor(Math.random() * 9000));

  function open(cat, keys) {
    const m = app.mem; m.round = null;
    if (!m.room) m.room = { code: newCode(), players: {} };
    const r = m.room;
    // drop anybody whose phone is gone. If it was only asleep, it hops back in by itself.
    for (const p of players()) { const c = conns.get(p.id); if (p.id !== ME && !(c && c.open)) delete r.players[p.id]; }
    // big screen: this device only runs the game. Phones only: this phone plays too.
    if (r.mode !== m.mode) { r.mode = m.mode; if (m.mode === "big") sitOut(); else if (m.name) addMe(m.name); }
    // the host left or sat out the last round: back in for this one
    else if (m.mode !== "big" && !r.me && m.name && r.phase !== "lobby") addMe(m.name);
    Object.assign(m.room, { t: Date.now(), gid: Date.now(), phase: "lobby", cat, keys });
    for (const p of players()) Object.assign(p, { done: 0, score: 0, ms: 0, over: false });
    app.save(); onStage = true; pin(); listen(); drawHost(); tell(); stayAwake();
  }

  function freeName(name, id) {
    const base = name; let k = 2;
    while (players().some(x => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) name = base + " " + k++;
    return name;
  }
  function addMe(name) { const r = room(); r.me = true; r.players[ME] = { id: ME, name: freeName(name, ME), done: 0, score: 0, ms: 0, over: false }; }
  function sitOut() { const r = room(); r.me = false; delete r.players[ME]; app.mem.round = null; }
  // the host's own answers go straight onto the board
  function sayHost() {
    const r = room(), q = myRound(), p = r.players[ME]; if (!q || !p) return;
    Object.assign(p, { done: q.res.length, score: q.res.filter(x => x === 1).length, ms: q.ms || 0, over: !!q.over });
    finishIfDone(); app.save(); tell();
  }
  function finishIfDone() { const r = room(); if (r.phase === "play" && players().length && players().every(x => x.over)) { endRound(); return true; } return false; }

  // ---------- running leaderboard, kept on the host until it's cleared. One entry per name. ----------
  const totals = () => Object.values(app.mem.totals || {}).sort((a, b) => b.wins - a.wins || b.pts - a.pts);
  function endRound() {
    const r = room(); r.phase = "end";
    if (r.counted === r.gid) return; r.counted = r.gid; app.mem.races = (app.mem.races || 0) + 1;
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
    const t = app.mem.totals = app.mem.totals || {};
    rank(players()).forEach((p, i) => {
      const k = "n" + p.name.toLowerCase(), e = t[k] = t[k] || { name: p.name, wins: 0, pts: 0 };
      e.pts += p.score; if (!i && p.score) e.wins++;
    });
  }
  // the leader gets a crown, everybody gets a comment. Picked from the totals, so every screen shows the same ones.
  const CROWN = '<svg viewBox="0 0 100 80" role="img" aria-label="Leader"><path d="M10 62 4 18l25 20L50 6l21 32 25-20-6 44Z" fill="#a11f2c" stroke="#1c1a17" stroke-width="4" stroke-linejoin="round"/><path d="M10 62h80v14H10Z" fill="#a11f2c" stroke="#1c1a17" stroke-width="4" stroke-linejoin="round"/><g fill="#fff6e3"><circle cx="30" cy="69" r="4"/><circle cx="50" cy="69" r="4"/><circle cx="70" cy="69" r="4"/><circle cx="50" cy="42" r="6"/></g></svg>';
  const JABS = {
    top: ["Already insufferable", "Has a speech ready", "Do not make eye contact", "Would like a parade", "Peaked tonight", "Expects a throne"],
    second: ["First loser", "Demanding a recount", "Blames the phone", "So close it hurts", "Not mad. Totally fine."],
    mid: ["Here for the snacks", "Was told there'd be pie", "Guessing with confidence", "Says it's rigged", "Quietly dangerous", "Thought this was bingo", "Just happy to be invited", "Phone was upside down"],
    last: ["On dish duty", "Great personality, though", "Somebody has to hold it down", "There's always next Christmas", "Needs a hug and a hint"]
  };
  const REIGN = [n => `All hail ${n}. Bow on your way to the kitchen.`, n => `${n} gets the recliner until further notice.`, n => `Somebody please beat ${n} before this gets worse.`, n => `${n} has mentioned this four times already.`, n => `${n} would like to be served pie first.`, n => `${n} is in charge. We're all worried.`];
  const seed = t => t.reduce((s, p) => s + p.pts + p.wins * 7, 0);
  const jab = (t, i) => { const L = !i ? JABS.top : i === 1 ? JABS.second : i === t.length - 1 ? JABS.last : JABS.mid; return L[(seed(t) + i) % L.length]; };
  const reign = t => REIGN[seed(t) % REIGN.length](t[0].name);
  const totalRow = (t, my) => (p, i) => `<div class="rk ${i ? "" : "first"} ${p.name === my ? "me" : ""}"><em>${!i && p.wins ? CROWN : i + 1}</em><b>${app.esc(p.name)}<u>${jab(t, i)}</u></b><span>${wins(p.wins)}<small>${p.pts} right</small></span></div>`;
  const wins = n => n + `<i> ${n === 1 ? "win" : "wins"}</i>`;
  function standings() {
    const t = totals(); app.paint("mix"); app.show("stand");
    $("standh").textContent = t.length ? "Leaderboard" : "No winners yet";
    $("standp").textContent = t.length ? `${app.mem.races || 1} ${app.mem.races > 1 ? "rounds" : "round"} so far. ${reign(t)}` : "Play a race and the winners show up here. Right now everybody's tied for last.";
    $("standclear").hidden = !t.length;
    lanes($("standlist"), t, totalRow(t), 6, 16);
  }

  function listen() {
    if (peer && !peer.destroyed) return;
    status = "Getting the code ready...";
    if (!window.Peer) { status = "Phone mode didn't load. Refresh and try again."; return; }
    const me = peer = new Peer(PRE + room().code, options());
    me.on("open", () => { opened = true; status = ""; if (onStage) drawHost(); });
    me.on("connection", c => {
      c.on("data", d => hear(c, d));
      c.on("close", () => conns.forEach((v, k) => { if (v === c) conns.delete(k); }));
      c.on("error", () => {});
    });
    me.on("disconnected", () => setTimeout(() => { if (peer === me && !me.destroyed) me.reconnect(); }, 2000));
    me.on("error", e => {
      if (e.type === "unavailable-id" && !opened && !players().length) room().code = newCode(), app.save();
      else if (e.type !== "unavailable-id") status = "Can't reach the phone hookup. Check the internet. If this is the preview inside Claude, use the GitHub link instead.";
      if (onStage) drawHost();
      if (["unavailable-id", "network", "server-error", "socket-error", "socket-closed"].includes(e.type)) setTimeout(() => {
        if (peer !== me || !room()) return; me.destroy(); peer = null; listen(); }, 2500);
    });
  }

  // Phones bring along what they've already been asked, so a race doesn't repeat questions from somebody else's game.
  // Sent as { short code for the question: minutes since 1970 } in small batches. The race picks its questions at Start.
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
  let codes = null;
  function learn(saw) {
    codes = codes || new Map(Object.keys(app.ALL).map(k => [hash(k), k])); const w = app.mem.when, now = Date.now();
    for (const [h, t] of Object.entries(saw).slice(0, 400)) { const k = codes.get(h), at = Math.min(now, clamp(t, 0, 1e9) * 60000 || 1); if (k && at > (w[k] || 0) && at > (app.mem.fresh || 0)) w[k] = at; }
    app.save();
  }
  function sendSeen(c, j) {
    const all = Object.entries(app.mem.when).filter(e => app.ALL[e[0]]);
    for (let i = 0; i < all.length; i += 300) c.send({ pid: j.pid, name: j.name, saw: Object.fromEntries(all.slice(i, i + 300).map(([k, t]) => [hash(k), Math.floor(t / 60000)])) });
  }

  // One phone = one player. Each phone keeps the same id for good, so joining twice lands in the same spot.
  // A name that's already in gets asked "Is that you?" (same person, different browser). Yes = take over that spot.
  const bump = c => { if (!c) return; c.old = true; if (c.open) c.send({ phase: "moved" }); };
  function hear(c, d) {
    const r = room(); if (!r || !d || typeof d.pid !== "string" || d.pid.length > 40) return;
    if (d.saw && typeof d.saw === "object") learn(d.saw);
    if (c.old) return bump(c);              // a leftover page. The player is on another one now.
    const id = "p" + d.pid, gone = r.gone = r.gone || {}; let p = r.players[id], changed = false;
    if (d.bye) { if (p) { delete r.players[id]; conns.delete(id); changed = true; } }
    else {
      const typed = String(d.name || "").trim().slice(0, 12) || "Mystery guest";
      if (!p) {
        const twin = players().find(x => x.name.toLowerCase() === typed.toLowerCase());
        if (twin && d.claim && twin.id !== ME) {
          bump(conns.get(twin.id)); conns.delete(twin.id); delete r.players[twin.id]; gone[twin.id] = 1;
          p = r.players[id] = Object.assign({}, twin, { id, typed });
        } else if (gone[id] && d.was) return bump(c);
        else if (twin && !d.was) return void (c.open && c.send({ phase: "taken", name: twin.name, host: twin.id === ME }));
        else {
          if (players().length >= 24) return;
          p = r.players[id] = { id, name: freeName(typed, id), typed, done: 0, score: 0, ms: 0, over: false };
        }
        delete gone[id]; changed = true;
      } else if (!d.was && p.typed !== typed) { p.typed = typed; p.name = freeName(typed, id); changed = true; }   // came back with a new name
      const before = conns.get(id); if (before !== c) { bump(before); conns.set(id, c); }
      if (d.gid === r.gid && r.phase === "play") {
        const done = clamp(d.done, 0, r.keys.length), score = clamp(d.score, 0, done), over = !!d.over && done === r.keys.length;
        if (done !== p.done || score !== p.score || over !== p.over) { Object.assign(p, { done, score, over, ms: clamp(d.ms, 0, 1e9) }); changed = true; }
      }
    }
    if (finishIfDone()) changed = true;
    if (changed) { app.save(); tell(); if (onStage) drawHost(); } else if (c.open) c.send(state());
  }

  const quip = () => { const L = app.LOBBY; $("lobjoke").textContent = L[Math.floor(Math.random() * L.length)]; };
  setInterval(() => { if (app && !$("lobby").hidden) quip(); }, 8000);

  function drawHost() {
    if (playing()) return;                  // don't interrupt the host's own questions
    const r = room(), { CATS, esc } = app, ps = players(); app.paint("mix");
    if (r.phase === "lobby") {
      app.show("lobby"); $("lobby").classList.toggle("again", !!r.counted);   // later rounds: Start goes above the QR code on a phone
      $("lobcat").textContent = `${CATS[r.cat].name}, ${r.keys.length} questions`;
      $("code").textContent = opened && !status ? r.code : "....";
      const url = location.origin + location.pathname;
      $("how").innerHTML = status ? esc(status) : `Point your phone camera at the square, or go to <b>${esc((location.host + location.pathname).replace(/\/(index\.html)?$/, ""))}</b> and tap "Join with a code".`;
      $("lobnote").hidden = r.mode === "big";
      if (opened && window.qrcode && $("qr").dataset.c !== r.code) { const q = qrcode(0, "M"); q.addData(url + "#" + r.code); q.make(); $("qr").innerHTML = q.createSvgTag({ scalable: true, margin: 8 }); $("qr").dataset.c = r.code; }
      $("qr").hidden = !opened; if (!$("lobjoke").textContent) quip();
      $("who").innerHTML = ps.length ? ps.map(p => { const t = (app.mem.totals || {})["n" + p.name.toLowerCase()]; return `<span>${esc(p.name)}${t && t.wins ? `<small>${wins(t.wins)}</small>` : ""}</span>`; }).join("") : "<em>Nobody yet. Somebody go find Grandpa's glasses.</em>";
      $("meform").hidden = r.mode === "big"; $("mename").hidden = !!r.me; if (!$("mename").value && app.mem.name) $("mename").value = app.mem.name;
      $("mebtn").textContent = r.me ? "Sit this one out" : "I'm playing too";
      $("race").disabled = !ps.length; $("race").textContent = ps.length > 1 ? `Start with ${ps.length} players` : "Start";
    } else if (r.phase === "play") {
      app.show("track");
      const left = ps.filter(p => !p.over);
      const q = myRound(); $("tracknote").hidden = r.mode === "big";
      $("trackh").textContent = q ? `You got ${q.res.filter(x => x === 1).length} of ${r.keys.length}. Keep a straight face.` : left.length === 1 && ps.length > 1 ? `Everybody's waiting on ${left[0].name}.` : "And they're off!";
      lanes($("lanes"), ps, p => `<div class="lane ${p.over ? "fin" : ""}"><b>${esc(p.name)}</b><div><i style="width:${p.done / r.keys.length * 100}%"></i></div><span>${p.over ? "Done!" : p.done + " of " + r.keys.length}</span></div>`);
    } else board(ps, r.keys.length, r.me ? ME : null, true, totals());
  }
  const lanes = (el, ps, f, two = 5, three = 12) => { const c = ps.length > three ? 3 : ps.length > two ? 2 : 1; el.className = c > 1 ? "c" + c : ""; el.style.setProperty("--rows", Math.ceil(ps.length / c) || 1); el.innerHTML = ps.map(f).join(""); };

  function board(list, n, mine, host, all) {
    const ps = rank(list), { esc } = app, [a, b] = ps, last = ps[ps.length - 1];
    app.paint("mix"); app.show("board");
    $("winner").textContent = a ? `${a.name} wins!` : "Nobody finished.";
    $("brag").textContent = !a ? "" : b && a.score === b.score ? `Tied with ${b.name}, but ${a.name} was faster.` : ps.length > 2 ? `Bragging rights till next Christmas. ${last.name} has dish duty.` : "Bragging rights till next Christmas.";
    lanes($("ranks"), ps, (p, i) => `<div class="rk ${i ? "" : "first"} ${p.id === mine ? "me" : ""}"><em>${i + 1}</em><b>${esc(p.name)}</b><span>${p.score}<i> of ${n}</i></span></div>`, 6, 16);
    const my = (ps.find(p => p.id === mine) || {}).name;
    lanes($("totals"), all, totalRow(all, my), 6, 16);
    $("hostbtns").hidden = !host; $("phonenote").hidden = $("boardleave").hidden = host;
  }

  function close() {
    onStage = false; if (!room()) return;
    conns.forEach(c => { try { c.send({ phase: "closed" }); } catch (e) {} });
    const p = peer; peer = null; opened = false; conns.clear(); app.mem.room = null; app.save();
    if (p) setTimeout(() => p.destroy(), 400);
  }

  // ================= phone side =================
  const TAB = "famtrivia-tab", tab = Math.random().toString(36).slice(2);
  let moved = false;                        // true once this player is on some other page. This one goes quiet.
  let conn = null, last = 0, got = null, lost = false, dialed = 0, shown = "";
  const join = () => app.mem.join;

  // the phone's back button (or a stray swipe) shouldn't knock anybody out of a game
  function pin() { try { if (!(history.state && history.state.stay)) history.pushState({ stay: 1 }, ""); } catch (e) {} }
  // while it's connecting, the button is off so nobody can tap it five times
  function busy(on) { $("joingo").disabled = $("jcode").disabled = $("jname").disabled = on; $("joingo").textContent = on ? "Getting you in..." : "I'm in"; }
  function form(code) {
    busy(false); $("joinform").hidden = false; $("same").hidden = true;
    app.paint("mix"); app.show("join"); $("jcode").value = code || ""; $("jname").value = app.mem.name || ""; $("jmsg").textContent = "";
    $(code ? "jname" : "jcode").focus({ preventScroll: true });
  }
  function submit(e) {
    e.preventDefault(); if ($("joingo").disabled) return;
    const code = $("jcode").value.replace(/\D/g, ""), name = $("jname").value.trim().slice(0, 12);
    if (code.length !== 4) return void ($("jmsg").textContent = "The code is 4 numbers. Ask whoever started the game.");
    if (!name) return void ($("jmsg").textContent = "We need a name so we know who to make fun of.");
    const m = app.mem; m.name = name; m.round = null;
    m.join = { code, name, pid: m.pid = m.pid || Math.random().toString(36).slice(2) + Date.now().toString(36), t: Date.now(), ok: false };
    app.save(); busy(true); $("jmsg").textContent = "Just wait. Don't tap anything. This takes a few seconds."; enter();
  }
  // that name is already in the game
  function taken(d) {
    stop(); const name = String(d.name).slice(0, 18);
    if (d.host) return fail(`${name} is the one running the game. Pick a different name.`);
    form(join().code); $("joinform").hidden = true; $("same").hidden = false; $("sameh").textContent = `${name} is already in the game.`;
  }
  function claim(yes) {
    if (!join()) return form("");
    if (!yes) { fail("Then add your last initial so we can tell you two apart."); return $("jname").focus(); }
    join().claim = true; app.save(); form(join().code); busy(true); $("jmsg").textContent = "Just wait. Putting you back in your spot."; enter();
  }
  // same player, two pages open: only the newest one plays
  function retire() { if (moved || !join()) return; moved = true; stop(); wait(); }
  function takeBack() {
    const KEY = app.KEY;
    try { const m = JSON.parse(localStorage.getItem(KEY)); m.join = m.join || join(); m.join.claim = true; localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) {}
    location.reload();
  }
  const elsewhere = () => { try { return !!join() && timer !== null && localStorage.getItem(TAB) !== tab; } catch (e) { return false; } };
  function enter() { try { localStorage.setItem(TAB, tab); } catch (e) {} pin(); got = null; shown = ""; last = dialed = Date.now(); dial(); clearInterval(timer); timer = setInterval(beat, 2000); stayAwake(); }
  function dial() {
    const j = join(); if (!j) return; dialed = Date.now();
    if (!window.Peer) return fail("Phone mode didn't load. Refresh and try again.");
    if (conn) { try { conn.close(); } catch (e) {} conn = null; }
    const call = () => {
      const c = conn = peer.connect(PRE + j.code, { serialization: "json", reliable: true }); if (!c) return;
      c.on("open", () => { if (c === conn) { say(); if (join()) sendSeen(c, join()); } });
      c.on("data", d => { if (c === conn) take(d); });
      c.on("error", () => {});
    };
    if (peer && !peer.destroyed && peer.open) return call();
    if (peer) { const old = peer; peer = null; old.destroy(); }
    const me = peer = new Peer(options());
    me.on("open", () => { if (me === peer) call(); });
    me.on("error", e => {
      if (me !== peer || !join()) return;
      if (e.type === "peer-unavailable") { if (!join().ok) fail("No game with that code. Check it and try again."); }
      else if (!join().ok && e.type !== "webrtc") fail("Can't connect. Get on the house wifi and try again.");
    });
  }
  function fail(msg) { stop(); app.mem.join = null; app.save(); form($("jcode").value); $("jmsg").textContent = msg; }
  function stop() { clearInterval(timer); timer = null; const p = peer; peer = null; conn = null; if (p) setTimeout(() => p.destroy(), 300); }
  function beat() {
    if (!join() || moved) return;
    if (conn && conn.open) say();
    const quiet = Date.now() - last;
    if (join().ok && conn && !conn.open && Date.now() - dialed > 4000) dial();
    if (!join().ok && quiet > 15000) return fail("Couldn't get in. Get on the house wifi and try again.");
    if (quiet > 7000 && Date.now() - dialed > 7000) dial();
    if (lost !== quiet > 7000) { lost = quiet > 7000; shown = ""; if (got && !$("wait").hidden) wait(); }
  }
  function say() {
    if (room()) return sayHost();
    const j = join(), r = app.mem.round; if (!j || !conn || !conn.open) return;
    const mine = r && r.party ? { gid: r.party, done: r.res.length, score: r.res.filter(x => x === 1).length, ms: r.ms || 0, over: !!r.over } : {};
    conn.send(Object.assign({ pid: j.pid, name: j.name, was: !!j.ok, claim: !!j.claim }, mine));
  }
  function take(d) {
    if (!d || !join() || moved) return;
    if (d.phase === "moved") return retire();
    if (d.phase === "taken") return taken(d);
    if (!["lobby", "play", "end", "closed"].includes(d.phase)) return;
    last = Date.now(); const j = join(), m = app.mem;
    if (!j.ok || j.claim) { j.ok = true; j.claim = false; j.t = last; app.save(); }
    if (d.phase === "closed") { stop(); m.join = m.round = null; app.save(); app.home(); $("joke").textContent = "That's a wrap. Thanks for playing! Now go help with the dishes."; return; }
    got = { phase: d.phase, gid: d.gid, n: clamp(d.n, 0, 240), players: (Array.isArray(d.players) ? d.players : []).slice(0, 24).map(p => ({ id: String(p.id), name: String(p.name).slice(0, 18), score: clamp(p.score, 0, 240), ms: clamp(p.ms, 0, 1e9), over: !!p.over })),
      totals: (Array.isArray(d.totals) ? d.totals : []).slice(0, 40).map(p => ({ name: String(p.name).slice(0, 18), wins: clamp(p.wins, 0, 999), pts: clamp(p.pts, 0, 99999) })) };
    const r = m.round, me = "p" + j.pid;
    if (d.phase === "play" && (!r || r.party !== d.gid) && !(got.players.find(p => p.id === me) || {}).over) {
      const keys = (Array.isArray(d.keys) ? d.keys : []).filter(k => app.ALL[k]);
      if (keys.length && keys.length === got.n) return app.startRound(d.cat in app.CATS ? d.cat : "mix", keys, d.gid);
    }
    if (d.phase === "play" && r && !r.over) return;
    if (d.phase !== "play" && r) { m.round = null; app.save(); }
    const key = JSON.stringify([got, lost]); if (key === shown) return; shown = key;
    if (d.phase === "end") board(got.players, got.n, me, false, got.totals); else wait();
  }
  function wait() {
    const j = join(), r = app.mem.round; app.paint("mix"); app.show("wait");
    const me = "p" + j.pid, others = got ? got.players.filter(p => p.id !== me) : [], mine = got && got.phase === "play" && got.players.find(p => p.id === me && p.over);
    $("here").hidden = !moved; $("waitleave").hidden = moved; $("stayh").textContent = "Don't exit this page!";
    if (moved) {
      $("waith").textContent = `You're already in, ${j.name}.`; $("stayh").textContent = "Close this page";
      $("stayp").textContent = "Your game is open on another page. Go back to that one."; $("waitp").textContent = "Can't find it? No problem.";
      return;
    }
    if (r && r.over || mine) {
      const slow = others.filter(p => !p.over);
      $("waith").textContent = r ? `You got ${r.res.filter(x => x === 1).length} of ${r.keys.length}` : `You got ${mine.score} of ${got.n}`;
      $("stayp").textContent = "Just wait. The winner pops up here by itself.";
      $("waitp").textContent = slow.length ? `Keep a straight face. Still playing: ${names(slow)}.` : "Adding it all up...";
    } else {
      $("waith").textContent = `You're in, ${j.name}!`;
      $("stayp").textContent = "Just wait. The game starts here by itself.";
      $("waitp").textContent = "You're all set. Don't scan or join again." + (others.length ? ` Also here: ${names(others)}.` : "");
    }
    if (lost) $("waitp").textContent = "Lost the signal for a second. Don't touch anything. It's hooking back up by itself.";
  }
  function done() { if (room()) { sayHost(); drawHost(); } else { shown = ""; say(); wait(); } }
  // buttons that end things take two taps
  function twice(b, ask, go) {
    if (b.dataset.sure === "1") { b.dataset.sure = ""; clearTimeout(b.undo); b.textContent = b.was; return go(); }
    b.dataset.sure = "1"; b.was = b.textContent; b.textContent = ask; clearTimeout(b.undo);
    b.undo = setTimeout(() => { if (b.dataset.sure === "1") b.textContent = b.was; b.dataset.sure = ""; }, 3000);
  }
  const leave = b => twice(b, "Tap again to quit", quit);
  function quit() {
    if (room()) { sitOut(); if (!players().length) { onStage = false; app.save(); return app.cats(); } finishIfDone(); app.save(); tell(); return drawHost(); }
    if (conn && conn.open) conn.send({ pid: join().pid, bye: 1 });
    stop(); app.mem.join = app.mem.round = null; app.save(); app.home();
  }

  function setup(a) {
    app = a;
    $("joinform").onsubmit = submit; $("jback").onclick = () => { if (join()) { if (conn && conn.open) conn.send({ pid: join().pid, bye: 1 }); stop(); app.mem.join = null; app.save(); } app.home(); };
    $("sameyes").onclick = () => claim(true); $("sameno").onclick = () => claim(false); $("here").onclick = takeBack;
    addEventListener("popstate", () => { if (room() || join()) pin(); });
    addEventListener("storage", e => { if (e.key === TAB && elsewhere()) retire(); });
    $("race").onclick = () => { const r = room(); r.keys = app.pick(r.cat, r.keys.length); r.phase = "play"; r.t = Date.now(); r.keys.forEach(app.saw); app.save(); tell(); if (r.me) app.startRound(r.cat, r.keys, r.gid); else drawHost(); };
    $("meform").onsubmit = e => {
      e.preventDefault(); const r = room(), name = $("mename").value.trim().slice(0, 12);
      if (r.me) sitOut(); else if (!name) return $("mename").focus(); else { app.mem.name = name; addMe(name); $("mename").blur(); }
      app.save(); tell(); drawHost();
    };
    $("callit").onclick = () => { endRound(); app.save(); tell(); drawHost(); };
    $("rematch").onclick = $("lobback").onclick = () => { onStage = false; app.cats(); };
    $("standback").onclick = () => app.cats();
    $("standclear").onclick = e => { const b = e.currentTarget; if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Sure? Wipe it"; setTimeout(() => { b.dataset.sure = ""; b.textContent = "Clear the wins"; }, 3000); return; } app.mem.totals = {}; app.mem.races = 0; app.save(); if (room()) tell(); standings(); };
    $("samecat").onclick = () => app.begin(room().cat);
    $("alldone").onclick = e => twice(e.currentTarget, "Sure? Tap to end it", app.home);
    $("waitleave").onclick = $("boardleave").onclick = e => leave(e.currentTarget);
    // a host phone that was locked or in another app loses its hookup, so make a fresh one with the same code
    let away = 0;
    document.addEventListener("visibilitychange", () => {
      if (!room()) return; if (document.visibilityState !== "visible") { away = Date.now(); return; }
      if (peer && (peer.disconnected || Date.now() - away > 10000)) { const old = peer; peer = null; conns.clear(); old.destroy(); listen(); if (onStage) drawHost(); }
    });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState !== "visible" || !(room() || join()) || moved) return; if (elsewhere()) return retire(); stayAwake(); if (join()) { beat(); if (!conn || !conn.open) dial(); } });
    addEventListener("hashchange", () => { const c = linkCode(); if (c && !room() && !(join() && join().code === c)) form(c); });
  }
  const linkCode = () => (location.hash.match(/^#(\d{4})$/) || [])[1];
  // after a refresh: get back in the game you were in
  function resume() {
    const m = app.mem, code = linkCode();
    if (m.room && Date.now() - m.room.t < HOURS4) { onStage = true; listen(); stayAwake(); if (playing()) return "round"; drawHost(); return true; }
    m.room = null;
    if (m.join && m.join.ok && Date.now() - m.join.t < HOURS4 && (!code || code === m.join.code)) {
      if (!(m.round && m.round.party && !m.round.over)) { got = null; wait(); }
      const keep = m.round && m.round.party && !m.round.over; enter(); return keep ? "round" : true;
    }
    m.join = null; if (code) { m.round = null; form(code); return true; }
    return false;
  }
  return { setup, twice, standings, open, close, form, resume, leave, done, say: () => say() };
})();
