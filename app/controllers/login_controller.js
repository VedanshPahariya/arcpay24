import User from "#models/user";
export default class LoginController {
    async loginController({ request, response, session, auth }) {
        const { phone, password } = request.only(['phone', 'password']);
        let user;
        if (phone.length === 10) {
            user = await User.findBy('phone', phone);
            if (user) {
                if (user.password === password) {
                    if (user.role === 'Admin') {
                        await auth.use('web').login(user);
                        return response.redirect().toRoute('admin.dashboard');
                    }
                    else if (user.role === 'Api') {
                        await auth.use('web').login(user);
                        return response.redirect().toRoute('api.dashboard');
                    }
                }
            }
        }
        session.flash('notification', {
            type: 'error',
            message: 'Wrong input'
        });
        return response.redirect().toRoute('login.get');
    }
}
//# sourceMappingURL=login_controller.js.map