/* Deter tools · Scanner codici a barre dalla fotocamera (pezzo 2 del PIANO-inventario).
   Uso:  var s = Scanner.apri(contenitore, { onCodice: function (codice, formato) {…}, onErrore: function (msg) {…} });
         s.chiudi();  s.torcia(true|false)  (se il telefono ce l'ha: s.haTorcia)
   Lettura: BarcodeDetector del browser (Chrome Android); dove manca (iPhone, PC) ZXing da zxing.min.js, stessa
   cartella (Apache 2.0, zxing-LICENSE.txt), caricato solo se serve. Formati: EAN-13, EAN-8, UPC-A, UPC-E, Code 128.
   Ogni codice passa il controllo della cifra di controllo; lo stesso codice entro 1,5 s conta una volta sola.
   La fotocamera chiede https (il link GitHub Pages): dentro Apps Script non va. */
(function () {
  var FORMATI = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'];
  var PAUSA_STESSO = 1500;

  /* ---------- cifra di controllo ---------- */
  function cifraOk(s) { // GTIN-8/12/13/14: pesi 3,1,3,1… da destra, escluso l'ultimo numero
    var somma = 0, k = 3;
    for (var i = s.length - 2; i >= 0; i--) { somma += (+s[i]) * k; k = 4 - k; }
    return (10 - somma % 10) % 10 === +s[s.length - 1];
  }
  function upcEaA(e) { // UPC-E (8 cifre) → UPC-A (12), per controllare la cifra
    var d = e.slice(1, 7), x = d[5], m;
    if (x <= '2') m = d[0] + d[1] + x + '0000' + d[2] + d[3] + d[4];
    else if (x === '3') m = d[0] + d[1] + d[2] + '00000' + d[3] + d[4];
    else if (x === '4') m = d[0] + d[1] + d[2] + d[3] + '00000' + d[4];
    else m = d.slice(0, 5) + '0000' + x;
    return e[0] + m + e[7];
  }
  /* Restituisce il codice da salvare ('' = lettura sbagliata). UPC-A diventa EAN-13 con lo 0 davanti (come ean_ nel
     server); UPC-E resta di 8 cifre come stampato. */
  function valida(testo, formato) {
    var s = String(testo || '').trim();
    if (formato === 'code_128') return /^[\x20-\x7e]{3,40}$/.test(s) ? s : '';
    if (!/^\d+$/.test(s)) return '';
    if (formato === 'upc_e') return /^[01]\d{7}$/.test(s) && cifraOk(upcEaA(s)) ? s : '';
    if (s.length === 12 && cifraOk(s)) return '0' + s;
    if ((s.length === 13 || s.length === 8) && cifraOk(s)) return s;
    return '';
  }

  /* ---------- ZXing (solo se manca BarcodeDetector) ---------- */
  var BASE = (document.currentScript && document.currentScript.src || '').replace(/scanner\.js.*$/, ''); // cartella di scanner.js
  var zxPromessa = null;
  function caricaZX() {
    if (window.ZXing) return Promise.resolve(window.ZXing);
    if (!zxPromessa) zxPromessa = new Promise(function (ok, ko) {
      var sc = document.createElement('script');
      sc.src = BASE + 'zxing.min.js';
      sc.onload = function () { ok(window.ZXing); };
      sc.onerror = function () { zxPromessa = null; ko(new Error('Non riesco a caricare il lettore. Controlla la rete.')); };
      document.head.appendChild(sc);
    });
    return zxPromessa;
  }
  function lettoreZX(Z) {
    var r = new Z.MultiFormatReader(), h = new Map();
    h.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A,
      Z.BarcodeFormat.UPC_E, Z.BarcodeFormat.CODE_128]);
    h.set(Z.DecodeHintType.TRY_HARDER, true);
    r.setHints(h);
    return function (tela) {
      try {
        var x = r.decodeWithState(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(tela))));
        return [{ rawValue: x.getText(), format: String(Z.BarcodeFormat[x.getBarcodeFormat()]).toLowerCase() }];
      } catch (e) { return []; }
    };
  }
  /* Sceglie il motore: BarcodeDetector se c'è e sa leggere gli EAN, altrimenti ZXing. ?zxing=1 forza ZXing. */
  var motoreP = null;
  function motore() {
    if (motoreP) return motoreP;
    var forza = /[?&]zxing=1/.test(location.search);
    motoreP = (!forza && 'BarcodeDetector' in window
      ? BarcodeDetector.getSupportedFormats().catch(function () { return []; })
      : Promise.resolve([])
    ).then(function (sup) {
      var f = FORMATI.filter(function (x) { return sup.indexOf(x) >= 0; });
      if (f.indexOf('ean_13') >= 0) {
        var bd = new BarcodeDetector({ formats: f });
        return { nome: 'BarcodeDetector', leggi: function (sorgente) { return bd.detect(sorgente); } };
      }
      return caricaZX().then(function (Z) {
        var l = lettoreZX(Z);
        return { nome: 'ZXing', tela: true, leggi: function (tela) { return Promise.resolve(l(tela)); } };
      });
    });
    motoreP.catch(function () { motoreP = null; });
    return motoreP;
  }

  /* ---------- bip e vibrazione ---------- */
  var audio = null;
  function preparaAudio() { // va chiamato dentro un tocco (iPhone)
    try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); } catch (e) {}
  }
  function bip() {
    try {
      if (audio) {
        var o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
        o.frequency.value = 1760; o.type = 'square'; g.gain.value = .08;
        o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + .08);
      }
      if (navigator.vibrate) navigator.vibrate(40);
    } catch (e) {}
  }

  /* ---------- stile (una volta) ---------- */
  function stile() {
    if (document.getElementById('scn-stile')) return;
    var st = document.createElement('style'); st.id = 'scn-stile';
    st.textContent =
      '.scn{position:relative;overflow:hidden;background:#000;border-radius:var(--r3,16px);aspect-ratio:4/3;max-height:42vh;width:100%}' +
      '.scn video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}' +
      '.scn-mirino{position:absolute;left:8%;right:8%;top:30%;bottom:30%;border:2px solid rgba(255,255,255,.85);border-radius:10px;' +
      'box-shadow:0 0 0 100vmax rgba(0,0,0,.35)}' +
      '.scn-mirino::after{content:"";position:absolute;left:6px;right:6px;top:50%;height:2px;background:#ff3b30;opacity:.8}' +
      '.scn.letto .scn-mirino{border-color:#30d158}' +
      '.scn-msg{position:absolute;left:0;right:0;bottom:0;padding:10px 12px;color:#fff;font-size:.82rem;text-align:center;' +
      'background:linear-gradient(transparent,rgba(0,0,0,.6))}' +
      '.scn-msg:empty{display:none}' +
      '.scn-torcia{position:absolute;top:10px;right:10px;width:40px;height:40px;border:0;border-radius:50%;' +
      'background:rgba(0,0,0,.45);color:#fff;font-size:20px}' +
      '.scn-torcia.acceso{background:#ffd60a;color:#000}';
    document.head.appendChild(st);
  }

  /* ---------- apri la fotocamera ---------- */
  function apri(contenitore, op) {
    op = op || {};
    stile(); preparaAudio();
    var box = document.createElement('div'); box.className = 'scn';
    var video = document.createElement('video');
    video.setAttribute('playsinline', ''); video.muted = true; video.autoplay = true;
    var mirino = document.createElement('div'); mirino.className = 'scn-mirino';
    var msg = document.createElement('div'); msg.className = 'scn-msg'; msg.textContent = 'Apro la fotocamera…';
    var bt = document.createElement('button'); bt.type = 'button'; bt.className = 'scn-torcia'; bt.textContent = '🔦';
    bt.hidden = true; bt.setAttribute('aria-label', 'Torcia');
    box.appendChild(video); box.appendChild(mirino); box.appendChild(msg); box.appendChild(bt);
    contenitore.appendChild(box);

    var flusso = null, chiuso = false, timer = null, mot = null, ultimo = { c: '', t: 0 }, torciaOn = false;
    var tela = document.createElement('canvas'), ctx = tela.getContext('2d', { willReadFrequently: true });
    var s = { haTorcia: false, motore: '', chiudi: chiudi, torcia: torcia };

    function errore(t) { msg.textContent = t; if (op.onErrore) op.onErrore(t); }
    function chiudi() {
      chiuso = true; clearTimeout(timer);
      document.removeEventListener('visibilitychange', visibile);
      if (flusso) flusso.getTracks().forEach(function (t) { t.stop(); });
      flusso = null;
      if (box.parentNode) box.parentNode.removeChild(box);
    }
    function torcia(on) {
      if (!flusso || !s.haTorcia) return;
      torciaOn = on === undefined ? !torciaOn : !!on;
      flusso.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: torciaOn }] }).catch(function () {});
      bt.classList.toggle('acceso', torciaOn);
    }
    bt.onclick = function () { torcia(); };
    function visibile() { if (!document.hidden && video.paused && !chiuso) video.play().catch(function () {}); }

    if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      errore('La fotocamera funziona solo aprendo la app dal suo link (https://…github.io/dp-passaggi).');
      return s;
    }
    Promise.all([
      navigator.mediaDevices.getUserMedia({ audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } }),
      motore()
    ]).then(function (r) {
      flusso = r[0]; mot = r[1]; s.motore = mot.nome;
      if (chiuso) { chiudi(); return; }
      video.srcObject = flusso;
      var traccia = flusso.getVideoTracks()[0], cap = traccia.getCapabilities ? traccia.getCapabilities() : {};
      if (cap.torch) { s.haTorcia = true; bt.hidden = false; }
      if (cap.focusMode && cap.focusMode.indexOf('continuous') >= 0)
        traccia.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(function () {});
      document.addEventListener('visibilitychange', visibile);
      return video.play().then(function () { msg.textContent = ''; giro(); });
    }).catch(function (e) {
      if (chiuso) return;
      var n = e && e.name;
      errore(n === 'NotAllowedError' ? 'Permesso fotocamera negato: consentilo nelle impostazioni del browser e riapri.'
        : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'Non trovo una fotocamera su questo dispositivo.'
        : n === 'NotReadableError' ? 'La fotocamera è usata da un\'altra app: chiudila e riprova.'
        : (e && e.message) || 'Non riesco ad aprire la fotocamera.');
      if (flusso) flusso.getTracks().forEach(function (t) { t.stop(); });
    });

    function giro() {
      if (chiuso) return;
      if (document.hidden || video.readyState < 2) { timer = setTimeout(giro, 300); return; }
      var sorgente = video;
      if (mot.tela) { // ZXing: solo la fascia del mirino, rimpicciolita (più veloce)
        var w = video.videoWidth, h = video.videoHeight, fh = Math.round(h * .5), sc = Math.min(1, 900 / w);
        tela.width = Math.round(w * sc); tela.height = Math.round(fh * sc);
        ctx.drawImage(video, 0, Math.round((h - fh) / 2), w, fh, 0, 0, tela.width, tela.height);
        sorgente = tela;
      }
      mot.leggi(sorgente).then(trovati, function () { return null; }).then(function () {
        if (!chiuso) timer = setTimeout(giro, mot.tela ? 60 : 120);
      });
    }
    function trovati(lista) {
      for (var i = 0; i < (lista || []).length; i++) {
        var c = valida(lista[i].rawValue, lista[i].format);
        if (!c) continue;
        var ora = Date.now();
        if (c === ultimo.c && ora - ultimo.t < PAUSA_STESSO) { ultimo.t = ora; return; } // tenuto fermo: non riconta
        ultimo = { c: c, t: ora };
        bip(); box.classList.add('letto'); setTimeout(function () { box.classList.remove('letto'); }, 250);
        if (op.onCodice) op.onCodice(c, lista[i].format);
        return;
      }
    }
    return s;
  }

  /* Legge un codice da una foto o da una tela (prova senza fotocamera). → Promise di [{codice, formato}] */
  function leggiImmagine(img) {
    return motore().then(function (m) {
      var src = img;
      if (m.tela && !(img instanceof HTMLCanvasElement)) {
        var t = document.createElement('canvas'); t.width = img.naturalWidth || img.width; t.height = img.naturalHeight || img.height;
        t.getContext('2d').drawImage(img, 0, 0); src = t;
      }
      return m.leggi(src).then(function (l) {
        return (l || []).map(function (x) { return { codice: valida(x.rawValue, x.format), formato: x.format, letto: x.rawValue }; });
      });
    });
  }

  window.Scanner = { apri: apri, valida: valida, leggiImmagine: leggiImmagine, motore: motore, preparaAudio: preparaAudio };
})();
