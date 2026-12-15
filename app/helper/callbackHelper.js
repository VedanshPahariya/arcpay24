import User from "#models/user";
import axios from "axios";
export const CallbackManager = async (id, reqId, resId, op, status) => {
    const user = await User.query().where('id', id).select(['callback_url']).first();
    if (user && user.callback_url) {
        const uri = user.callback_url
            .replace('{reqID}', reqId)
            .replace('{resId}', resId)
            .replace('{op}', op)
            .replace('{status}', status);
        await axios.get(uri, { timeout: 30000 }); // [DISPUTE-FIX] never wait forever on a client URL
    }
    return;
};
//# sourceMappingURL=callbackHelper.js.map