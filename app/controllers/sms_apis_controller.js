import { Api_method, sms_types } from "../enums/enums.js";
import SmsApi from "#models/sms_api";
import { addSmsApiValidator, editSmsApiValidator } from "#validators/sms_api";
import SmsLog from "#models/sms_log";
export default class SmsApisController {
    async addSMSApiForm({ view }) {
        return view.render('pages/admin/add_sms_api', {
            title: "SMS API",
            smsTypes: sms_types,
            apiMethods: Api_method
        });
    }
    async addSmsApi({ request, response, session }) {
        try {
            const data = request.all();
            const payload = await addSmsApiValidator.validate(data);
            const api_url = payload.api_url;
            const transcation_types = payload.transcation_types;
            const api_method = payload.api_method;
            const response_key = payload.response_key;
            const success_codes = payload.success_codes;
            const failed_codes = payload.failed_codes;
            const smsApi = await SmsApi.create({
                api_url: api_url,
                transcation_types: transcation_types,
                api_method: api_method,
                response_key: response_key,
                success_codes: success_codes,
                failed_codes: failed_codes
            });
            await smsApi.save();
            session.flash('notification', {
                message: 'Sms api added, enjoy',
                type: 'success'
            });
            return response.redirect().toRoute('admin.smsapi.list');
        }
        catch (error) {
            session.flash('notification', {
                message: error.messages[0].message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.smsapi.createform');
        }
    }
    async modifySmsApi({ request, response, session }) {
        try {
            const data = request.all();
            const payload = await editSmsApiValidator.validate(data);
            const smsId = payload.id;
            const api_url = payload.api_url;
            const transcation_types = payload.transcation_types;
            const api_method = payload.api_method;
            const response_key = payload.response_key;
            const success_codes = payload.success_codes;
            const failed_codes = payload.failed_codes;
            const smsApi = await SmsApi.find(smsId);
            if (smsApi) {
                smsApi.api_url = api_url;
                smsApi.transcation_types = transcation_types;
                smsApi.api_method = api_method;
                smsApi.response_key = response_key;
                smsApi.success_codes = success_codes;
                smsApi.failed_codes = failed_codes;
                smsApi.save();
                session.flash('notification', {
                    message: 'Sms api modified, enjoy',
                    type: 'success'
                });
                return response.redirect().toRoute('admin.smsapi.list');
            }
            else {
                session.flash('notification', {
                    message: 'Wrong sms api data',
                    type: 'error'
                });
                return response.redirect().toRoute('admin.smsapi.createform');
            }
        }
        catch (error) {
            session.flash('notification', {
                message: error.messages[0].message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.smsapi.list');
        }
    }
    async smsList({ request, view }) {
        const reqData = request.only(['page', 'limit']);
        const page = reqData.page ? Number(reqData.page) : 1;
        const limit = reqData.limit ? Number(reqData.limit) : 10;
        const smsList = await SmsApi.query().orderBy('id').paginate(page, limit);
        let previous = page;
        if (page > 1) {
            previous = page - 1;
        }
        let next = page;
        if ((smsList.total - (page * limit)) > 0) {
            next += 1;
        }
        return view.render('pages/admin/sms_table', {
            title: "SMS Api table",
            list: smsList,
            previous,
            next
        });
    }
    async deleteSmsApi({ request, response, session }) {
        try {
            const data = request.all();
            const id = data.id;
            const smsApi = await SmsApi.findBy('id', id);
            await smsApi?.delete();
            session.flash('notification', {
                message: 'Sms api deleted',
                type: 'info'
            });
            return response.redirect().toRoute('admin.smsapi.list');
        }
        catch (error) {
            session.flash('notification', {
                message: error.messages[0].message,
                type: 'error'
            });
            return response.redirect().toRoute('admin.smsapi.list');
        }
    }
    async sendLogs({ request, response, view }) {
        try {
            const reqData = request.only(['page']);
            const page = reqData.page ? Number(reqData.page) : 1;
            const logs = await SmsLog.query()
                            .orderBy('created_at', 'desc')
                            .paginate(page, 20);
            let previous = page;
            if (page > 1) {
                previous = page - 1;
            }
            let next = page;
            if ((logs.total - (page * 20)) > 0) {
                next += 1;
            }
            return view.render('pages/admin/sms_logs_table', {
                title: "SMS logs",
                logs: logs,
                previous,
                next
            });
        }
        catch (error) {
            console.log(error.message);
            return response.redirect().back();
        }
    }
}
//# sourceMappingURL=sms_apis_controller.js.map