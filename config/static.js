import { defineConfig } from '@adonisjs/static';
const staticServerConfig = defineConfig({
    enabled: true,
    etag: true,
    lastModified: true,
    dotFiles: 'ignore',
    maxAge: '30 mins'
});
export default staticServerConfig;
//# sourceMappingURL=static.js.map