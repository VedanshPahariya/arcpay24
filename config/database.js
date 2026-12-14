import env from '#start/env';
import { defineConfig } from '@adonisjs/lucid';
const dbConfig = defineConfig({
    connection: 'mysql',
    connections: {
        mysql: {
            client: 'mysql2',
            connection: {
                host: env.get('DB_HOST'),
                port: env.get('DB_PORT'),
                user: env.get('DB_USER'),
                password: env.get('DB_PASSWORD'),
                database: env.get('DB_DATABASE'),
                // Read/write JS Date values as IST (must match the session time_zone below)
                timezone: '+05:30',
            },
            pool: {
                // Force every DB connection's session to IST, so TIMESTAMP columns,
                // NOW() and CURRENT_TIMESTAMP all use Indian time regardless of the
                // MariaDB server's global/system timezone.
                afterCreate: (conn, done) => {
                    conn.query("SET time_zone = '+05:30'", (err) => done(err, conn));
                },
            },
            migrations: {
                naturalSort: true,
                paths: ['database/migrations'],
            },
            healthCheck: true
        },
    },
});
export default dbConfig;
//# sourceMappingURL=database.js.map