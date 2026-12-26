/// API endpoints — verbatim from spec §2.4.
/// All paths are appended to the base URL `<host>/api/v1`.
/// DO NOT add endpoints not in this list. See AGENTS.md.
class Endpoints {
  Endpoints._();

  // Dashboard
  static const String dashboard = '/dashboard';
  static const String dashboardChits = '/dashboard/chits';
  static const String dashboardActivities = '/dashboard/activities';
  static const String actionCenter = '/dashboard/action-center';
  static const String omniSearch = '/search';

  // Upload
  static const String upload = '/upload';

  // Auth
  static const String login = '/auth/login';
  static const String logout = '/auth/logout';
  static const String me = '/auth/me';
  static const String myBranches = '/auth/me/branches';
  static const String verify2fa = '/auth/2fa';
  static const String register = '/auth/register';
  static const String forgotPassword = '/auth/forgot-password';
  static const String resetPassword = '/auth/reset-password';
  static const String refreshToken = '/auth/refresh';
  static const String googleAuth = '/auth/google';
  static const String pricing = '/pricing';
  static const String profile = '/profile';
  static const String profilePasswordOtp = '/profile/password/otp';
  static const String profilePasswordChange = '/profile/password/change';
  // Generic self-service account (non-superadmin roles) — separate from the
  // superadmin-only /profile endpoints above.
  static const String account = '/account';
  static const String accountPasswordOtp = '/account/password/otp';
  static const String accountPasswordChange = '/account/password/change';
  static const String whatsappSendOtp = '/auth/whatsapp/send-otp';
  static const String whatsappVerifyOtp = '/auth/whatsapp/verify-otp';

  // Customers
  static const String customers = '/customers';
  static String customer(String id) => '/customers/$id';
  static String customerLoans(String id) => '/customers/$id/loans';

  // Loans
  static const termsPreview = '/loans/terms-preview';
  static const guarantorCheck = '/guarantors/check-aadhaar';
  static const String loans = '/loans';
  static String loan(String id) => '/loans/$id';
  static String loanInstalments(String id) => '/loans/$id/instalments';
  static const String newLoan = '/loans/new';

  // Gold pledge module
  static const String goldMaster = '/gold/master';
  static const String goldConfig = '/gold/config';
  static const String goldRate = '/gold/rate';
  static const String goldReports = '/gold/reports';
  static const autoOffice = '/vehicles/office';
  static String goldRepledge(String loanId) => '/gold/loans/$loanId/repledge';
  static String goldReceipt(String loanId) => '/gold/loans/$loanId/receipt';
  static String goldServicing(String loanId) => '/gold/loans/$loanId/servicing';

  // Collection
  static const String collectionToday = '/collection/today';
  static const String collectionDashboard = '/collection/dashboard';
  static const String collectionHandover = '/collection/handover';
  static String collectionByDate(String date) => '/collection/$date';
  static const String collectionEntry = '/collection/entry';
  static const String collectionCollect = '/collection/collect';
  static const String collectionProofPhoto = '/collection/proof/photo';
  static const String collectionProofQr = '/collection/proof/qr';
  static const String ownerDailySummary = '/collection/owner-summary';
  static String customerCollectionReceipt(String customerId) =>
      '/customers/$customerId/collection-receipt';

  // mCollect — route batch collection runs
  static const String runList = '/collection/run';
  static const String runOpen = '/collection/run/open';
  static String runSheet(String id) => '/collection/run/$id/sheet';
  static String runCollect(String id) => '/collection/run/$id/collect';
  static String runClose(String id) => '/collection/run/$id/close';
  static String runReconcile(String id) => '/collection/run/$id/reconcile';
  // mCollect — digital self-pay
  static const String selfPayQueue = '/collection/self-pay';
  static const String selfPayLink = '/collection/self-pay/link';
  // Per-tenant payment gateway config
  static const String paymentGateway = '/settings/payment-gateway';
  static String receipt(String entryId) => '/receipts/$entryId';
  static String agentCollections(String agentId) =>
      '/gps/agent/$agentId/collections';
  static String gpsHistory(String agentId) => '/gps/history/$agentId';
  static const String gpsPing = '/gps/ping';
  static const String visitReplay = '/gps/visit-replay';
  static const String visitOrder = '/gps/visit-order';
  static const String gpsRouteMap = '/gps/route-map';

  // Wallet (agent cash float)
  static const String walletMe = '/wallet/me';
  static const String walletAgents = '/wallet/agents';
  static const String walletRelease = '/wallet/release';
  static const String walletBranch = '/wallet/branch';
  static const String walletDeposit = '/wallet/deposit';
  static const String walletSummary = '/wallet/summary';
  static const String walletHandovers = '/wallet/handovers';
  static const String walletCollect = '/wallet/collect';
  static String walletHandoverAction(String id, String action) => '/wallet/handovers/$id/$action';

  // Penalties
  static const String penalties = '/penalties';
  static String penaltySettle(String id) => '/penalties/$id/settle';
  static String penaltyWaive(String id) => '/penalties/$id/waive';

  // Approvals
  static const String approvals = '/approvals';
  static String approvalApprove(String id) => '/approvals/$id/approve';
  static String approvalReject(String id) => '/approvals/$id/reject';

  // Analytics
  static const String analyticsSummary = '/analytics/summary';
  static const String analyticsCollections = '/analytics/collections';
  static const String analyticsAgents = '/analytics/agents';
  static const String analyticsCopilot = '/analytics/copilot';
  static const String analyticsForecast = '/analytics/forecast';

  // Chits
  static const String chits = '/chits';
  static String chit(String id) => '/chits/$id';
  static String chitMembers(String id) => '/chits/$id/members';
  static String chitMembersQuickAdd(String id) => '/chits/$id/members/quick-add';
  static const String chitsSettings = '/chits/settings';
  static String chitAuctions(String id) => '/chits/$id/auctions';
  static String chitPayments(String id) => '/chits/$id/payments';
  static String chitActivate(String id) => '/chits/$id/activate';
  static String chitMember(String id, String memberId) =>
      '/chits/$id/members/$memberId';
  static String chitMemberAgreement(String id, String memberId) =>
      '/chits/$id/members/$memberId/agreement';
  static String chitAuctionBids(String id, String auctionId) =>
      '/chits/$id/auctions/$auctionId/bids';
  static String chitAuctionAttendance(String id, String auctionId) =>
      '/chits/$id/auctions/$auctionId/attendance';
  static String chitAuctionConfirm(String id, String auctionId) =>
      '/chits/$id/auctions/$auctionId/confirm';
  static String chitAuctionSecurity(String id, String auctionId) =>
      '/chits/$id/auctions/$auctionId/security';
  static String chitAuctionSecurityDocuments(String id, String auctionId) =>
      '/chits/$id/auctions/$auctionId/security/documents';
  static String chitAuctionSecurityDocument(
    String id,
    String auctionId,
    String documentId,
  ) =>
      '/chits/$id/auctions/$auctionId/security/documents/$documentId';
  static String chitAuctionPayout(String id, String auctionId) =>
      '/chits/$id/auctions/$auctionId/payout';
  static String chitAuctionLive(String id, String auctionId) =>
      '/chits/$id/auctions/$auctionId/live';
  static String chitAuctionRoom(String id, String auctionId) =>
      '/chits/$id/auctions/$auctionId/room';
  static String chitAuctionDraw(String id, String auctionId) =>
      '/chits/$id/auctions/$auctionId/draw';
  static String chitAuctionTimeline(String id, String auctionId) =>
      '/chits/$id/auctions/$auctionId/timeline';
  static String chitAuctionSummary(String id, String auctionId) =>
      '/chits/$id/auctions/$auctionId/summary';
  static String chitAuctionReschedule(String id, String auctionId) =>
      '/chits/$id/auctions/$auctionId/reschedule';
  // Staff review queue for customer "I've paid" claims (audit 03 parity).
  static const String chitPaymentIntents = '/chits/payment-intents';
  static String chitPaymentIntent(String intentId) =>
      '/chits/payment-intents/$intentId';
  static String chitReceiptReverse(String receiptId) =>
      '/chits/receipts/$receiptId/reverse';
  static String chitPenalties(String id) => '/chits/$id/penalties';
  static String chitPenaltyPay(String id, String penaltyId) =>
      '/chits/$id/penalties/$penaltyId/pay';
  static String chitPenaltyWaive(String id, String penaltyId) =>
      '/chits/$id/penalties/$penaltyId/waive';

  // Settings
  static const String settings = '/settings';
  static const String moduleRequests = '/module-requests';
  static const String importCustomers = '/import/customers';
  static const String integrations = '/settings/integrations';
  // Tenant app-lock policy (biometric / screen-lock unlock + timeout)
  static const String settingsSecurity = '/settings/security';
  // Tenant colour theme (readable by every role, unlike /settings)
  static const String theme = '/theme';
  static const String routes = '/routes';
  static String route(String id) => '/routes/$id';
  static String routeAgents(String id) => '/routes/$id/agents';
  static String routePrimaryAgent(String id) => '/routes/$id/primary-agent';
  static const String routesSplit = '/routes/split';
  static const String packages = '/packages';
  static String package(String id) => '/packages/$id';
  static const String agents = '/agents';

  // Reports
  static const String reportsDaily = '/reports/daily';
  static const String reportsAgent = '/reports/agent';
  static const String reportsOverdue = '/reports/overdue';
  static const String reportsOptions = '/reports/options';
  static String report(String slug) => '/reports/$slug';
  static String reportExport(String slug) => '/reports/$slug/export';

  // Payment
  static const String paymentQr = '/payment/qr';

  // Notifications
  static const String notifications = '/notifications';
  static const String notificationLog = '/notifications/log';
  static const String notificationTemplates =
      '/settings/notification-templates';
  static const String notificationTemplatePlaceholders =
      '/settings/notification-templates/placeholders';
  static const String twoFactor = '/settings/2fa';
  static const String twoFactorSetup = '/settings/2fa/setup';
  static const String twoFactorVerify = '/settings/2fa/verify';

  // Announcements
  static const String announcementsActive = '/announcements/active';
  static String announcementDismiss(String id) => '/announcements/$id/dismiss';
  static String announcementRead(String id) => '/announcements/$id/read';

  // Vehicles
  static const String vehicles = '/vehicles';
  static String hpDocument(String id, String doc) => '/loans/$id/print/$doc';
  static String recovery(String id) => '/vehicles/$id/recovery';
  static String vehicle(String id) => '/vehicles/$id';

  // Accounting
  static const String accountingSummary = '/accounting';
  static const String accountingStatements = '/accounting/statements';

  // KYC review
  static const String kycQueue = '/kyc/queue';
  static const String kycAadhaarOtp = '/kyc/aadhaar-otp';
  static const String kycVideo = '/kyc/video';
  static String kycReview(String customerId) => '/kyc/$customerId/review';

  // Admin & Developer
  static const String adminUsers = '/admin/users';
  static String adminUser(String id) => '/admin/users/$id';
  static const String adminBranches = '/admin/branches';
  static String adminBranch(String id) => '/admin/branches/$id';
  static const String adminBranchCapacity = '/admin/branches/capacity';
  static const String adminBilling = '/admin/billing';
  static const String billingCheckout = '$adminBilling/checkout';
  static const String adminAffiliates = '/admin/affiliates';
  /// The signed-in owner's own referral dashboard (adminAffiliates is developer-only).
  static const String affiliateMe = '/affiliate/me';
  static const String adminRequests = '/admin/requests';

  // Premium Accounting
  static const String accountingCoa = '/accounting/coa';
  static const String accountingJournal = '/accounting/journal';
  static String accountingJournalDetail(String id) => '/accounting/journal/$id';
  static const String accountingPnl = '/accounting/pnl';
  static const String accountingBalanceSheet = '/accounting/balance-sheet';
  static const String accountingTrialBalance = '/accounting/trial-balance';
  static const String accountingBankRec = '/accounting/bank-rec';
  static const String accountingPeriods = '/accounting/periods';
  static const String accountingCashflow = '/accounting/cashflow';
  static const String accountingApprovals = '/accounting/approvals';
  static const String accountingBudget = '/accounting/budget';
  static String accountingBudgetDetail(String id) => '/accounting/budget/$id';
  static const String accountingTax = '/accounting/tax';
  static const String accountingVendors = '/accounting/vendors';
  static String accountingVendor(String id) => '/accounting/vendors/$id';
  static String accountingVendorBills(String id) =>
      '/accounting/vendors/$id/bills';
  static String accountingBill(String id) => '/accounting/bills/$id';
  static const String accountingVendorAgeing = '/accounting/vendors/ageing';
  static const String accountingExport = '/accounting/export';
  static const String accountingSettings = '/accounting/settings';

  // NPA
  static const String npaSummary = '/npa/summary';
  static const String npaLoans = '/npa/loans';
  static const String npaHistory = '/npa/history';
  static const String npaUpgrade = '/npa/upgrade';

  // NACH (e-mandate auto-debit)
  static String nachLoan(String loanId) => '/nach/loan/$loanId';
  static const nachReview = '/nach/reconciliation';
  static const String nachMandate = '/nach/mandate';
  static String nachMandateCancel(String id) => '/nach/mandate/$id';

  // Full analytics (consolidated endpoint for mobile)
  static const String analyticsFull = '/analytics/full';

  // Chit CRUD extensions
  static String chitCancel(String id) => '/chits/$id/cancel';
  static String chitSubscriptions(String id) => '/chits/$id/subscriptions';
  static String chitSubscriptionMiss(String subId) =>
      '/chits/subscriptions/$subId/miss';

  // Live chit auction (poker-table live bidding)
  static String chitAuctionOpen(String id, int period) =>
      '/chits/$id/auctions/$period/open';
  static String chitAuctionBid(String id, int period) =>
      '/chits/$id/auctions/$period/bid';
  static String chitAuctionPass(String id, int period) =>
      '/chits/$id/auctions/$period/pass';
  static String chitAuctionUndo(String id, int period) =>
      '/chits/$id/auctions/$period/undo';
  static String chitAuctionRetract(String id, int period) =>
      '/chits/$id/auctions/$period/retract';
  static String chitAuctionState(String id, int period) =>
      '/chits/$id/auctions/$period/state';
  static String chitAuctionClose(String id, int period) =>
      '/chits/$id/auctions/$period/close';
  static String chitAuctionSchedule(String id, String auctionId) =>
      '/chits/$id/auctions/$auctionId/schedule';
  // Live-room chat + admission (M2). Period-based, System-B convention.
  static String chitAuctionMessages(String id, String auctionId) =>
      '/chits/$id/auctions/$auctionId/messages';
  static String chitAuctionJoin(String id, int period) =>
      '/chits/$id/auctions/$period/join';
  static String chitAuctionAdmit(String id, int period) =>
      '/chits/$id/auctions/$period/admit';
  // Staff waiting-room admit/deny, auction-cuid based (canonical live-room family).
  static String chitAuctionAdmission(String id, String auctionId) =>
      '/chits/$id/auctions/$auctionId/admission';
  // Persistent group chat room + per-period PDF settlement report.
  static String chitGroupRoom(String id) => '/chits/$id/room';
  static String chitAuctionReport(String id, String auctionId) =>
      '/chits/$id/auctions/$auctionId/report';

  // Dashboard extended fields
  static const String dashboardVerifyUpi = '/collection/verify';

  // Borrower portal
  static const String borrowerLogin = '/borrower/auth/login';
  static const String borrowerVerify = '/borrower/auth/verify';
  static const String borrowerPortal = '/borrower/portal';
  static const String borrowerLoans = '/borrower/loans';
  static const String borrowerPay = '/borrower/pay';
  static const String borrowerLogout = '/borrower/auth/logout';

  // Borrower/customer self-service live chit auction
  static String borrowerChitAuctionLive(String groupId, String auctionId) =>
      '/borrower/chits/$groupId/auctions/$auctionId/live';
  static String borrowerChitAuctionJoin(String groupId, String auctionId) =>
      '/borrower/chits/$groupId/auctions/$auctionId/join';
  static String borrowerChitAuctionBids(String groupId, String auctionId) =>
      '/borrower/chits/$groupId/auctions/$auctionId/bids';
  static String borrowerChitAuctionMessages(String groupId, String auctionId) =>
      '/borrower/chits/$groupId/auctions/$auctionId/messages';
  static String borrowerChitAuctionTimeline(String groupId, String auctionId) =>
      '/borrower/chits/$groupId/auctions/$auctionId/timeline';
  static String borrowerChitAuctionSummary(String groupId, String auctionId) =>
      '/borrower/chits/$groupId/auctions/$auctionId/summary';
  static String borrowerChitGroupRoom(String groupId) =>
      '/borrower/chits/$groupId/room';
  static String borrowerChitAuctionReport(String groupId, String auctionId) =>
      '/borrower/chits/$groupId/auctions/$auctionId/report';

  // Doc 22b/19: grouped contributions + payment proof intents, borrower upload.
  static const String borrowerUpload = '/borrower/upload';
  static const String borrowerChitContributions =
      '/borrower/chits/contributions';
  static const String borrowerChitPaymentIntents =
      '/borrower/chits/payment-intents';
  // Loan statement PDF (raw bytes, audit 03 parity with the web portal).
  static const String borrowerStatement = '/borrower/statement';
}
