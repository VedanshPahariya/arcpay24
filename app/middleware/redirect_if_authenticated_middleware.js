"use strict";
export default class RedirectIfAuthenticatedMiddleware {
    async handle(ctx, next) {
        const loggedIn = await ctx.auth.check();
        if (loggedIn) {
            const user = ctx.auth.user;
            if (user?.role === 'Admin') {
                return ctx.response.redirect().toRoute('admin.dashboard');
            }
        }
        await next();
        return;
    }
}
//# sourceMappingURL=redirect_if_authenticated_middleware.js.map