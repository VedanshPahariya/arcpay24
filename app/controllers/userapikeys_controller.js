import User from '#models/user';
import { UserIpValidator } from '#validators/ip';
import { CallbackURLValidator } from '#validators/recharge_api';
import { EditSelfValidator } from '#validators/user';
export default class UserapikeysController {
    async viewUserApiToken({ view }) {
        return view.render('pages/apis/api_token_page', {
            title: 'Api Token',
            token: ""
        });
    }
    async getUserToken({ request, auth, view, session, response }) {
        try {
            const { pin, password, token } = request.only(['pin', 'password', 'token']);
            const user = auth.getUserOrFail();
            if (!password || !pin || !token || !user) {
                session.flash('notification', {
                    message: 'Insufficient info provided.',
                    type: 'error'
                });
                return response.redirect().back();
            }
            if (pin === user.pin && password === user.password && user.role === "Api") {
                if (token === "get") {
                    return view.render('pages/apis/api_token_page', {
                        title: 'Api Token',
                        token: user.api_token,
                        uid: user.id
                    });
                }
                else if (token === "regenerate") {
                    let tokens = await User.accessTokens.all(user);
                    const l = tokens.length;
                    if (l > 0) {
                        for (let index = 0; index < l; index++) {
                            if (tokens[index].identifier !== undefined) {
                                await User.accessTokens.delete(user, tokens[index].identifier);
                            }
                        }
                        const token = await User.accessTokens.create(user);
                        user.api_token = token.hash;
                        await user.save();
                        return view.render('pages/apis/api_token_page', {
                            title: 'Api Token',
                            token: user.api_token,
                            uid: user.id
                        });
                    }
                }
            }
            session.flash('notification', {
                message: 'Something went wrong!!',
                type: 'error'
            });
            return response.redirect().back();
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().back();
        }
    }
    async getIPAddress({ auth, session, view, response }) {
        try {
            const user = auth.getUserOrFail();
            if (user) {
                const ip = user.ip;
                return view.render('pages/apis/ip_address_page', {
                    title: 'IP Address',
                    ip: ip
                });
            }
            session.flash('notification', {
                message: 'Something went wrong.',
                type: 'error'
            });
            return response.redirect().back();
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().back();
        }
    }
    async editIpAddress({ auth, session, response, request }) {
        try {
            const user = auth.getUserOrFail();
            const reqData = request.only(['ip', 'pin', 'password']);
            const payload = await UserIpValidator.validate(reqData);
            if (user.pin === payload.pin && user.password === payload.password) {
                user.ip = payload.ip;
                await user.save();
                session.flash('notification', {
                    message: 'IP modified',
                    type: 'success'
                });
                return response.redirect().back();
            }
            session.flash('notification', {
                message: 'Something went wrong!!',
                type: 'error'
            });
            return response.redirect().back();
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().back();
        }
    }
    async getCallback({ auth, view }) {
        const user = auth.getUserOrFail()?.callback_url;
        return view.render('pages/apis/callback_url', {
            title: "Callback URL",
            url: user ? user : ""
        });
    }
    async addCallback({ request, auth, session, response }) {
        try {
            const user = auth.getUserOrFail();
            const reqData = request.only(['pin', 'callback']);
            const payload = await CallbackURLValidator.validate(reqData);
            const pin = payload.pin;
            const callback = payload.callback;
            if (user && user.pin === pin) {
                user.callback_url = callback;
                await user.save();
                session.flash('notification', {
                    message: 'Callback saved',
                    type: 'success'
                });
                return response.redirect().back();
            }
            session.flash('notification', {
                message: 'Some error happened',
                type: 'error'
            });
            return response.redirect().back();
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().back();
        }
    }
    async viewEditSelf({ auth, view }) {
        const user = auth.getUserOrFail();
        return view.render('pages/apis/edit_self', {
            title: 'Edit Profile',
            user: {
                name: user.name,
                pincode: user.pincode,
                outlet: user.outlet,
                gstnumber: user.gstnumber,
            }
        });
    }
    async edit_self({ request, auth, session, response }) {
        try {
            const user = auth.getUserOrFail();
            const reqData = request.only(['current_password', 'current_pin', 'name', 'pincode', 'outlet', 'gstnumber', 'password', 'pin']);
            const payload = await EditSelfValidator.validate(reqData);
            if (payload.current_password !== user.password || payload.current_pin !== user.pin) {
                session.flash('notification', {
                    message: 'Invalid current password or PIN.',
                    type: 'error'
                });
                return response.redirect().back();
            }
            if (payload.name) user.name = payload.name;
            if (payload.pincode) user.pincode = payload.pincode;
            if (payload.outlet) user.outlet = payload.outlet;
            if (payload.gstnumber) user.gstnumber = payload.gstnumber;
            if (payload.password) user.password = payload.password;
            if (payload.pin) user.pin = payload.pin;
            await user.save();
            session.flash('notification', {
                message: 'Profile updated successfully.',
                type: 'success'
            });
            return response.redirect().back();
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().back();
        }
    }
}
//# sourceMappingURL=userapikeys_controller.js.map