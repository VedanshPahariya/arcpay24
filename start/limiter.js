import limiter from '@adonisjs/limiter/services/main';
export const apiThrottle = limiter.define('api', (ctx) => {
    if (ctx.request.body().id) {
        return limiter
            .allowRequests(60)
            .every('1 minute')
            .usingKey(`user_recharge_request_${ctx.request.body().id}`);
    }
    return limiter
        .allowRequests(0)
        .every('1 minute');
});
export const apibalThrottle = limiter.define('api', (ctx) => {
    if (ctx.request.body().id) {
        return limiter
            .allowRequests(5)
            .every('1 minute')
            .usingKey(`user_get_balance_${ctx.request.body().id}`);
    }
    return limiter
        .allowRequests(0)
        .every('1 minute');
});
//# sourceMappingURL=limiter.js.map