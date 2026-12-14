import env from '#start/env';
import { defineConfig, stores } from '@adonisjs/lock';
const lockConfig = defineConfig({
    default: env.get('LOCK_STORE'),
    stores: {
        database: stores.database({
            tableName: 'locks'
        }),
    },
});
export default lockConfig;
//# sourceMappingURL=lock.js.map