/* Deter Point · Passaggi — su GitHub Pages fa le veci di google.script.run: chiama la web app con fetch,
   senza cookie Google (credentials: 'omit'), così i telefoni con più account non danno errore. */
(function () {
  var URL_APP = 'https://script.google.com/macros/s/AKfycbzALrGPlKAybSthSFqIzsYTN4Yic3v8ZGEa5dRQ88YXkB38xIPJGLVHUexNV_9JKLKK6g/exec';
  function corri(ok, ko) {
    return new Proxy({}, { get: function (_, nome) {
      if (nome === 'withSuccessHandler') return function (f) { return corri(f, ko); };
      if (nome === 'withFailureHandler') return function (f) { return corri(ok, f); };
      if (nome === 'withUserObject') return function () { return corri(ok, ko); };
      return function () {
        var a = Array.prototype.slice.call(arguments);
        fetch(URL_APP, { method: 'POST', credentials: 'omit', redirect: 'follow',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ f: nome, a: a }) })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then(function (r) {
            if (r.errore !== undefined) { if (ko) ko(new Error(r.errore)); }
            else if (ok) ok(r.v);
          })
          .catch(function (e) { if (ko) ko(e); });
      };
    } });
  }
  window.google = { script: { run: corri(null, null) } };
})();
