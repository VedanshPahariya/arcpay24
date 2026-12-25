import app from '@adonisjs/core/services/app';
import { applyDeferredCallbacks } from '../app/helper/vendorCallbackHelper.js';
import { sendDueWebhooks } from '../app/helper/webhookHelper.js';

// Runs inside the web app: sends waiting client callbacks and applies vendor callbacks that came
// too early. Several app processes (PM2 cluster) can run it at the same time.
const EVERY_MS = 5000;
const lastError = {};
const run = async (name, job) => {
    try {
        await job();
        lastError[name] = null;
    }
    catch (error) {
        // e.g. the new tables are missing. Say it once, not every 5 seconds.
        if (lastError[name] !== error.message) console.error(`[${name}]`, error.message);
        lastError[name] = error.message;
    }
};
app.ready(() => {
    const timer = setInterval(() => {
        run('vendor-callback', applyDeferredCallbacks);
        run('callback', sendDueWebhooks);
    }, EVERY_MS);
    timer.unref();
    app.terminating(() => clearInterval(timer));
});
