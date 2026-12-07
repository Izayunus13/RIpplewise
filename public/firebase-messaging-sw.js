/* FCM service worker. Config arrives as query params on the registration URL (see src/lib/firebase/messaging.ts);
   all values are public web-app config. Keep the version in step with the `firebase` package. */

// Our click handler is registered before the SDK loads so it receives clicks on notifications we show ourselves.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = event.notification.data && event.notification.data.link;
  // Same-origin paths only: never open a URL injected through the payload.
  const target = typeof link === 'string' && link.startsWith('/') && !link.startsWith('//') ? link : '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      const open = wins.find((w) => new URL(w.url).origin === self.location.origin);
      return open ? open.navigate(target).then((w) => (w || open).focus()) : self.clients.openWindow(target);
    }),
  );
});

importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging-compat.js');

const params = new URL(self.location.href).searchParams;
const config = {};
for (const key of ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId']) {
  const value = params.get(key);
  if (value) config[key] = value;
}

if (config.apiKey && config.projectId && config.messagingSenderId && config.appId) {
  firebase.initializeApp(config);
  // Functions send data-only messages ({ title, body, link, tag }) so this worker controls display and clicks.
  firebase.messaging().onBackgroundMessage((payload) => {
    const d = payload.data || {};
    if (!d.title) return;
    return self.registration.showNotification(d.title, {
      body: d.body || '',
      tag: d.tag || undefined,
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-72.png',
      data: { link: d.link || '/' },
    });
  });
}
