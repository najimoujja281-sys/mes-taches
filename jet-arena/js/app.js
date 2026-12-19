'use strict';
// Jet Arena : menus, salon, commandes tactiles et clavier, réseau local, boucle principale.

const $ = s => document.querySelector(s);
const LS = {
  get(k, d) { try { const v = localStorage.getItem('ja-' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('ja-' + k, JSON.stringify(v)); } catch (e) { /* stockage plein */ } },
};
const APK_URL = 'https://github.com/najimoujja281-sys/mes-taches/releases/download/jet-arena/jet-arena.apk';
const MAX_PLAYERS = 12;
const DT = 1 / 60;

// ------------------------------------------------------------------ langues

const I18N = {
  fr: {
    tagline: 'Combat en jetpack, entre amis sur le même Wi-Fi', yourName: 'Ton pseudo', solo: 'Solo', soloSub: 'contre des robots',
    host: 'Créer une salle', hostSub: 'tes amis te rejoignent', join: 'Rejoindre', joinSub: 'une salle sur le Wi-Fi', settings: 'Réglages',
    back: 'Retour', start: 'Lancer la partie', leave: 'Quitter', mode: 'Mode', ffa: 'Chacun pour soi', tdm: 'Équipes',
    map: 'Carte', m_canyon: 'Canyon', m_station: 'Station', m_islands: 'Îles', bots: 'Robots', level: 'Niveau des robots',
    easy: 'Facile', normal: 'Normal', hard: 'Difficile', time: 'Durée', limit: 'Éliminations pour gagner', none: 'Sans limite', min: 'min',
    players: 'Joueurs', red: 'Rouges', blue: 'Bleus', joinRed: 'Aller chez les rouges', joinBlue: 'Aller chez les bleus',
    waitHost: "En attente de l'hôte…", roomHelp: 'Tes amis se connectent au même Wi-Fi (ou au partage de connexion de ton téléphone), ouvrent Jet Arena et appuient sur Rejoindre.',
    roomWeb: "Sans l'appli, dans le navigateur :", keepOpen: "Garde l'appli ouverte pendant la partie.", noAddr: "Pas de Wi-Fi détecté : active le Wi-Fi ou le partage de connexion.",
    searching: 'Recherche des salles sur le Wi-Fi…', noRoom: "Aucune salle pour l'instant. Vérifie que tu es sur le même Wi-Fi que l'hôte.",
    manual: "Adresse de l'hôte", connect: 'Se connecter', connecting: 'Connexion…', closed: 'La salle est fermée.', cantConnect: 'Impossible de rejoindre cette salle.',
    needApp: "Pour créer une salle, il faut l'appli Android (le téléphone sert de serveur).", getApp: "Télécharger l'appli Android",
    webJoin: "Dans le navigateur, ouvre l'adresse affichée par l'hôte (par exemple http://192.168.1.10:8080), ou installe l'appli.",
    joinThis: 'Rejoindre la salle', resume: 'Reprendre', scoreboard: 'Scores', quit: 'Quitter la partie', endNow: 'Terminer la partie',
    winTeam: '{0} gagnent !', winPlayer: '{0} gagne !', draw: 'Égalité !', kills: 'Élim.', deaths: 'Morts', toLobby: 'Retour au salon', again: 'Rejouer',
    waitNext: "L'hôte va relancer une partie…", language: 'Langue', sound: 'Son', on: 'Oui', off: 'Non', quality: 'Graphismes', high: 'Beaux', low: 'Rapides',
    controls: 'Commandes', ctlTouch: 'Tactile : joystick gauche pour bouger (vers le haut = jetpack), joystick droit pour viser et tirer. Boutons : grenade, coup de poing, recharger. Touche l\'arme en haut à droite pour changer.',
    ctlKeys: 'Clavier : A/Q et D pour bouger, W/Z ou Espace pour le jetpack, souris pour viser et tirer, clic droit ou G grenade, F coup de poing, R recharger, X ou molette changer d\'arme, E ramasser, Tab scores.',
    youKilled: 'Tu as éliminé {0}', killedBy: 'Éliminé par {0}', selfKill: 'Oups, tu t\'es éliminé', respawn: 'Retour dans {0}…', getReady: 'Prépare-toi…',
    reloading: 'Rechargement…', noAmmo: 'Plus de munitions', lowAmmo: 'Munitions faibles', take: 'Ramasser',
    w_pistol: 'Pistolet', w_smg: 'Mitraillette', w_rifle: 'Fusil', w_shotgun: 'Pompe', w_sniper: 'Sniper', w_rocket: 'Roquettes',
    rotate: 'Tourne ton téléphone', full: 'La salle est pleine.', version: "Version différente de celle de l'hôte : mettez l'appli à jour.",
    bot: 'robot', you: 'toi', hostTag: 'hôte', joined: '{0} a rejoint', left: '{0} est parti', roomOf: 'Salle de {0}', room: 'Salle',
    hostOnly: "Seul l'hôte change les réglages.", team: 'Équipe', solo2: 'Partie solo', yourTeam: 'Ton équipe', score: 'Score',
  },
  ar: {
    tagline: 'معارك بالجيتباك مع أصحابك على نفس الويفي', yourName: 'اسمك', solo: 'وحدي', soloSub: 'ضد الروبوتات',
    host: 'إنشاء غرفة', hostSub: 'أصحابك يدخلون عندك', join: 'دخول غرفة', joinSub: 'على نفس الويفي', settings: 'الإعدادات',
    back: 'رجوع', start: 'ابدأ اللعب', leave: 'خروج', mode: 'النمط', ffa: 'كل واحد لراسو', tdm: 'فرق',
    map: 'الخريطة', m_canyon: 'الوادي', m_station: 'المحطة', m_islands: 'الجزر', bots: 'الروبوتات', level: 'مستوى الروبوتات',
    easy: 'سهل', normal: 'عادي', hard: 'صعب', time: 'المدة', limit: 'عدد القتلات للفوز', none: 'بلا حد', min: 'د',
    players: 'اللاعبون', red: 'الحمر', blue: 'الزرق', joinRed: 'انضم للحمر', joinBlue: 'انضم للزرق',
    waitHost: 'في انتظار المضيف…', roomHelp: 'أصحابك يتصلون بنفس الويفي (أو بنقطة الاتصال ديال تيليفونك)، يحلّون Jet Arena ويضغطون على دخول غرفة.',
    roomWeb: 'بلا تطبيق، فالمتصفح:', keepOpen: 'خلّي التطبيق مفتوح طول اللعب.', noAddr: 'ما كاينش ويفي: شعّل الويفي أو نقطة الاتصال.',
    searching: 'كنقلبو على الغرف فالويفي…', noRoom: 'حتى غرفة دابا. تأكد أنك على نفس الويفي ديال المضيف.',
    manual: 'عنوان المضيف', connect: 'اتصال', connecting: 'جاري الاتصال…', closed: 'الغرفة تسدّات.', cantConnect: 'ما قدرناش ندخلو لهاد الغرفة.',
    needApp: 'باش تنشئ غرفة خاصك تطبيق أندرويد (التيليفون كيولي هو السيرفر).', getApp: 'تحميل تطبيق أندرويد',
    webJoin: 'فالمتصفح، حلّ العنوان اللي كيبان عند المضيف (مثلا http://192.168.1.10:8080)، ولا نزّل التطبيق.',
    joinThis: 'دخول الغرفة', resume: 'كمّل', scoreboard: 'النتائج', quit: 'خروج من اللعبة', endNow: 'سالي اللعبة',
    winTeam: '{0} ربحو!', winPlayer: '{0} ربح!', draw: 'تعادل!', kills: 'قتل', deaths: 'موت', toLobby: 'رجوع للغرفة', again: 'عاود',
    waitNext: 'المضيف غادي يعاود يبدا…', language: 'اللغة', sound: 'الصوت', on: 'نعم', off: 'لا', quality: 'الجرافيك', high: 'زوين', low: 'سريع',
    controls: 'التحكم', ctlTouch: 'اللمس: الجويستيك اليسر للحركة (الفوق = جيتباك)، الجويستيك اليمن للتصويب والضرب. الأزرار: قنبلة، بونية، تعمار. ضغط على السلاح الفوق باش تبدلو.',
    ctlKeys: 'الكلافيي: A/Q و D للحركة، W/Z أو Space للجيتباك، الفأرة للتصويب والضرب، كليك يمين أو G قنبلة، F بونية، R تعمار، X أو العجلة تبديل السلاح، E لقط، Tab النتائج.',
    youKilled: 'قتلتي {0}', killedBy: 'قتلك {0}', selfKill: 'أوبس، قتلتي راسك', respawn: 'غادي ترجع فـ {0}…', getReady: 'وجد راسك…',
    reloading: 'كيعمّر…', noAmmo: 'سالاو الرصاص', lowAmmo: 'الرصاص قليل', take: 'لقط',
    w_pistol: 'مسدس', w_smg: 'رشاش', w_rifle: 'بندقية', w_shotgun: 'بومب', w_sniper: 'قناص', w_rocket: 'صواريخ',
    rotate: 'دوّر التيليفون', full: 'الغرفة عامرة.', version: 'النسخة مختلفة على ديال المضيف: حدّثو التطبيق.',
    bot: 'روبوت', you: 'نتا', hostTag: 'المضيف', joined: '{0} دخل', left: '{0} خرج', roomOf: 'غرفة {0}', room: 'غرفة',
    hostOnly: 'غير المضيف اللي كيبدل الإعدادات.', team: 'الفريق', solo2: 'لعب وحدي', yourTeam: 'فريقك', score: 'النتيجة',
  },
  en: {
    tagline: 'Jetpack battles with friends on the same Wi-Fi', yourName: 'Your name', solo: 'Solo', soloSub: 'against bots',
    host: 'Create a room', hostSub: 'friends join you', join: 'Join', joinSub: 'a room on the Wi-Fi', settings: 'Settings',
    back: 'Back', start: 'Start match', leave: 'Leave', mode: 'Mode', ffa: 'Free for all', tdm: 'Teams',
    map: 'Map', m_canyon: 'Canyon', m_station: 'Station', m_islands: 'Islands', bots: 'Bots', level: 'Bot level',
    easy: 'Easy', normal: 'Normal', hard: 'Hard', time: 'Duration', limit: 'Kills to win', none: 'No limit', min: 'min',
    players: 'Players', red: 'Red', blue: 'Blue', joinRed: 'Join red', joinBlue: 'Join blue',
    waitHost: 'Waiting for the host…', roomHelp: 'Friends connect to the same Wi-Fi (or your phone hotspot), open Jet Arena and tap Join.',
    roomWeb: 'Without the app, in a browser:', keepOpen: 'Keep the app open during the match.', noAddr: 'No Wi-Fi found: turn on Wi-Fi or your hotspot.',
    searching: 'Looking for rooms on the Wi-Fi…', noRoom: 'No room yet. Check you are on the same Wi-Fi as the host.',
    manual: 'Host address', connect: 'Connect', connecting: 'Connecting…', closed: 'The room was closed.', cantConnect: 'Could not join this room.',
    needApp: 'Creating a room needs the Android app (the phone acts as the server).', getApp: 'Download the Android app',
    webJoin: 'In a browser, open the address shown by the host (for example http://192.168.1.10:8080), or install the app.',
    joinThis: 'Join the room', resume: 'Resume', scoreboard: 'Scores', quit: 'Leave match', endNow: 'End match',
    winTeam: '{0} win!', winPlayer: '{0} wins!', draw: 'Draw!', kills: 'Kills', deaths: 'Deaths', toLobby: 'Back to room', again: 'Play again',
    waitNext: 'The host will start another match…', language: 'Language', sound: 'Sound', on: 'On', off: 'Off', quality: 'Graphics', high: 'Nice', low: 'Fast',
    controls: 'Controls', ctlTouch: 'Touch: left stick to move (up = jetpack), right stick to aim and shoot. Buttons: grenade, punch, reload. Tap the weapon at the top right to switch.',
    ctlKeys: 'Keyboard: A and D to move, W or Space for the jetpack, mouse to aim and shoot, right click or G grenade, F punch, R reload, X or wheel to switch, E pick up, Tab scores.',
    youKilled: 'You eliminated {0}', killedBy: 'Eliminated by {0}', selfKill: 'Oops, you got yourself', respawn: 'Back in {0}…', getReady: 'Get ready…',
    reloading: 'Reloading…', noAmmo: 'Out of ammo', lowAmmo: 'Low ammo', take: 'Pick up',
    w_pistol: 'Pistol', w_smg: 'SMG', w_rifle: 'Rifle', w_shotgun: 'Shotgun', w_sniper: 'Sniper', w_rocket: 'Rockets',
    rotate: 'Turn your phone', full: 'The room is full.', version: 'Different version from the host: update the app.',
    bot: 'bot', you: 'you', hostTag: 'host', joined: '{0} joined', left: '{0} left', roomOf: "{0}'s room", room: 'Room',
    hostOnly: 'Only the host changes the settings.', team: 'Team', solo2: 'Solo match', yourTeam: 'Your team', score: 'Score',
  },
};

let LANG = LS.get('lang', null) || (['fr', 'ar', 'en'].includes((navigator.language || 'fr').slice(0, 2)) ? (navigator.language || 'fr').slice(0, 2) : 'fr');

function T(k, ...a) {
  let s = (I18N[LANG] && I18N[LANG][k]) || I18N.fr[k] || k;
  a.forEach((v, i) => { s = s.split('{' + i + '}').join(v); });
  return s;
}

function applyLang() {
  document.documentElement.lang = LANG;
  document.documentElement.dir = LANG === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-t]').forEach(el => { el.textContent = T(el.dataset.t); });
  document.querySelectorAll('[data-ph]').forEach(el => { el.placeholder = T(el.dataset.ph); });
}

// ------------------------------------------------------------------ état général

const CAP = window.Capacitor;
const NATIVE = !!(CAP && CAP.isNativePlatform && CAP.isNativePlatform());
const params = new URLSearchParams(location.search);
// Pour tester l'hébergement dans un navigateur avec le serveur Java lancé à part.
const DEV_HOST = params.get('devhost');
const Lan = NATIVE && CAP.Plugins && CAP.Plugins.Lan ? CAP.Plugins.Lan : DEV_HOST ? {
  startHost: async () => ({port: +(params.get('port') || 8080), key: DEV_HOST, ips: ['127.0.0.1']}),
  updateInfo: async () => {}, stopHost: async () => {}, startDiscovery: async () => {}, stopDiscovery: async () => {}, addListener: () => {},
} : null;

const prefs = Object.assign({sound: true, quality: 'high'}, LS.get('prefs', {}));
let myName = LS.get('name', '') || 'Joueur' + Math.floor(10 + Math.random() * 89);
const lastSet = Object.assign({map: 'canyon', mode: 'tdm', bots: 5, level: 'normal', time: 5, limit: 0}, LS.get('set', {}));

const S = {
  role: null,      // 'solo' | 'host' | 'client'
  screen: 'menu',
  sim: null,       // HostSim (solo / hôte)
  view: null,      // View (tout le monde)
  myId: 0,
  lobby: null,     // {name, set, players: [{id, name, team}], st}
  relay: null,     // WebSocket de l'hôte vers son serveur
  ws: null,        // WebSocket du joueur vers l'hôte
  hostInbox: [],
  room: null,      // infos serveur {port, key, ips}
  webRoom: null,   // salle de l'hôte quand la page est servie par son téléphone
  rooms: new Map(),
  paused: false,
  endShown: false,
};

// ------------------------------------------------------------------ écrans

function show(id) {
  S.screen = id;
  document.querySelectorAll('.screen').forEach(el => { el.hidden = el.id !== 's-' + id; });
  const inGame = id === 'game';
  $('#ui').classList.toggle('ingame', inGame);
  document.body.classList.toggle('playing', inGame);
  $('#board').hidden = true;
}

function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.h);
  toast.h = setTimeout(() => { t.hidden = true; }, ms);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
}

function cleanName(s) {
  return String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 14) || 'Joueur';
}

// ------------------------------------------------------------------ menu principal

function initMenu() {
  const name = $('#name');
  name.value = myName;
  name.addEventListener('input', () => { myName = cleanName(name.value); LS.set('name', myName); });
  $('#b-solo').onclick = () => { Sfx.init(); openSolo(); };
  $('#b-host').onclick = () => { Sfx.init(); openHost(); };
  $('#b-join').onclick = () => { Sfx.init(); openJoin(); };
  $('#b-settings').onclick = () => { renderSettings(); show('settings'); };
  $('#b-webjoin').onclick = () => { Sfx.init(); connectTo('ws://' + location.host + '/ws'); };
  document.querySelectorAll('[data-back]').forEach(b => { b.onclick = () => { stopSearch(); show('menu'); }; });
  $('#get-app').href = APK_URL;
  $('#get-app2').href = APK_URL;
  // page servie par le téléphone de l'hôte ?
  if (location.protocol === 'http:' && !NATIVE && !DEV_HOST) {
    fetch('/room', {cache: 'no-store'}).then(r => r.ok ? r.json() : null).then(j => {
      if (!j || j.g !== 'jetarena') return;
      S.webRoom = j;
      $('#webroom').hidden = false;
      $('#webroom-name').textContent = (j.info && j.info.name) || T('room');
    }).catch(() => {});
  }
}

// ------------------------------------------------------------------ salon (solo, hôte, invité)

function defaultLobby(role) {
  const set = Object.assign({}, lastSet);
  if (role === 'solo') set.bots = Math.max(1, set.bots);
  return {name: role === 'solo' ? T('solo2') : T('roomOf', myName), set, players: [{id: 0, name: myName, team: 0}], st: 'lobby'};
}

function openSolo() {
  leaveAll();
  S.role = 'solo';
  S.myId = 0;
  S.lobby = defaultLobby('solo');
  renderLobby();
  show('lobby');
}

async function openHost() {
  if (!Lan) { show('needapp'); return; }
  leaveAll();
  S.role = 'host';
  S.myId = 0;
  S.lobby = defaultLobby('host');
  try {
    const r = await Lan.startHost({port: 8080, info: JSON.stringify(roomInfo())});
    S.room = r;
    await connectRelay();
  } catch (e) {
    toast(String((e && e.message) || e));
    S.role = null;
    show('menu');
    return;
  }
  renderLobby();
  show('lobby');
}

function connectRelay() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket('ws://127.0.0.1:' + S.room.port + '/host?k=' + S.room.key);
    let opened = false;
    ws.onopen = () => { opened = true; S.relay = ws; resolve(); };
    ws.onerror = () => { if (!opened) reject(new Error(T('cantConnect'))); };
    ws.onclose = () => {
      if (S.relay === ws) {
        S.relay = null;
        if (S.role === 'host') { toast(T('closed')); leaveAll(); show('menu'); }
      }
    };
    ws.onmessage = e => onRelay(e.data);
  });
}

function roomInfo() {
  const L = S.lobby;
  return {name: L ? L.name : '', n: L ? L.players.length : 1, max: MAX_PLAYERS, mode: L ? L.set.mode : 'tdm', map: L ? L.set.map : 'canyon', st: L ? L.st : 'lobby', v: PROTO};
}

function relaySend(target, msg) {
  if (S.relay && S.relay.readyState === 1) S.relay.send(target + '|' + (typeof msg === 'string' ? msg : JSON.stringify(msg)));
}

// Réseau vu par la partie : id 0 = joueur sur ce téléphone, sinon un joueur distant.
const hostNet = {
  send(id, m) {
    if (id === 0) { if (S.view) S.view.receive(m); } else relaySend(id, m);
  },
  bcast(m, except) {
    if (except !== 0 && S.view) S.view.receive(m);
    if (S.role === 'host' && S.lobby && S.lobby.players.length > 1) relaySend(except > 0 ? '-' + except : '*', m);
  },
};

const localLink = {send: m => S.hostInbox.push([0, m])};

function onRelay(data) {
  const bar = data.indexOf('|');
  if (bar < 0) return;
  const id = +data.slice(0, bar), body = data.slice(bar + 1);
  if (body === '+') return;
  if (body === '-') { playerLeft(id); return; }
  let m;
  try { m = JSON.parse(body); } catch (e) { return; }
  if (m.t === 'hi') { playerJoined(id, m); return; }
  if (m.t === 'team') {
    const p = S.lobby.players.find(q => q.id === id);
    if (p && S.lobby.st === 'lobby' && (m.team === 0 || m.team === 1)) { p.team = m.team; lobbyChanged(); }
    return;
  }
  if (S.sim) S.hostInbox.push([id, m]);
}

function playerJoined(id, m) {
  const L = S.lobby;
  if (m.v !== PROTO) { relaySend('x' + id, {t: 'bye', why: 'version'}); return; }
  if (L.players.length >= MAX_PLAYERS) { relaySend('x' + id, {t: 'bye', why: 'full'}); return; }
  const n0 = L.players.filter(p => p.team === 0).length, n1 = L.players.length - n0;
  const p = {id, name: cleanName(m.name), team: n0 <= n1 ? 0 : 1};
  L.players.push(p);
  relaySend(id, {t: 'welcome', id});
  toast(T('joined', p.name));
  Sfx.play('pick', 0.6);
  lobbyChanged();
  if (S.sim && S.sim.state === 'play') S.sim.join({id, name: p.name, team: p.team, color: colorFor(L.players.indexOf(p)), kind: 'remote'});
}

function playerLeft(id) {
  const L = S.lobby;
  if (!L) return;
  const i = L.players.findIndex(p => p.id === id);
  if (i < 0) return;
  toast(T('left', L.players[i].name));
  L.players.splice(i, 1);
  if (S.sim) S.sim.removePawn(id);
  lobbyChanged();
}

function colorFor(i) {
  return FFA_COLORS[i % FFA_COLORS.length];
}

function lobbyChanged() {
  if (S.role === 'host') {
    relaySend('*', {t: 'room', ...S.lobby, v: PROTO});
    if (Lan) Lan.updateInfo({info: JSON.stringify(roomInfo())}).catch(() => {});
  }
  if (S.screen === 'lobby') renderLobby();
}

function setSetting(k, v) {
  if (S.role === 'client') return;
  S.lobby.set[k] = v;
  Object.assign(lastSet, S.lobby.set);
  LS.set('set', lastSet);
  Sfx.play('click');
  lobbyChanged();
}

function seg(key, options, cur, labeler) {
  return '<div class="seg" data-key="' + key + '">' + options.map(o => '<button class="' + (o === cur ? 'on' : '') + '" data-v="' + o + '">' + esc(labeler(o)) + '</button>').join('') + '</div>';
}

function renderLobby() {
  const L = S.lobby, set = L.set, ro = S.role === 'client';
  $('#lobby-title').textContent = L.name;
  const st = $('#lobby-set');
  st.classList.toggle('ro', ro);
  let h = '';
  h += '<label>' + T('mode') + '</label>' + seg('mode', ['ffa', 'tdm'], set.mode, T);
  h += '<label>' + T('map') + '</label><div class="maps">' + MAP_IDS.map(m => '<button class="mapc ' + (m === set.map ? 'on' : '') + '" data-map="' + m + '"><canvas width="144" height="60" data-prev="' + m + '"></canvas><span>' + T('m_' + m) + '</span></button>').join('') + '</div>';
  h += '<label>' + T('bots') + '</label><div class="step"><button data-bots="-1">−</button><b>' + set.bots + '</b><button data-bots="1">+</button></div>';
  h += '<label>' + T('level') + '</label>' + seg('level', ['easy', 'normal', 'hard'], set.level, T);
  h += '<label>' + T('time') + '</label>' + seg('time', [3, 5, 8, 10], set.time, v => v + ' ' + T('min'));
  h += '<label>' + T('limit') + '</label>' + seg('limit', [0, 10, 20, 30], set.limit, v => v ? String(v) : T('none'));
  if (ro) h += '<p class="note">' + T('hostOnly') + '</p>';
  st.innerHTML = h;
  st.querySelectorAll('.seg button').forEach(b => {
    b.onclick = () => {
      const key = b.parentNode.dataset.key;
      const v = isNaN(+b.dataset.v) ? b.dataset.v : +b.dataset.v;
      setSetting(key, v);
    };
  });
  st.querySelectorAll('[data-map]').forEach(b => { b.onclick = () => setSetting('map', b.dataset.map); });
  st.querySelectorAll('[data-bots]').forEach(b => { b.onclick = () => setSetting('bots', clamp(set.bots + +b.dataset.bots, 0, MAX_PLAYERS - L.players.length)); });
  st.querySelectorAll('canvas[data-prev]').forEach(c => drawMapPreview(c, c.dataset.prev));

  // joueurs
  const pl = $('#lobby-players');
  const row = p => '<li><i style="background:' + (set.mode === 'tdm' ? TEAM_COLORS[p.team] : colorFor(L.players.indexOf(p))) + '"></i>' + esc(p.name) +
    (p.id === S.myId ? ' <em>(' + T('you') + ')</em>' : '') + (p.id === 0 && S.role !== 'solo' ? ' <em>· ' + T('hostTag') + '</em>' : '') + '</li>';
  const botsRow = n => n > 0 ? '<li class="botrow">+ ' + n + ' ' + T('bot') + (n > 1 && LANG !== 'ar' ? 's' : '') + '</li>' : '';
  let ph = '';
  if (set.mode === 'tdm') {
    const split = botSplit(L.players, set.bots);
    for (const team of [0, 1]) {
      const mine = L.players.find(p => p.id === S.myId);
      ph += '<div class="teamcol t' + team + '"><h3>' + T(team ? 'blue' : 'red') + '</h3><ul>' + L.players.filter(p => p.team === team).map(row).join('') + botsRow(split[team]) + '</ul>' +
        (mine && mine.team !== team && L.st === 'lobby' ? '<button class="btn small" data-team="' + team + '">' + T(team ? 'joinBlue' : 'joinRed') + '</button>' : '') + '</div>';
    }
    ph = '<div class="teams">' + ph + '</div>';
  } else {
    ph = '<ul>' + L.players.map(row).join('') + botsRow(set.bots) + '</ul>';
  }
  pl.innerHTML = '<h3>' + T('players') + ' (' + (L.players.length + set.bots) + '/' + MAX_PLAYERS + ')</h3>' + ph;
  pl.querySelectorAll('[data-team]').forEach(b => { b.onclick = () => chooseTeam(+b.dataset.team); });

  // infos de connexion
  const info = $('#lobby-info');
  if (S.role === 'host' && S.room) {
    const ips = (S.room.ips || []).filter(Boolean);
    info.hidden = false;
    info.innerHTML = '<p>' + T('roomHelp') + '</p>' + (ips.length ? '<p>' + T('roomWeb') + ' <b class="addr">http://' + esc(ips[0]) + ':' + S.room.port + '</b></p>' : '<p class="warn">' + T('noAddr') + '</p>') + '<p class="note">' + T('keepOpen') + '</p>';
  } else info.hidden = true;

  const go = $('#lobby-go');
  go.hidden = ro;
  $('#lobby-wait').hidden = !ro;
}

function chooseTeam(team) {
  if (S.role === 'client') { send({t: 'team', team}); return; }
  const me = S.lobby.players.find(p => p.id === S.myId);
  if (me) { me.team = team; lobbyChanged(); }
}

function botSplit(players, bots) {
  const n = [players.filter(p => p.team === 0).length, players.filter(p => p.team === 1).length], add = [0, 0];
  for (let i = 0; i < bots; i++) { const t = n[0] + add[0] <= n[1] + add[1] ? 0 : 1; add[t]++; }
  return add;
}

function drawMapPreview(c, id) {
  const m = new GameMap(id), th = THEMES[m.theme], ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, c.height);
  g.addColorStop(0, th.sky[1]); g.addColorStop(1, th.sky[2]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, c.width, c.height);
  const sx = c.width / m.w, sy = c.height / m.h;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const t = m.t[y * m.w + x];
    if (!t) continue;
    ctx.fillStyle = t === 2 ? th.metal : !m.solid(x, y - 1) ? th.cap : th.rock;
    ctx.fillRect(x * sx, y * sy, sx + 0.5, sy + 0.5);
  }
}

$('#lobby-go').onclick = () => { Sfx.init(); startMatch(); };
$('#lobby-leave').onclick = () => { leaveAll(); show('menu'); };

// ------------------------------------------------------------------ partie

function makeRoster() {
  const L = S.lobby, set = L.set, out = [];
  L.players.forEach((p, i) => out.push({id: p.id, name: p.name, team: p.team, color: colorFor(i), kind: p.id === S.myId ? 'local' : 'remote'}));
  const total = Math.min(set.bots, MAX_PLAYERS - L.players.length);
  const split = botSplit(L.players, total);
  const names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
  let n = 0;
  for (const team of [0, 1]) for (let i = 0; i < (set.mode === 'tdm' ? split[team] : (team === 0 ? total : 0)); i++) {
    out.push({id: ROBOT_ID + n, name: names[n % names.length], team, color: colorFor(L.players.length + n), kind: 'bot'});
    n++;
  }
  return out;
}

function startMatch() {
  const L = S.lobby, set = L.set;
  S.hostInbox = [];
  S.sim = new HostSim({map: set.map, mode: set.mode, time: set.time * 60, limit: set.limit, level: set.level, players: makeRoster()}, hostNet);
  const start = S.sim.startMsg();
  S.view = new View(start, S.myId, localLink, {local: true});
  L.st = 'play';
  if (S.role === 'host') {
    relaySend('*', {t: 'room', ...L, v: PROTO});
    relaySend('*', start);
    if (Lan) Lan.updateInfo({info: JSON.stringify(roomInfo())}).catch(() => {});
  }
  enterGame();
}

function enterGame() {
  S.paused = false;
  S.endShown = false;
  show('game');
  goFullscreen();
}

function goFullscreen() {
  if (NATIVE) return;
  const el = document.documentElement;
  try {
    if (!document.fullscreenElement && el.requestFullscreen && matchMedia('(pointer: coarse)').matches) {
      el.requestFullscreen({navigationUI: 'hide'}).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {});
    }
  } catch (e) { /* pas de plein écran */ }
}

function backToLobby() {
  S.sim = null;
  S.view = null;
  S.lobby.st = 'lobby';
  lobbyChanged();
  renderLobby();
  show('lobby');
}

function leaveAll() {
  stopSearch();
  if (S.ws) { const w = S.ws; S.ws = null; try { w.close(); } catch (e) { /* déjà fermé */ } }
  if (S.relay) { const r = S.relay; S.relay = null; try { r.close(); } catch (e) { /* déjà fermé */ } }
  if (S.role === 'host' && Lan) Lan.stopHost().catch(() => {});
  S.sim = null; S.view = null; S.role = null; S.lobby = null; S.room = null; S.paused = false;
  Sfx.jet(0);
}

// ------------------------------------------------------------------ rejoindre

let discListener = false;

async function openJoin() {
  leaveAll();
  show('join');
  const box = $('#rooms');
  S.rooms.clear();
  const native = NATIVE && Lan;
  $('#join-web').hidden = !!native;
  $('#join-search').hidden = !native;
  const ip = $('#ip');
  ip.value = LS.get('lastip', '');
  box.innerHTML = native ? '<p class="note">' + T('searching') + '</p>' : '';
  if (!native) return;
  if (!discListener) {
    discListener = true;
    Lan.addListener('room', r => {
      if (!r || !r.data || r.data.g !== 'jetarena') return;
      S.rooms.set(r.ip, {ip: r.ip, port: r.data.port, info: r.data.info || {}, seen: Date.now()});
      renderRooms();
    });
  }
  try { await Lan.startDiscovery(); } catch (e) { box.innerHTML = '<p class="warn">' + esc(String((e && e.message) || e)) + '</p>'; }
  clearInterval(openJoin.timer);
  openJoin.timer = setInterval(() => {
    if (S.screen !== 'join') { clearInterval(openJoin.timer); return; }
    for (const [k, r] of S.rooms) if (Date.now() - r.seen > 5000) S.rooms.delete(k);
    renderRooms();
  }, 2000);
}

function renderRooms() {
  const box = $('#rooms');
  if (!S.rooms.size) { box.innerHTML = '<p class="note">' + T('noRoom') + '</p>'; return; }
  box.innerHTML = [...S.rooms.values()].map(r => '<button class="room" data-ip="' + esc(r.ip) + '" data-port="' + (r.port | 0) + '"><b>' + esc(r.info.name || T('room')) + '</b><span>' +
    T(r.info.mode === 'ffa' ? 'ffa' : 'tdm') + ' · ' + T('m_' + (MAPS[r.info.map] ? r.info.map : 'canyon')) + ' · ' + (r.info.n | 0) + '/' + (r.info.max | 0) + '</span><small>' + esc(r.ip) + '</small></button>').join('');
  box.querySelectorAll('.room').forEach(b => { b.onclick = () => connectTo('ws://' + b.dataset.ip + ':' + b.dataset.port + '/ws'); });
}

function stopSearch() {
  if (NATIVE && Lan) Lan.stopDiscovery().catch(() => {});
  clearInterval(openJoin.timer);
}

$('#ip-go').onclick = () => {
  let v = $('#ip').value.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!v) return;
  LS.set('lastip', v);
  if (!/:\d+$/.test(v)) v += ':8080';
  connectTo('ws://' + v + '/ws');
};

function connectTo(url) {
  stopSearch();
  leaveAll();
  S.role = 'client';
  toast(T('connecting'), 6000);
  let ws;
  try { ws = new WebSocket(url); } catch (e) { toast(T('cantConnect')); S.role = null; return; }
  S.ws = ws;
  let welcomed = false;
  const timer = setTimeout(() => { if (!welcomed && S.ws === ws) { toast(T('cantConnect')); leaveAll(); show(S.webRoom ? 'menu' : 'join'); } }, 7000);
  ws.onopen = () => ws.send(JSON.stringify({t: 'hi', name: myName, v: PROTO}));
  ws.onmessage = e => {
    let m;
    try { m = JSON.parse(e.data); } catch (er) { return; }
    if (m.t === 'welcome') { welcomed = true; clearTimeout(timer); S.myId = m.id; $('#toast').hidden = true; return; }
    onHostMsg(m);
  };
  ws.onclose = () => {
    clearTimeout(timer);
    if (S.ws !== ws) return;
    S.ws = null;
    if (S.byeWhy) { toast(T(S.byeWhy === 'version' ? 'version' : 'full'), 4000); S.byeWhy = null; }
    else toast(welcomed ? T('closed') : T('cantConnect'), 3500);
    S.role = null; S.view = null; S.lobby = null;
    show('menu');
  };
}

function send(m) {
  if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify(m));
}

const wsLink = {send};

function onHostMsg(m) {
  switch (m.t) {
    case 'bye':
      S.byeWhy = m.why;
      return;
    case 'room': {
      const prevSt = S.lobby ? S.lobby.st : null;
      S.lobby = {name: m.name, set: m.set, players: m.players, st: m.st};
      if (m.st === 'lobby' && (S.screen !== 'lobby' || prevSt === 'play')) { S.view = null; renderLobby(); show('lobby'); }
      else if (S.screen === 'lobby') renderLobby();
      return;
    }
    case 'start':
      S.view = new View(m, S.myId, wsLink, {local: false});
      enterGame();
      return;
    default:
      if (S.view) S.view.receive(m);
  }
}

// ------------------------------------------------------------------ pause, scores, fin

function openPause() {
  if (S.screen !== 'game') return;
  if (S.role === 'solo') S.paused = true;
  $('#p-end').hidden = S.role === 'client';
  $('#pause').hidden = false;
}

$('#p-resume').onclick = () => { $('#pause').hidden = true; S.paused = false; };
$('#p-board').onclick = () => { $('#pause').hidden = true; S.paused = false; toggleBoard(true); };
$('#p-end').onclick = () => { $('#pause').hidden = true; S.paused = false; if (S.sim) S.sim.end(); };
$('#p-quit').onclick = () => { $('#pause').hidden = true; leaveAll(); show('menu'); };

function boardHtml(view, rankIds) {
  const ents = [...view.ents.values()];
  const sorted = rankIds ? rankIds.map(id => view.ents.get(id)).filter(Boolean) : ents.sort((a, b) => b.k - a.k || a.d - b.d);
  const row = e => '<tr class="' + (e.id === view.myId ? 'me' : '') + '"><td><i style="background:' + view.colorOf(e.id) + '"></i>' + esc(e.name) + (e.bot ? ' <em>' + T('bot') + '</em>' : '') + '</td><td>' + e.k + '</td><td>' + e.d + '</td></tr>';
  const head = '<tr><th></th><th>' + T('kills') + '</th><th>' + T('deaths') + '</th></tr>';
  if (view.tdm) {
    return [0, 1].map(t => '<div class="bt t' + t + '"><h3>' + T(t ? 'blue' : 'red') + ' <b>' + view.teamScore[t] + '</b></h3><table>' + head + sorted.filter(e => e.team === t).map(row).join('') + '</table></div>').join('');
  }
  return '<table>' + head + sorted.map(row).join('') + '</table>';
}

function toggleBoard(on) {
  const b = $('#board');
  if (!S.view || S.screen !== 'game') { b.hidden = true; return; }
  if (on === undefined) on = b.hidden;
  b.hidden = !on;
  if (on) b.innerHTML = '<div class="panel">' + boardHtml(S.view) + '</div>';
}

$('#board').onclick = () => toggleBoard(false);

function showEnd(m) {
  const v = S.view;
  let title;
  if (v.tdm) title = m.win < 0 ? T('draw') : T('winTeam', T(m.win ? 'blue' : 'red'));
  else title = m.win >= 0 ? T('winPlayer', v.name(m.win)) : T('draw');
  $('#end-title').textContent = title;
  $('#end-title').style.color = v.tdm && m.win >= 0 ? TEAM_COLORS[m.win] : '#ffd35c';
  $('#end-board').innerHTML = boardHtml(v, m.rank.map(r => r[0]));
  const host = S.role !== 'client';
  $('#end-again').hidden = !host;
  $('#end-lobby').hidden = !host;
  $('#end-wait').hidden = host;
  $('#endbox').hidden = false;
}

$('#end-again').onclick = () => { $('#endbox').hidden = true; startMatch(); };
$('#end-lobby').onclick = () => { $('#endbox').hidden = true; backToLobby(); };
$('#end-quit').onclick = () => { $('#endbox').hidden = true; leaveAll(); show('menu'); };

// ------------------------------------------------------------------ réglages

function renderSettings() {
  const box = $('#set-box');
  box.innerHTML = '<label>' + T('language') + '</label>' + seg('lang', ['fr', 'ar', 'en'], LANG, v => ({fr: 'Français', ar: 'العربية', en: 'English'})[v]) +
    '<label>' + T('sound') + '</label>' + seg('sound', ['on', 'off'], prefs.sound ? 'on' : 'off', T) +
    '<label>' + T('quality') + '</label>' + seg('quality', ['high', 'low'], prefs.quality, T) +
    '<label>' + T('controls') + '</label><p class="note">' + T('ctlTouch') + '</p><p class="note">' + T('ctlKeys') + '</p>';
  box.querySelectorAll('.seg button').forEach(b => {
    b.onclick = () => {
      const k = b.parentNode.dataset.key, v = b.dataset.v;
      if (k === 'lang') { LANG = v; LS.set('lang', v); applyLang(); }
      if (k === 'sound') { prefs.sound = v === 'on'; Sfx.on = prefs.sound; Sfx.init(); }
      if (k === 'quality') { prefs.quality = v; resize(); }
      LS.set('prefs', prefs);
      Sfx.play('click');
      renderSettings();
    };
  });
}

// ------------------------------------------------------------------ commandes

const cv = $('#cv');
const ctx = cv.getContext('2d');
let W = 0, H = 0, DPR = 1;

function resize() {
  W = window.innerWidth; H = window.innerHeight;
  DPR = Math.min(window.devicePixelRatio || 1, prefs.quality === 'low' ? 1 : 2);
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
}
window.addEventListener('resize', resize);

const input = {
  keys: new Set(), mouse: {x: 0, y: 0, down: false, used: false}, touch: false,
  sticks: {move: null, aim: null}, aimAng: 0, fireTouch: false,
  once: {reload: false, swap: false, nade: false, melee: false, take: false},
  btnDown: new Map(),
};

function layout() {
  const s = clamp(Math.min(W, H) / 380, 0.85, 1.35);
  const b = {
    nade: {x: W - 54 * s, y: H - 196 * s, r: 27 * s, icon: 'nade'},
    melee: {x: W - 124 * s, y: H - 226 * s, r: 25 * s, icon: 'fist'},
    reload: {x: W - 190 * s, y: H - 198 * s, r: 21 * s, icon: 'reload'},
    take: {x: W - 260 * s, y: H - 140 * s, r: 27 * s, icon: 'hand'},
    board: {x: W / 2 - 120, y: 27, r: 17, icon: 'board'},
    pause: {x: W / 2 + 120, y: 27, r: 17, icon: 'menu'},
  };
  return {s, R: 58 * s, b, swap: {x: W - 162, y: 8, w: 152, h: 52}, homeL: {x: 105 * s, y: H - 95 * s}, homeR: {x: W - 120 * s, y: H - 95 * s}};
}

function hitButton(x, y) {
  const L = layout();
  const info = S.view ? S.view.hudInfo() : {};
  for (const [k, b] of Object.entries(L.b)) {
    if (k === 'take' && !info.take) continue;
    if (Math.hypot(x - b.x, y - b.y) < b.r + 8) return k;
  }
  if (x > L.swap.x && x < L.swap.x + L.swap.w && y > L.swap.y && y < L.swap.y + L.swap.h) return 'swap';
  return null;
}

function pressButton(k) {
  if (k === 'pause') openPause();
  else if (k === 'board') toggleBoard();
  else input.once[k] = true;
}

cv.addEventListener('touchstart', e => {
  e.preventDefault();
  Sfx.init();
  input.touch = true;
  if (S.screen !== 'game') return;
  const L = layout();
  for (const t of e.changedTouches) {
    const x = t.clientX, y = t.clientY;
    const btn = hitButton(x, y);
    if (btn) { input.btnDown.set(t.identifier, btn); pressButton(btn); continue; }
    if (x < W * 0.45 && !input.sticks.move) input.sticks.move = {id: t.identifier, ox: x, oy: y, x, y};
    else if (x >= W * 0.45 && !input.sticks.aim) input.sticks.aim = {id: t.identifier, ox: x, oy: y, x, y};
    void L;
  }
}, {passive: false});

cv.addEventListener('touchmove', e => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    for (const k of ['move', 'aim']) {
      const st = input.sticks[k];
      if (st && st.id === t.identifier) { st.x = t.clientX; st.y = t.clientY; }
    }
  }
}, {passive: false});

const touchEnd = e => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    input.btnDown.delete(t.identifier);
    for (const k of ['move', 'aim']) if (input.sticks[k] && input.sticks[k].id === t.identifier) input.sticks[k] = null;
  }
};
cv.addEventListener('touchend', touchEnd, {passive: false});
cv.addEventListener('touchcancel', touchEnd, {passive: false});

const KEYMAP = {KeyR: 'reload', KeyX: 'swap', Digit1: 'swap', Digit2: 'swap', KeyG: 'nade', KeyF: 'melee', KeyV: 'melee', KeyE: 'take'};
window.addEventListener('keydown', e => {
  if (e.target && (e.target.tagName === 'INPUT')) return;
  if (S.screen !== 'game') return;
  if (e.code === 'Tab') { e.preventDefault(); toggleBoard(true); return; }
  if (e.code === 'Escape') { if (!$('#pause').hidden) { $('#pause').hidden = true; S.paused = false; } else openPause(); return; }
  if (KEYMAP[e.code] && !e.repeat) input.once[KEYMAP[e.code]] = true;
  input.keys.add(e.code);
  if (e.code === 'Space') e.preventDefault();
});
window.addEventListener('keyup', e => {
  input.keys.delete(e.code);
  if (e.code === 'Tab') toggleBoard(false);
});
window.addEventListener('blur', () => { input.keys.clear(); input.mouse.down = false; });
cv.addEventListener('mousemove', e => { input.mouse.x = e.clientX; input.mouse.y = e.clientY; input.mouse.used = true; });
cv.addEventListener('mousedown', e => {
  Sfx.init();
  if (S.screen !== 'game') return;
  input.mouse.used = true;
  const btn = hitButton(e.clientX, e.clientY);
  if (btn && (btn === 'pause' || btn === 'board' || btn === 'swap')) { pressButton(btn); return; }
  if (e.button === 2) input.once.nade = true; else input.mouse.down = true;
});
window.addEventListener('mouseup', () => { input.mouse.down = false; });
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => { if (S.screen === 'game') { e.preventDefault(); input.once.swap = true; } }, {passive: false});

function sampleInput() {
  const k = input.keys, L = layout(), me = S.view && S.view.me;
  let mx = 0, jet = false, fire = false;
  let aim = input.aimAng;
  if (k.has('KeyA') || k.has('KeyQ') || k.has('ArrowLeft')) mx -= 1;
  if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
  if (k.has('KeyW') || k.has('KeyZ') || k.has('Space') || k.has('ArrowUp')) jet = true;
  const mv = input.sticks.move;
  if (mv) {
    const dx = mv.x - mv.ox, dy = mv.y - mv.oy, d = Math.hypot(dx, dy);
    if (d > L.R) { mv.ox = mv.x - dx / d * L.R; mv.oy = mv.y - dy / d * L.R; }
    const nx = (mv.x - mv.ox) / L.R, ny = (mv.y - mv.oy) / L.R;
    if (Math.abs(nx) > 0.18) mx = clamp(nx * 1.25, -1, 1);
    if (ny < -0.38) jet = true;
  }
  const am = input.sticks.aim;
  if (am) {
    const dx = am.x - am.ox, dy = am.y - am.oy, d = Math.hypot(dx, dy);
    if (d > L.R * 1.15) { am.ox = am.x - dx / d * L.R * 1.15; am.oy = am.y - dy / d * L.R * 1.15; }
    if (d > 10 * L.s) aim = Math.atan2(dy, dx);
    if (d > L.R * 0.5) fire = true;
  } else if (input.mouse.used && !input.touch && me && S.view) {
    const c = S.view.cam;
    const px = W / 2 + (me.x - c.x) * c.s, py = H / 2 + (me.y - 7 - c.y) * c.s;
    aim = Math.atan2(input.mouse.y - py, input.mouse.x - px);
    fire = input.mouse.down;
  }
  input.aimAng = aim;
  const o = input.once;
  const r = {mx, jet, aim, fire, reload: o.reload, swap: o.swap, nade: o.nade, melee: o.melee, take: o.take};
  o.reload = o.swap = o.nade = o.melee = o.take = false;
  return r;
}

function drawControls() {
  if (!input.touch || S.screen !== 'game' || !S.view) return;
  const L = layout(), info = S.view.hudInfo();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.direction = 'ltr';
  const stick = (st, home, col) => {
    const ox = st ? st.ox : home.x, oy = st ? st.oy : home.y;
    ctx.globalAlpha = st ? 0.5 : 0.22;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(ox, oy, L.R, 0, 7); ctx.stroke();
    ctx.fillStyle = col;
    const kx = st ? st.x : home.x, ky = st ? st.y : home.y;
    ctx.globalAlpha = st ? 0.7 : 0.3;
    ctx.beginPath(); ctx.arc(kx, ky, L.R * 0.42, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  };
  stick(input.sticks.move, L.homeL, '#ffffff');
  const am = input.sticks.aim;
  const firing = am && Math.hypot(am.x - am.ox, am.y - am.oy) > L.R * 0.5;
  stick(am, L.homeR, firing ? '#ff6b4a' : '#ffffff');
  if (am) {
    ctx.globalAlpha = 0.25; ctx.strokeStyle = '#ff6b4a'; ctx.setLineDash([4, 5]);
    ctx.beginPath(); ctx.arc(am.ox, am.oy, L.R * 0.5, 0, 7); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
  const pressed = new Set(input.btnDown.values());
  for (const [k, b] of Object.entries(L.b)) {
    if (k === 'take' && !info.take) continue;
    if (!info.alive && (k === 'nade' || k === 'melee' || k === 'reload' || k === 'take')) continue;
    ctx.globalAlpha = pressed.has(k) ? 0.75 : (k === 'pause' || k === 'board' ? 0.55 : 0.4);
    ctx.fillStyle = k === 'take' ? '#2d8a4e' : 'rgba(15,18,28,.9)';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.globalAlpha = k === 'nade' && info.nades === 0 ? 0.35 : 1;
    drawIcon(ctx, b.icon, b.x, b.y, b.r * 0.55, '#fff');
    if (k === 'nade') { ctx.fillStyle = '#fff'; ctx.font = '800 ' + Math.round(11 * L.s) + 'px system-ui'; ctx.textAlign = 'center'; ctx.fillText(info.nades, b.x + b.r * 0.62, b.y + b.r * 0.62); }
    if (k === 'take') { ctx.fillStyle = '#fff'; ctx.font = '700 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText(T('take'), b.x, b.y + b.r + 12); }
    ctx.globalAlpha = 1;
  }
}

function drawDesktopButtons() {
  if (input.touch || S.screen !== 'game') return;
  const L = layout();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  for (const k of ['board', 'pause']) {
    const b = L.b[k];
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = 'rgba(15,18,28,.9)';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
    drawIcon(ctx, b.icon, b.x, b.y, b.r * 0.55, '#fff');
  }
}

// ------------------------------------------------------------------ boucle

let last = performance.now(), acc = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const fdt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (S.screen !== 'game' || !S.view) {
    if (S.screen !== 'game') { ctx.setTransform(1, 0, 0, 1, 0, 0); }
    return;
  }
  if (!S.paused) {
    acc += fdt;
    let steps = 0;
    while (acc >= DT && steps < 6) {
      acc -= DT; steps++;
      if (S.sim) {
        for (const [id, m] of S.hostInbox) S.sim.onMsg(id, m);
        S.hostInbox.length = 0;
        S.sim.step(DT);
      }
      if (S.view) S.view.step(DT, sampleInput());
    }
    if (steps === 6) acc = 0;
  }
  const v = S.view;
  if (!v) return;
  v.render(ctx, W, H, DPR, clamp(acc / DT, 0, 1), fdt);
  drawControls();
  drawDesktopButtons();
  if (v.over && !S.endShown) {
    S.endShown = true;
    setTimeout(() => { if (S.view === v) showEnd(v.over); }, 1600);
  }
  if (!$('#board').hidden && Math.floor(now / 500) !== frame.lastBoard) { frame.lastBoard = Math.floor(now / 500); toggleBoard(true); }
}

// Bouton retour d'Android : pause en partie, retour au menu ailleurs, quitter depuis le menu.
document.addEventListener('jetback', () => {
  if (S.screen === 'game') {
    if (!$('#endbox').hidden) return;
    if (!$('#board').hidden) { toggleBoard(false); return; }
    if (!$('#pause').hidden) { $('#pause').hidden = true; S.paused = false; } else openPause();
    return;
  }
  if (S.screen === 'menu') { if (Lan && Lan.exit) Lan.exit().catch(() => {}); return; }
  if (S.screen === 'lobby') leaveAll();
  stopSearch();
  show('menu');
});

// ------------------------------------------------------------------ démarrage

function boot() {
  Sfx.on = prefs.sound;
  applyLang();
  initMenu();
  resize();
  show('menu');
  requestAnimationFrame(frame);
  if (NATIVE) document.body.classList.add('native');
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !NATIVE) navigator.serviceWorker.register('sw.js').catch(() => {});
  document.addEventListener('visibilitychange', () => { if (document.hidden) Sfx.jet(0); });
  if (DEV_HOST && params.get('auto') === 'host') openHost();
  if (params.get('auto') === 'solo') { openSolo(); if (params.get('go')) startMatch(); }
}

boot();
