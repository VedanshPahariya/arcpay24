import KYC from "#models/kyc";
import fs from 'fs';
import { promisify } from "node:util";
import path from "path";
import { generateUniqueResId } from "../helper/handlePassword.js";
import db from "@adonisjs/lucid/services/db";
import { KYC_options } from "../enums/enums.js";
import { fileURLToPath } from 'url';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export default class UserkycmanagesController {
    async handleKYCDocsUpload({ response, session, view }) {
        try {
            return view.render('pages/apis/upload_kyc_docs', {
                title: "KYC",
            });
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().back();
        }
    }
    async saveKycDetails({ request, response, auth, session }) {
        try {
            const user = auth.getUserOrFail();
            if (!user) {
                session.flash('notification', {
                    message: 'Wrong input provided',
                    type: 'error'
                });
                return response.redirect().back();
            }
            const aadharImage = request.file('aadhar', {
                size: '2mb',
                extnames: ['png', 'jpeg', 'jpg', 'webp']
            });
            const panImage = request.file('pan', {
                size: '2mb',
                extnames: ['png', 'jpeg', 'jpg', 'webp']
            });
            const gstImage = request.file('gst', {
                size: '2mb',
                extnames: ['png', 'jpeg', 'jpg', 'webp']
            });
            if (!aadharImage && !panImage && !gstImage) {
                session.flash('notification', {
                    message: 'Insufficient data provided',
                    type: 'error'
                });
                return response.redirect().back();
            }
            if (aadharImage && !aadharImage.isValid) {
                session.flash('notification', {
                    message: 'Wrong aadhar file type or size',
                    type: 'error'
                });
                return response.redirect().back();
            }
            if (panImage && !panImage.isValid) {
                session.flash('notification', {
                    message: 'Wrong pan file type or size',
                    type: 'error'
                });
                return response.redirect().back();
            }
            if (gstImage && !gstImage.isValid) {
                session.flash('notification', {
                    message: 'Wrong gst file type or size',
                    type: 'error'
                });
                return response.redirect().back();
            }
            const kyc = await KYC.findBy('user_id', user.id);
            if (kyc) {
                const trx = await db.transaction();
                if (aadharImage) {
                    let pathName = aadharImage.fileName;
                    if (aadharImage.fileName === undefined) {
                        pathName = await generateUniqueResId();
                        aadharImage.fileName = pathName;
                    }
                    const aadharFilePath = path.resolve(__dirname, '..', '..', 'uploads', 'aadhar');
                    if (!fs.existsSync(aadharFilePath)) {
                        fs.mkdirSync(aadharFilePath, { recursive: true });
                    }
                    await aadharImage.move(aadharFilePath, {
                        overwrite: true
                    });
                    const filePath = path.join(aadharFilePath, aadharImage.fileName);
                    const readFile = promisify(fs.readFile);
                    const unlinkFile = promisify(fs.unlink);
                    try {
                        const buffer = await readFile(filePath);
                        const mimeType = aadharImage.extname;
                        kyc.aadhar = buffer;
                        kyc.aadhar_type = mimeType;
                        kyc.useTransaction(trx);
                        await kyc.save();
                        await unlinkFile(filePath);
                    }
                    catch (error) {
                        await trx.rollback();
                        session.flash('notification', {
                            message: error.message,
                            type: 'error'
                        });
                        return response.redirect().back();
                    }
                }
                if (panImage) {
                    let pathName = panImage.fileName;
                    if (panImage.fileName === undefined) {
                        pathName = await generateUniqueResId();
                        panImage.fileName = pathName;
                    }
                    const panFilePath = path.resolve(__dirname, '..', '..', 'uploads', 'pan');
                    if (!fs.existsSync(panFilePath)) {
                        fs.mkdirSync(panFilePath, { recursive: true });
                    }
                    await panImage.move(panFilePath, {
                        overwrite: true
                    });
                    const filePath = path.join(panFilePath, panImage.fileName);
                    const readFile = promisify(fs.readFile);
                    const unlinkFile = promisify(fs.unlink);
                    try {
                        const buffer = await readFile(filePath);
                        const mimeType = panImage.extname;
                        kyc.pan = buffer;
                        kyc.pan_type = mimeType;
                        kyc.useTransaction(trx);
                        await kyc.save();
                        await unlinkFile(filePath);
                    }
                    catch (error) {
                        await trx.rollback();
                        session.flash('notification', {
                            message: error.message,
                            type: 'error'
                        });
                        return response.redirect().back();
                    }
                }
                if (gstImage) {
                    let pathName = gstImage.fileName;
                    if (gstImage.fileName === undefined) {
                        pathName = await generateUniqueResId();
                        gstImage.fileName = pathName;
                    }
                    const gstFilePath = path.resolve(__dirname, '..', '..', 'uploads', 'gst');
                    if (!fs.existsSync(gstFilePath)) {
                        fs.mkdirSync(gstFilePath, { recursive: true });
                    }
                    await gstImage.move(gstFilePath, {
                        overwrite: true
                    });
                    const filePath = path.join(gstFilePath, gstImage.fileName);
                    const readFile = promisify(fs.readFile);
                    const unlinkFile = promisify(fs.unlink);
                    try {
                        const buffer = await readFile(filePath);
                        const mimeType = gstImage.extname;
                        kyc.gst = buffer;
                        kyc.gst_type = mimeType;
                        kyc.useTransaction(trx);
                        await kyc.save();
                        await unlinkFile(filePath);
                    }
                    catch (error) {
                        await trx.rollback();
                        session.flash('notification', {
                            message: error.message,
                            type: 'error'
                        });
                        return response.redirect().back();
                    }
                }
                if (kyc.aadhar_type !== null && kyc.pan_type !== null) {
                    const status = KYC_options[2];
                    kyc.kyc_status = status;
                    kyc.useTransaction(trx);
                    await kyc.save();
                    user.kyc_status = status;
                    user.useTransaction(trx);
                    await user.save();
                }
                await trx.commit();
                session.flash('notification', {
                    message: 'KYC docs uploaded successfully!!',
                    type: 'success'
                });
                return response.redirect().back();
            }
            session.flash('notification', {
                message: 'Wrong input provided',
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
    async showImagesToUser({ request, response, session, auth }) {
        try {
            const reqData = request.only(['data']);
            const data = reqData.data;
            if (!data) {
                session.flash('notification', {
                    message: 'Insufficient data provided.',
                    type: 'error'
                });
                return response.redirect().toRoute('api.kyc.form');
            }
            const user = auth.getUserOrFail();
            if (user) {
                const query = KYC.query().where('user_id', user.id);
                if (data === "aadhar") {
                    query.select(['aadhar', 'aadhar_type']);
                }
                else if (data === "pan") {
                    query.select(['pan', 'pan_type']);
                }
                else if (data === "gst") {
                    query.select(['gst', 'gst_type']);
                }
                else {
                    session.flash('notification', {
                        message: 'Wrong data provided.',
                        type: 'error'
                    });
                    return response.redirect().toRoute('admin.user.list');
                }
                const res = await query.first();
                let img;
                let info;
                if (res) {
                    if (data === "aadhar") {
                        img = res.aadhar?.toString('base64');
                        info = res.aadhar_type;
                    }
                    else if (data === "pan") {
                        img = res.pan?.toString('base64');
                        info = res.pan_type;
                    }
                    else if (data === "gst") {
                        img = res.gst?.toString('base64');
                        info = res.gst_type;
                    }
                }
                return response.json({ img, info });
            }
            session.flash('notification', {
                message: 'Something went wrong!!',
                type: 'error'
            });
            return response.redirect().toRoute('api.kyc.form');
        }
        catch (error) {
            session.flash('notification', {
                message: error.message,
                type: 'error'
            });
            return response.redirect().toRoute('api.kyc.form');
        }
    }
}
//# sourceMappingURL=userkycmanages_controller.js.map