// Cambia la versión cuando actualices el código para forzar refresco de caché
const CACHE_NAME = 'consumo-aire-v1';

const ASSETS = [
    './',
    './index.html',
    './styles.css',
    './app.js',
    './manifest.json',
    './icon.svg',
    'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.0/jspdf.plugin.autotable.min.js',
];

// Instalación: precarga los archivos esenciales
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(ASSETS).catch((err) => {
                console.warn('Algunos recursos no se pudieron precargar:', err);
            });
        }).then(() => self.skipWaiting())
    );
});

// Activación: limpia cachés antiguas
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((nombres) => {
            return Promise.all(
                nombres
                    .filter((n) => n !== CACHE_NAME)
                    .map((n) => caches.delete(n))
            );
        }).then(() => self.clients.claim())
    );
});

// Fetch: estrategia "network-first" con fallback a caché
self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;

    event.respondWith(
        fetch(event.request)
            .then((respuesta) => {
                // Si la red responde bien, actualizamos la caché en segundo plano
                if (respuesta && respuesta.status === 200) {
                    const copia = respuesta.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copia));
                }
                return respuesta;
            })
            .catch(() => {
                // Sin conexión: devolvemos lo cacheado si existe
                return caches.match(event.request).then((cached) => {
                    if (cached) return cached;
                    // Si es una navegación, devolvemos el index como fallback
                    if (event.request.mode === 'navigate') {
                        return caches.match('./index.html');
                    }
                    return new Response('Sin conexión y recurso no cacheado', {
                        status: 503,
                        statusText: 'Service Unavailable',
                    });
                });
            })
    );
});
