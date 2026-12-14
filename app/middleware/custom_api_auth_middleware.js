import User from '#models/user';
import { roles } from '../enums/enums.js';
// import db from '@adonisjs/lucid/services/db'



export default class CustomApiAuthMiddleware {
    // async handle({ request, response }, next) {
    //     // const uid = request.input('uid');
    //     const uid = Number(request.input('uid'));
    //     const token = request.input('token');
    //     console.log('Received uid::---', uid);
    //     console.log('Received token::---', token);

        
    //     if (uid && token) {
    //         const user = await User.query()
    //             .where('id', uid)
    //             .select(['id', 'ip', 'api_token', 'role'])
    //             .first();

    //         console.log('User found::---', user);

    //         if (user) {
    //             // const reqIp = request.ip();
    //             // if (user.api_token === token && user.ip === reqIp && user.role === roles[0]) {
    //             if (user.api_token === token && user.role === roles[0]) {
    //                 request.setInitialBody({ id: user.id });
    //                 await next();
    //                 console.log('User verified::---', user.id);
    //                 return;
    //             }
    //         }
    //     }
    //     return response.status(401).json({
    //         error: "Wrong parameters provided!!"
    //     });
    // }

    async handle({ request, response }, next) {
    const uid = Number(request.input('uid')); // 👈 cast to number
    // const uid = request.input('uid');
    const token = request.input('token');

    // console.log('Received uid::---', uid);
    // console.log('Received token::---', token);

    if (!uid || !token) {
        return response.status(401).json({ error: "Wrong parameters provided 001!!" });
    }

    const user = await User.query()
        .where('id', uid)
        .select(['id', 'ip', 'api_token', 'role'])
        .first();
    // const user = await db
    //     .from('users')
    //     .where('id', uid)
    //     .first();

    // console.log('User found::---', user);

    if(user){
        const reqIp = request.ip();
        if (user.ip === reqIp && user.api_token === token && user.role === roles[0]) {
            request.setInitialBody({ id: user.id });
            await next();
            return;
        }
    }

    return response.status(401).json({ error: "Wrong parameters provided!!" });
    }

}
//# sourceMappingURL=custom_api_auth_middleware.js.map