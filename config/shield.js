import { defineConfig } from '@adonisjs/shield';
const shieldConfig = defineConfig({
    csp: {
        enabled: false,
        directives: {
            defaultSrc: [
                '*',
                'data:',
                'blob:',
                'filesystem:',
                'https:',
                'http:',
            ],
            scriptSrc: [
                '*',
                'data:',
                'blob:',
                'filesystem:',
                'https:',
                'http:',
                'unsafe-eval',
            ],
            scriptSrcElem: [
                '*',
                'data:',
                'blob:',
                'filesystem:',
                'https:',
                'http:',
                'unsafe-eval',
            ],
            styleSrc: [
                '*',
                'data:',
                'blob:',
                'filesystem:',
                'https:',
                'http:',
                'unsafe-eval',
            ],
            styleSrcElem: [
                '*',
                'data:',
                'blob:',
                'filesystem:',
                'https:',
                'http:',
            ],
            imgSrc: [
                '*',
                'data:',
                'blob:',
                'filesystem:',
                'https:',
                'http:',
            ],
            connectSrc: [
                '*',
                'data:',
                'blob:',
                'filesystem:',
                'https:',
                'http:',
            ],
            frameSrc: [
                '*',
                'data:',
                'blob:',
                'filesystem:',
                'https:',
                'http:',
            ],
            mediaSrc: [
                '*',
                'data:',
                'blob:',
                'filesystem:',
                'https:',
                'http:',
            ],
            baseUri: [
                '*',
            ],
        },
        reportOnly: true, // You can change this to false to enforce the policy
    },
    csrf: {
        enabled: true,
        // Vendors have no login or CSRF token. This route checks its own secret key instead.
        exceptRoutes: ['/vendor-callback/:key'],
        enableXsrfCookie: true,
        methods: ['POST', 'PUT', 'PATCH', 'DELETE'],
    },
    xFrame: {
        enabled: true,
        action: 'DENY',
    },
    hsts: {
        enabled: true,
        maxAge: '180 days',
    },
    contentTypeSniffing: {
        enabled: true,
    },
});
export default shieldConfig;
//# sourceMappingURL=shield.js.map