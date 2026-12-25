import env from '#start/env';
import { defineConfig } from '@adonisjs/lucid';
import { IST_OFFSET } from '../app/helper/dateHelper.js';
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
                timezone: IST_OFFSET, // how dates are sent and read by the driver
            },
            pool: {
                // Every new connection talks to MySQL in IST, so it doesn't depend on the
                // MySQL server's own time zone.
                afterCreate: (connection, done) => {
                    connection.query(`SET time_zone = '${IST_OFFSET}'`, (error) => done(error, connection));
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