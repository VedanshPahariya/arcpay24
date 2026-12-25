import LoginController from '#controllers/login_controller';
import OperatorsController from '#controllers/operators_controller';
import RechargeslabmastersController from '#controllers/rechargeslabmasters_controller';
import SmsApisController from '#controllers/sms_apis_controller';
import UsersController from '#controllers/users_controller';
import router from '@adonisjs/core/services/router';
import { middleware } from './kernel.js';
import RechargeApisController from '#controllers/recharge_apis_controller';
import BankMastersController from '#controllers/bank_masters_controller';
import UserFundRequestsController from '#controllers/user_fund_requests_controller';
import UserApisController from '#controllers/user_apis_controller';
import ApiRechargesController from '#controllers/api_recharges_controller';
import { apiThrottle, apibalThrottle } from './limiter.js';
import UserkycmanagesController from '#controllers/userkycmanages_controller';
import UserapikeysController from '#controllers/userapikeys_controller';
import AdminReportsController from '#controllers/admin_reports_controller';
import DashboardController from '#controllers/dashboard_controller';
import UserReportsController from '#controllers/user_reports_controller';
import CallbacksController from '#controllers/callbacks_controller';
import BiDashboardsController from '#controllers/bi_dashboards_controller';
router.get('/', [DashboardController, 'handleMainPage']);
router.post('/csp-report', async ({ request }) => {
    const report = request.input('csp-report')
  })
router.get('/login', async ({ view }) => {
    return view.render('pages/admin/login_form');
}).as('login.get').use([middleware.redirectIfAuthenticated()]);
router.post('/login', [LoginController, 'loginController'])
    .as('login.post')
    .use([middleware.redirectIfAuthenticated()]);
router.get('/logout', async ({ auth, response }) => {
    await auth.use('web').logout();
    return response.redirect('/login');
}).as('route.logout')
    .use(middleware.auth());
router.group(() => {
    router.get('/', [DashboardController, 'adminDashboardController']).as('dashboard');
    router.get('/bi-dashboard', [BiDashboardsController, 'adminPage']).as('bi');
    router.get('/bi-dashboard/data', [BiDashboardsController, 'adminData']).as('bi.data');
    router.group(() => {
        router.get('/', [CallbacksController, 'adminLogs']).as('list');
        router.post('/resend', [CallbacksController, 'adminResend']).as('resend');
        router.post('/reviewed', [CallbacksController, 'markReviewed']).as('reviewed');
    }).prefix('/callback-logs').as('callbacks');
    router.get('/form', [DashboardController, 'changeUserProfileForm']).as('creds');
    router.post('/creds', [DashboardController, 'changeUserProfile']).as('cred');
    router.get('/get-ip', [DashboardController, 'getUserIpDetails']).as('ip');
    router.get('/bulk-sms', [DashboardController, 'bulkSMSForm']).as('bulk-sms');
    router.post('/bulk-sms', [DashboardController, 'sendBulkSMS']).as('send-bulk-sms');
    router.get('/live', [DashboardController, 'sendLiveData']).as('live');
    router.get('/pending', [DashboardController, 'sendLivePendingData']).as('pending');
    router.get('/info', [DashboardController, 'handleInfoForm']).as('info');
    router.post('/info', [DashboardController, 'handleAdminInfo']).as('admin');
    router.group(() => {
        router.get('/form', [SmsApisController, 'addSMSApiForm']).as('createform');
        router.post('/create', [SmsApisController, 'addSmsApi']).as('create');
        router.post('/edit', [SmsApisController, 'modifySmsApi']).as('edit');
        router.get('/', [SmsApisController, 'smsList']).as('list');
        router.get('/logs', [SmsApisController, 'sendLogs']).as('logs');
        router.get('/delete', [SmsApisController, 'deleteSmsApi']).as('delete');
    }).prefix('/sms').as('smsapi');
    router.group(() => {
        router.get('/', [RechargeApisController, 'RechargeApiList']).as('list');
        router.get('/create', [RechargeApisController, 'getRechargeApiForm']).as('form');
        router.post('/create', [RechargeApisController, 'postRechargeApi']).as('create');
        router.get('/edit/:id', [RechargeApisController, 'getEditForm']).as('editForm').where('id', router.matchers.number());
        router.post('/edit', [RechargeApisController, 'modifyApi']).as('edit');
        router.get('/balance/:id', [RechargeApisController, 'getBalance']).as('balance').where('id', router.matchers.number());
    }).prefix('/recharge-api').as('rechargeApi');
    router.group(() => {
        router.get('/', [RechargeApisController, 'getRechargeApiOperator']).as('get');
        router.post('/', [RechargeApisController, 'modifyRechargeApiOperator']).as('post');
    }).prefix('/apiOperator').as('rechargeApiOperator');
    router.group(() => {
        router.get('/', [OperatorsController, 'getOperatorForm']).as('form');
        router.post('/', [OperatorsController, 'createOperator']).as('create');
        router.get('/list', [OperatorsController, 'operatorList']).as('list');
        router.post('/edit', [OperatorsController, 'operatorDown']).as('edit');
        router.post('/modify', [OperatorsController, 'modifyOperator']).as('modify');
        router.post('/add-api', [OperatorsController, 'addRechargeApi']).as('add-api');
    }).prefix('/operator').as('operator');
    router.group(() => {
        router.get('/', [RechargeslabmastersController, 'getSlab']).as('slab');
        router.get('/add', [RechargeslabmastersController, 'getCreate']).as('form');
        router.post('/add', [RechargeslabmastersController, 'postCreate']).as('create');
        router.get('/list', [RechargeslabmastersController, 'getList']).as('list');
        router.get('/commission-slab', [RechargeslabmastersController, 'commissionSlabForm']).as('commission-form');
        router.post('/commission-slab', [RechargeslabmastersController, 'addCommissionSlab']).as('commission');
    }).prefix('/slab-master').as('slabmaster');
    router.group(() => {
        router.get('/', [UsersController, 'getUserList']).as('list');
        router.get('/add', [UsersController, 'getCreateUser']).as('form');
        router.get('/wallettransfer', [UsersController, 'getWalletTransferReport']).as('walletTransfer');
        router.post('/add', [UsersController, 'createUser']).as('create');
        router.post('/wallet', [UsersController, 'modifyWallet']).as('wallet');
        router.post('/passpin', [UsersController, 'modifyPassword']).as('pass');
        router.post('/edit', [UsersController, 'editUser']).as('modify');
        router.get('/bank', [UsersController, 'getBank']).as('bank');
        router.post('/add-bank', [UsersController, 'addBankToUser']).as('addbank');
        router.post('/remove-bank', [UsersController, 'removeBankToUser']).as('removebank');
        router.get('/kyc', [UsersController, 'handleUserKYC']).as('showKYC');
        router.post('/kyc', [UsersController, 'changeUserKYCStatus']).as('changeKYC');
        router.get('/img', [UsersController, 'showImagesToAdmin']).as('show');
        router.group(() => {
            router.get('/', [UserApisController, 'getUserApiSwitchForm']).as('userList');
            router.get('/data', [UserApisController, 'getRechargeApisAndOperator']).as('data');
            router.get('/switch-info', [UserApisController, 'getUserWiseApiSwitch']).as('switch-group');
            router.post('/edit', [UserApisController, 'editUserAmountTranscationDetails']).as('edit_transaction_amount');
            router.post('/add-user-api', [UserApisController, 'addUserWiseApi']).as('user_wise');
            router.post('/add-user-switch', [UserApisController, 'addUserSwitchGroup']).as('user_switch');
            router.post('/add-user-switch-group', [UserApisController, 'addAndModifyUserSwitchGroupAndPriorityNumber']).as('user_switch_group');
            router.post('/add-user-api-rules', [UserApisController, 'addUserApiSwitch']).as('user_switch_rules');
        }).prefix('/api-switch').as('api');
    }).prefix('/user').as('user');
    router.group(() => {
        router.get('/', [BankMastersController, 'getBankList']).as('list');
        router.get('/fund-request', [BankMastersController, 'getFundRequests']).as('fund-request');
        router.post('/fund-request', [BankMastersController, 'actionOnFundRequest']).as('fund-action');
        router.get('/add', [BankMastersController, 'getBankForm']).as('form');
        router.post('/add', [BankMastersController, 'createBank']).as('create');
        router.get('/edit/:id', [BankMastersController, 'getEditForm']).as('editForm').where('id', router.matchers.number());
        router.post('/modify', [BankMastersController, 'modifyBank']).as('modify');
        router.get('/qr', [BankMastersController, 'previewQr']).as('qr');
    }).prefix('/bank').as('bank');
    router.group(() => {
        router.get('/', [AdminReportsController, 'rechargeReport']).as('get');
        router.get('/res', [AdminReportsController, 'sendResponse']).as('res');
        router.post('/edit', [AdminReportsController, 'changeStatus']).as('edit');
        router.get('/operator-day-book', [AdminReportsController, 'daybookOperatorWise']).as('opdb');
        router.get('/api-day-book', [AdminReportsController, 'daybookApiWise']).as('opab');
        router.get('/date-book', [AdminReportsController, 'daybookDateWise']).as('opdw');
        router.get('/fund-req-summary', [AdminReportsController, 'fundReqReport']).as('frr');
    }).prefix('/report').as('report');
})
    .prefix('/admin')
    .as('admin')
    .use([
    middleware.auth(),
    middleware.roleCheck('Admin')
]);
router.get('/api-document', ({ view }) => {
    return view.render('pages/apis/api_docs', {
        title: "API Document"
    });
}).as('api-docs')
.use([
    middleware.auth()
]);
router.group(() => {
    router.get('/', [DashboardController, 'userDashboardController']).as('dashboard');
    router.get('/bi-dashboard', [BiDashboardsController, 'userPage']).as('bi');
    router.get('/bi-dashboard/data', [BiDashboardsController, 'userData']).as('bi.data');
    router.group(() => {
        router.get('/', [UserFundRequestsController, 'getFundRequest']).as('fundRequest');
        router.get('/fundrequest/:id', [UserFundRequestsController, 'getAddFundRequestForm'])
            .as('addFundRequest')
            .where('id', {
            match: /^[0-9]+$/,
        });
        router.get('/qr/:id', [UserFundRequestsController, 'getQr']).as('qr').where('id', router.matchers.number());
        router.post('/fundrequest', [UserFundRequestsController, 'handleFundRequest']).as('addFund');
        router.get('/fundrequest/list', [UserFundRequestsController, 'getFundRequestList']).as('fundRequestList');
        router.get('/wallet-transcation', [UserFundRequestsController, 'getWalletTransferList']).as('wallet');
    }).prefix('/bank').as('bank');
    router.get('/commission-slab', [RechargeslabmastersController, 'commissionSlabApiUserWise']).as('commission');
    router.group(() => {
        router.get('/form', [UserkycmanagesController, 'handleKYCDocsUpload']).as('form');
        router.get('/show', [UserkycmanagesController, 'showImagesToUser']).as('show');
        router.post('/upload', [UserkycmanagesController, 'saveKycDetails']).as('upload');
    }).prefix('/kyc').as('kyc');
    router.group(() => {
        router.get('/token', [UserapikeysController, 'viewUserApiToken']).as('tokenform');
        router.post('/token', [UserapikeysController, 'getUserToken']).as('gettoken');
        router.get('/ip-address', [UserapikeysController, 'getIPAddress']).as('getIp');
        router.post('/ip-address', [UserapikeysController, 'editIpAddress']).as('addIP');
        router.get('/get-callback', [CallbacksController, 'userPage']).as('get-callback');
        router.post('/callback', [CallbacksController, 'userSave']).as('callback');
        router.post('/callback/test', [CallbacksController, 'userTest']).as('callback-test');
        router.post('/callback/resend', [CallbacksController, 'userResend']).as('callback-resend');
        router.get('/edit-self', [UserapikeysController, 'viewEditSelf']).as('edit-self-form');
        router.post('/edit-self', [UserapikeysController, 'edit_self']).as('edit-self');
    }).prefix('/api').as('user');
    router.group(() => {
        router.get('/', [UserReportsController, 'rechargeReport']).as('get');
        router.post('/edit', [UserReportsController, 'changeStatus']).as('edit');
        router.get('/daybook', [UserReportsController, 'daybookReport']).as('daybook');
    }).prefix('/report').as('report');
})
    .prefix('/user')
    .as('api')
    .use([
    middleware.auth(),
    middleware.roleCheck('Api')
]);
router.group(() => {
    router.get('/recharge-request', [ApiRechargesController, 'handleRecharge'])
        .use([
        middleware.customApiAuth(),
    ])
        .use(apiThrottle);
    router.get('/get-balance', [ApiRechargesController, 'apiBalanceCheck'])
        .use([
        middleware.customApiAuth(),
    ])
        .use(apibalThrottle);
    router.get('/recharge-status', [ApiRechargesController, 'statusCheck'])
        .use([
        middleware.customApiAuth(),
    ])
        .use(apibalThrottle);
    router.get('/dispute-request', [ApiRechargesController, 'markDispute'])
        .use([
        middleware.customApiAuth(),
    ])
        .use(apiThrottle);
    // [CALLBACK-REMOVED] Dec 2026: clients no longer change a recharge's status.
    // As with upstream providers (e.g. Cyrus), status updates go OUT to the client's
    // own callback URL; nothing comes in here. Answer 410 (not the catch-all page,
    // which returns 200) so old integrations get a clear "gone" — no money is touched.
    router.get('/callback', ({ response }) => {
        return response.status(410).json({
            response: "Error",
            message: "This endpoint has been removed. Use /recharge-status, or set your callback URL to receive status updates."
        });
    });
});
// Vendors call this to tell us the result of a recharge. The key is different for every recharge API
// (Recharge APIs → Edit). See app/helper/vendorCallbackHelper.js.
router.route('/vendor-callback/:key', ['GET', 'POST'], [CallbacksController, 'receive']).as('vendor-callback');
router.get('/forbidden', ({ view }) => {
    return view.render('pages/forbidden_page');
}).as('forbidden-page');
router.get('*', ({ view }) => {
    return view.render('pages/404_page');
});
//# sourceMappingURL=routes.js.map