"use strict";
export default class RoleCheckMiddleware {
    async handle(ctx, next, role) {
        const user = ctx.auth.getUserOrFail();
        if (user.role !== role) {
            return ctx.response.redirect().toRoute('forbidden-page');
        }
        const output = await next();
        return output;
    }
}
//# sourceMappingURL=role_check_middleware.js.map