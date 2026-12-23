const GHPATH = '/backgammon-html';
const APP_PREFIX = 'bg_pwa_';
const VERSION = 'v18';
const CACHE_NAME = APP_PREFIX + VERSION;

const URLS = [
    `${GHPATH}/`,
`${GHPATH}/index.html`,
`${GHPATH}/style.css`,
`${GHPATH}/effects.css`,
`${GHPATH}/rules.js`,
`${GHPATH}/anim.js`,
`${GHPATH}/ui.js`,
`${GHPATH}/manifest.webmanifest`
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(cache => cache.addAll(URLS))
    );
    self.skipWaiting();
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(keys =>
        Promise.all(
            keys
            .filter(key => key.startsWith(APP_PREFIX) && key !== CACHE_NAME)
            .map(key => caches.delete(key))
        )
        )
    );
    self.clients.claim();
});

self.addEventListener('fetch', event => {
    event.respondWith(
        fetch(event.request)
        .then(response => {
            const clone = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
            return response;
        })
        .catch(() => caches.match(event.request))
    );
});

self.addEventListener('message', event => {
    if (event.data === 'GET_VERSION' && event.ports[0]) {
        event.ports[0].postMessage(VERSION);
    }
});
