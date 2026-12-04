/* Notifiche (Firebase Cloud Messaging) — dati PUBBLICI del progetto Firebase del negozio (non sono segreti:
   li vede chiunque apra la pagina). Li prende Claude dalla console Firebase seguendo GUIDA-notifiche.md.
   Finché è null, in ⚙️ Impostazioni la sezione Notifiche dice «Solo dall'icona…» e nessun telefono si iscrive.
   La chiave segreta (account di servizio) NON va qui: sta solo nelle Proprietà script di Apps Script (FCM_CHIAVE). */
self.DP_FIREBASE = null;
/* Esempio di come sarà:
self.DP_FIREBASE = {
  config: { apiKey: 'AIza…', authDomain: 'nome.firebaseapp.com', projectId: 'nome', messagingSenderId: '123…', appId: '1:123…:web:…' },
  vapid: 'B…'   // Cloud Messaging → Certificati push web → coppia di chiavi (la parte pubblica)
};
*/
