import { Env } from '@adonisjs/core/env';
export default await Env.create(new URL('../', import.meta.url), {
    NODE_ENV: Env.schema.enum(['development', 'production', 'test']),
    PORT: Env.schema.number(),
    APP_KEY: Env.schema.string(),
    HOST: Env.schema.string({ format: 'host' }),
    LOG_LEVEL: Env.schema.string(),
    SESSION_DRIVER: Env.schema.enum(['cookie', 'memory']),
    DB_HOST: Env.schema.string({ format: 'host' }),
    DB_PORT: Env.schema.number(),
    DB_USER: Env.schema.string(),
    DB_PASSWORD: Env.schema.string.optional(),
    DB_DATABASE: Env.schema.string(),
    LOCK_STORE: Env.schema.enum(['database']),
    LIMITER_STORE: Env.schema.enum(['database', 'memory']),
    // Public address of this app, e.g. https://arcpay24.com. Used in the vendor callback URL shown
    // to the admin. Without it the address in the browser is used.
    APP_URL: Env.schema.string.optional({ format: 'url', tld: false }),
    // Local testing only: allow client callback URLs on 127.0.0.1 / private networks. Ignored in production.
    CALLBACK_ALLOW_PRIVATE: Env.schema.boolean.optional()
});
//# sourceMappingURL=env.js.map