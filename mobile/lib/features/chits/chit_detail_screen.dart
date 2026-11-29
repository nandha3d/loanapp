import 'dart:io';

import 'package:dio/dio.dart';
import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/currency/currency_controller.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:intl/intl.dart';

import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/network/api_exception.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_tokens.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/data/local/chit_payment_queue.dart';
import 'package:zolofund/data/models/chit.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/data/services/chit_service.dart';
import 'package:zolofund/data/services/upload_service.dart';
import 'package:zolofund/features/chits/chit_group_room_screen.dart';
import 'package:zolofund/features/chits/chit_live_auction_screen.dart';
import 'package:zolofund/features/chits/chit_payment_intents_screen.dart';
import 'package:zolofund/features/chits/widgets/cash_denomination_sheet.dart';
import 'package:zolofund/features/chits/widgets/chit_period_report_preview_sheet.dart';
import 'package:zolofund/features/chits/widgets/contact_quick_add_sheet.dart';
import 'package:zolofund/shared/widgets/skeleton.dart';

/// Decimal columns (chitValue etc.) arrive as JSON strings from the raw
/// Prisma payload, so a bare `as num?` cast throws — parse tolerantly.
double? _asDouble(dynamic v) =>
    v is num ? v.toDouble() : (v is String ? double.tryParse(v) : null);

final _detailProvider =
    FutureProvider.autoDispose.family<Map<String, dynamic>, String>((ref, id) {
  return ref.watch(chitServiceProvider).getById(id);
});

final _membersProvider =
    FutureProvider.autoDispose.family<List<ChitMember>, String>((ref, id) {
  return ref.watch(chitServiceProvider).members(id);
});

final _auctionsProvider =
    FutureProvider.autoDispose.family<List<ChitAuction>, String>((ref, id) {
  return ref.watch(chitServiceProvider).auctions(id);
});

final _subscriptionsProvider = FutureProvider.autoDispose
    .family<List<ChitSubscription>, String>((ref, id) {
  return ref.watch(chitServiceProvider).subscriptions(id);
});

class ChitDetailScreen extends ConsumerStatefulWidget {
  const ChitDetailScreen({super.key, required this.id});
  final String id;

  @override
  ConsumerState<ChitDetailScreen> createState() => _ChitDetailScreenState();
}

class _ChitDetailScreenState extends ConsumerState<ChitDetailScreen> {
  final _picker = ImagePicker();
  bool _busy = false;
  String? _error;
  int _activeTab = 0;

  void _refresh() {
    ref.invalidate(_detailProvider(widget.id));
    ref.invalidate(_membersProvider(widget.id));
    ref.invalidate(_auctionsProvider(widget.id));
    ref.invalidate(_subscriptionsProvider(widget.id));
  }

  Future<void> _cancelGroup() async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (_) => AlertDialog(
        title: const Text('Cancel Chit Group?'),
        content: const Text(
            'All pending auctions will be cancelled. This action cannot be undone.',),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('No'),),
          TextButton(
              onPressed: () => Navigator.pop(context, true),
              style: TextButton.styleFrom(foregroundColor: AppColors.danger),
              child: const Text('Cancel Group'),),
        ],
      ),
    );
    if (confirm != true) return;
    setState(() => _busy = true);
    try {
      await ref.read(chitServiceProvider).cancel(widget.id);
      _refresh();
    } catch (e) {
      setState(() => _error = e.toString());
    }
    setState(() => _busy = false);
  }

  Future<void> _showRecordPaymentSheet(
    ChitSubscription sub,
    NumberFormat fmt,
  ) async {
    double amount = sub.outstanding;
    String paymentMode = 'cash';
    String referenceNo = '';
    Map<int, int> denomCounts = <int, int>{};
    final denomMode = await ref.read(chitServiceProvider).cashDenominationMode();
    final currentUserId = ref.read(authControllerProvider).user?.id;
    if (!mounted) return;
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) {
        return StatefulBuilder(builder: (ctx, setLocal) {
          final countedTotal = computeDenominationTotal(denomCounts);
          final denomMustMatch = paymentMode == 'cash' &&
              denomMode.toUpperCase() == 'REQUIRED';
          final denomValid = !denomMustMatch || countedTotal == amount.round();
          return SingleChildScrollView(
            padding: EdgeInsets.fromLTRB(
                20, 20, 20, MediaQuery.of(ctx).viewInsets.bottom + 20,),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                    'Record Payment — ${sub.memberName} · Period ${sub.periodNumber}',
                    style: AppTypography.sectionTitle,),
                const SizedBox(height: 8),
                Text('Due: ${fmt.format(sub.dueAmount)}',
                    style: AppTypography.caption,),
                const SizedBox(height: 8),
                _ContributionBreakdown(sub: sub, fmt: fmt),
                const SizedBox(height: 12),
                TextFormField(
                  decoration: const InputDecoration(labelText: 'Amount Paid'),
                  keyboardType: TextInputType.number,
                  initialValue: amount.toStringAsFixed(0),
                  onChanged: (v) =>
                      setLocal(() => amount = double.tryParse(v) ?? 0),
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: paymentMode,
                  decoration: const InputDecoration(labelText: 'Payment mode'),
                  items: const [
                    DropdownMenuItem(value: 'cash', child: Text('Cash')),
                    DropdownMenuItem(value: 'upi', child: Text('UPI')),
                    DropdownMenuItem(value: 'bank', child: Text('Bank')),
                    DropdownMenuItem(value: 'cheque', child: Text('Cheque')),
                  ],
                  onChanged: (v) {
                    if (v != null) setLocal(() => paymentMode = v);
                  },
                ),
                if (paymentMode == 'cash' &&
                    denomMode.toUpperCase() != 'DISABLED') ...[
                  const SizedBox(height: 12),
                  CashDenominationCounter(
                    expectedAmount: amount,
                    mode: denomMode,
                    counts: denomCounts,
                    onChanged: (next) => setLocal(() => denomCounts = next),
                  ),
                ],
                if (paymentMode != 'cash') ...[
                  const SizedBox(height: 12),
                  TextFormField(
                    decoration:
                        const InputDecoration(labelText: 'Reference no'),
                    onChanged: (v) => referenceNo = v,
                  ),
                ],
                const SizedBox(height: 16),
                Row(
                  mainAxisAlignment: MainAxisAlignment.end,
                  children: [
                    TextButton(
                        onPressed: () => Navigator.pop(ctx),
                        child: const Text('Cancel'),),
                    const SizedBox(width: 8),
                    ElevatedButton(
                      onPressed: (amount <= 0 || !denomValid)
                          ? null
                          : () async {
                              final breakdown = paymentMode == 'cash'
                                  ? serializeDenominationBreakdown(denomCounts)
                                  : null;
                              Navigator.pop(ctx);
                              setState(() => _busy = true);
                              final idempotencyKey = chitPaymentIdempotencyKey(
                                groupId: widget.id,
                                memberId: sub.memberId,
                                periodNumber: sub.periodNumber,
                                amount: amount,
                              );
                              final queued = queuedChitPayment(
                                idempotencyKey: idempotencyKey,
                                groupId: widget.id,
                                memberId: sub.memberId,
                                memberName: sub.memberName,
                                periodNumber: sub.periodNumber,
                                amount: amount,
                                paymentMode: paymentMode,
                                referenceNo: referenceNo,
                                denominationBreakdown: breakdown,
                                collectedAtLocal:
                                    DateTime.now().toIso8601String(),
                                agentId: currentUserId,
                              );
                              try {
                                if (!ref.read(chitPaymentSyncProvider).online) {
                                  await ref
                                      .read(chitPaymentQueueProvider)
                                      .add(queued);
                                  await ref
                                      .read(chitPaymentSyncProvider.notifier)
                                      .refresh();
                                } else {
                                  await ref
                                      .read(chitServiceProvider)
                                      .collectContribution(
                                        widget.id,
                                        memberId: sub.memberId,
                                        periodNumber: sub.periodNumber,
                                        amount: amount,
                                        paymentMode: paymentMode,
                                        idempotencyKey: idempotencyKey,
                                        referenceNo: referenceNo,
                                        denominationBreakdown: breakdown,
                                      );
                                }
                                _refresh();
                              } catch (e) {
                                final isServerReject = e is ApiException &&
                                    e.statusCode != null &&
                                    e.statusCode! >= 400 &&
                                    e.statusCode! < 500;
                                if (!isServerReject) {
                                  await ref
                                      .read(chitPaymentQueueProvider)
                                      .add(queued);
                                  await ref
                                      .read(chitPaymentSyncProvider.notifier)
                                      .refresh();
                                  _refresh();
                                } else {
                                  setState(() => _error = e.message);
                                }
                              }
                              setState(() => _busy = false);
                            },
                      child: const Text('Record Payment'),
                    ),
                  ],
                ),
              ],
            ),
          );
        },);
      },
    );
  }

  Future<void> _markMissed(String subscriptionId) async {
    setState(() => _busy = true);
    try {
      await ref.read(chitServiceProvider).markMissed(subscriptionId);
      _refresh();
    } catch (e) {
      setState(() => _error = e.toString());
    }
    setState(() => _busy = false);
  }

  /// Turns a raw DioException / ApiException into the server's human message
  /// (e.g. "Cannot activate chit group. Missing/invalid: …") instead of the
  /// developer-facing "DioException [bad response]: …" dump.
  String _msg(Object e) {
    if (e is ApiException) return e.message;
    if (e is DioException) return ApiException.fromDio(e).message;
    return e.toString();
  }

  Future<void> _activateGroup() async {
    setState(() => _busy = true);
    try {
      await ref.read(chitServiceProvider).activate(widget.id);
      _refresh();
    } catch (e) {
      setState(() => _error = _msg(e));
    }
    setState(() => _busy = false);
  }

  /// Set a member's agreement status (sign / verify / reject). Admin-gated
  /// on the server; signing agreements is the pre-condition for activation.
  Future<void> _setAgreement(String memberId, String status) async {
    setState(() => _busy = true);
    try {
      await ref
          .read(chitServiceProvider)
          .updateAgreement(widget.id, memberId, status: status);
      _refresh();
    } catch (e) {
      setState(() => _error = _msg(e));
    }
    setState(() => _busy = false);
  }

  Future<void> _runAction(Future<void> Function() fn) async {
    setState(() => _busy = true);
    try {
      await fn();
      _refresh();
    } catch (e) {
      setState(() => _error = _msg(e));
    }
    setState(() => _busy = false);
  }

  void _showAddBidSheet(ChitAuction auction, List<ChitMember> members) {
    final eligible = members
        .where((m) => !m.hasWon && m.subscriberStatus == 'active')
        .toList();
    String? memberId;
    double prize = 0;
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => StatefulBuilder(builder: (ctx, setLocal) {
        return Padding(
          padding: EdgeInsets.fromLTRB(
              20, 20, 20, MediaQuery.of(ctx).viewInsets.bottom + 20,),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Add Bid — Period ${auction.periodNumber}',
                  style: AppTypography.sectionTitle,),
              const SizedBox(height: 16),
              DropdownButtonFormField<String>(
                decoration: const InputDecoration(labelText: 'Ticket'),
                items: eligible
                    .map((m) => DropdownMenuItem(
                        value: m.id,
                        child: Text(
                            '${m.ticketNo ?? m.memberNumber}. ${m.customerName}',),),)
                    .toList(),
                onChanged: (v) => setLocal(() => memberId = v),
              ),
              const SizedBox(height: 12),
              TextFormField(
                decoration:
                    const InputDecoration(labelText: 'Prize amount accepted'),
                keyboardType: TextInputType.number,
                onChanged: (v) =>
                    setLocal(() => prize = double.tryParse(v) ?? 0),
              ),
              const SizedBox(height: 16),
              Row(
                mainAxisAlignment: MainAxisAlignment.end,
                children: [
                  TextButton(
                      onPressed: () => Navigator.pop(ctx),
                      child: const Text('Cancel'),),
                  const SizedBox(width: 8),
                  ElevatedButton(
                    onPressed: memberId == null || prize <= 0
                        ? null
                        : () {
                            Navigator.pop(ctx);
                            _runAction(() => ref
                                .read(chitServiceProvider)
                                .addBid(widget.id, auction.id,
                                    memberId: memberId!, bidAmount: prize,),);
                          },
                    child: const Text('Add Bid'),
                  ),
                ],
              ),
            ],
          ),
        );
      },),
    );
  }

  void _showSecuritySheet(ChitAuction auction) {
    String securityType = 'INTERNAL_GUARANTOR_JAMEEN';
    double? value;
    String guarantorName = '';
    String guarantorPhone = '';
    String details = '';
    var documentsFuture =
        ref.read(chitServiceProvider).securityDocuments(widget.id, auction.id);
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => StatefulBuilder(builder: (ctx, setLocal) {
        final showValue = securityType != 'INTERNAL_GUARANTOR_JAMEEN' &&
            securityType != 'NONE';
        final showParty = securityType == 'INTERNAL_GUARANTOR_JAMEEN' ||
            securityType == 'PROMISSORY_NOTE';

        final String partyNameLabel = securityType == 'PROMISSORY_NOTE'
            ? 'Co-executant / witness name'
            : 'Guarantor name';
        final String partyPhoneLabel = securityType == 'PROMISSORY_NOTE'
            ? 'Witness phone'
            : 'Guarantor phone';
        final String valueLabel = switch (securityType) {
          'PROMISSORY_NOTE' => 'Promissory note amount',
          'POST_DATED_CHEQUE' => 'Total cheque value',
          'GOLD_PLEDGE' => 'Appraised gold value',
          'PROPERTY_DOCUMENT' => 'Property valuation',
          'FD_LIEN' => 'FD lien amount',
          _ => 'Security value',
        };
        final String detailsLabel = switch (securityType) {
          'INTERNAL_GUARANTOR_JAMEEN' => 'Guarantee notes / ticket reference',
          'PROMISSORY_NOTE' => 'DPN number, stamp & execution date',
          'POST_DATED_CHEQUE' => 'Bank name, branch & cheque numbers',
          'GOLD_PLEDGE' => 'Ornament description, net grams & purity',
          'PROPERTY_DOCUMENT' => 'Deed / survey no. & sub-registrar',
          'FD_LIEN' => 'Bank name, FD account no. & maturity date',
          _ => 'Waiver / release notes',
        };
        final List<({String type, String label, IconData icon})> docButtons =
            switch (securityType) {
          'INTERNAL_GUARANTOR_JAMEEN' => const [
              (
                type: 'guarantor_photo',
                label: 'Guarantor photo',
                icon: Icons.person_pin_circle_outlined,
              ),
              (
                type: 'guarantor_kyc',
                label: 'Guarantor KYC',
                icon: Icons.badge_outlined,
              ),
            ],
          'PROMISSORY_NOTE' => const [
              (
                type: 'promissory_note',
                label: 'Promissory note scan',
                icon: Icons.description_outlined,
              ),
              (
                type: 'witness_kyc',
                label: 'Witness KYC',
                icon: Icons.badge_outlined,
              ),
            ],
          'POST_DATED_CHEQUE' => const [
              (
                type: 'security_cheque',
                label: 'Cheque image',
                icon: Icons.receipt_long_outlined,
              ),
              (
                type: 'bank_proof',
                label: 'Bank passbook',
                icon: Icons.account_balance_outlined,
              ),
            ],
          'GOLD_PLEDGE' => const [
              (
                type: 'gold_photo',
                label: 'Gold photo',
                icon: Icons.diamond_outlined,
              ),
              (
                type: 'gold_appraisal',
                label: 'Assay receipt',
                icon: Icons.verified_outlined,
              ),
            ],
          'PROPERTY_DOCUMENT' => const [
              (
                type: 'property_deed',
                label: 'Title deed',
                icon: Icons.home_work_outlined,
              ),
              (
                type: 'property_ec',
                label: 'EC / tax receipt',
                icon: Icons.article_outlined,
              ),
            ],
          'FD_LIEN' => const [
              (
                type: 'fd_receipt',
                label: 'FD receipt',
                icon: Icons.savings_outlined,
              ),
              (
                type: 'fd_lien_letter',
                label: 'Lien letter',
                icon: Icons.verified_user_outlined,
              ),
            ],
          _ => const [],
        };

        Future<void> uploadDocument(String documentType) async {
          final picked = await _picker.pickImage(
            source: ImageSource.gallery,
            maxWidth: 1400,
            maxHeight: 1400,
            imageQuality: 80,
          );
          if (picked == null) return;
          final file = File(picked.path);
          final upload = await ref
              .read(uploadServiceProvider)
              .uploadFile(file, contentType: 'image/jpeg');
          await ref.read(chitServiceProvider).uploadSecurityDocument(
                widget.id,
                auction.id,
                documentType: documentType,
                fileName: upload.filename,
                fileUrl: upload.url,
                mimeType: 'image/jpeg',
                sizeBytes: file.lengthSync(),
              );
          setLocal(() {
            documentsFuture = ref
                .read(chitServiceProvider)
                .securityDocuments(widget.id, auction.id);
          });
        }

        Future<void> reviewDocument(
            ChitSecurityDocument document, String action,) async {
          await ref.read(chitServiceProvider).reviewSecurityDocument(
                widget.id,
                auction.id,
                documentId: document.id,
                action: action,
              );
          setLocal(() {
            documentsFuture = ref
                .read(chitServiceProvider)
                .securityDocuments(widget.id, auction.id);
          });
        }

        return Padding(
          padding: EdgeInsets.fromLTRB(
              20, 20, 20, MediaQuery.of(ctx).viewInsets.bottom + 20,),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Security — Period ${auction.periodNumber}',
                    style: AppTypography.sectionTitle,),
                const SizedBox(height: 16),
                DropdownButtonFormField<String>(
                  initialValue: securityType,
                  decoration: const InputDecoration(labelText: 'Security type'),
                  items: const [
                    DropdownMenuItem(
                        value: 'INTERNAL_GUARANTOR_JAMEEN',
                        child: Text('Internal Guarantor (Jameen)'),),
                    DropdownMenuItem(
                        value: 'PROMISSORY_NOTE',
                        child: Text('Promissory Note'),),
                    DropdownMenuItem(
                        value: 'POST_DATED_CHEQUE',
                        child: Text('Post-Dated Cheque (PDC)'),),
                    DropdownMenuItem(
                        value: 'GOLD_PLEDGE', child: Text('Gold Pledge'),),
                    DropdownMenuItem(
                        value: 'PROPERTY_DOCUMENT',
                        child: Text('Property Document'),),
                    DropdownMenuItem(
                        value: 'FD_LIEN', child: Text('FD Lien'),),
                    DropdownMenuItem(
                        value: 'NONE', child: Text('None (Waived)'),),
                  ],
                  onChanged: (v) => setLocal(
                      () => securityType = v ?? 'INTERNAL_GUARANTOR_JAMEEN',),
                ),
                if (showValue) ...[
                  const SizedBox(height: 12),
                  TextFormField(
                    decoration: InputDecoration(labelText: valueLabel),
                    keyboardType: TextInputType.number,
                    onChanged: (v) => value = double.tryParse(v),
                  ),
                ],
                if (showParty) ...[
                  const SizedBox(height: 12),
                  TextFormField(
                    decoration: InputDecoration(labelText: partyNameLabel),
                    onChanged: (v) => guarantorName = v,
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    decoration: InputDecoration(labelText: partyPhoneLabel),
                    keyboardType: TextInputType.phone,
                    onChanged: (v) => guarantorPhone = v,
                  ),
                ],
                const SizedBox(height: 12),
                TextFormField(
                  decoration: InputDecoration(labelText: detailsLabel),
                  onChanged: (v) => details = v,
                ),
                if (docButtons.isNotEmpty) ...[
                  const SizedBox(height: 16),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: docButtons
                        .map(
                          (b) => OutlinedButton.icon(
                            onPressed: () =>
                                _runAction(() => uploadDocument(b.type)),
                            icon: Icon(b.icon),
                            label: Text(b.label),
                          ),
                        )
                        .toList(growable: false),
                  ),
                ],
                const SizedBox(height: 12),
                FutureBuilder<List<ChitSecurityDocument>>(
                  future: documentsFuture,
                  builder: (context, snap) {
                    final docs = snap.data ?? const <ChitSecurityDocument>[];
                    if (snap.connectionState == ConnectionState.waiting &&
                        docs.isEmpty) {
                      return const LinearProgressIndicator(minHeight: 2);
                    }
                    if (docs.isEmpty) return const SizedBox.shrink();
                    return Column(
                      children: docs
                          .map(
                            (doc) => ListTile(
                              dense: true,
                              contentPadding: EdgeInsets.zero,
                              leading: const Icon(Icons.description_outlined),
                              title: Text(doc.label),
                              subtitle: Text('${doc.fileName} · ${doc.status}'),
                              trailing: PopupMenuButton<String>(
                                onSelected: (action) => _runAction(
                                    () => reviewDocument(doc, action),),
                                itemBuilder: (_) => const [
                                  PopupMenuItem(
                                      value: 'verify', child: Text('Verify'),),
                                  PopupMenuItem(
                                      value: 'approve', child: Text('Approve'),),
                                  PopupMenuItem(
                                      value: 'reject', child: Text('Reject'),),
                                ],
                              ),
                            ),
                          )
                          .toList(growable: false),
                    );
                  },
                ),
                const SizedBox(height: 16),
                Wrap(
                  alignment: WrapAlignment.end,
                  spacing: 8,
                  children: [
                    TextButton(
                        onPressed: () => Navigator.pop(ctx),
                        child: const Text('Cancel'),),
                    OutlinedButton(
                      onPressed: () {
                        Navigator.pop(ctx);
                        _runAction(() => ref
                            .read(chitServiceProvider)
                            .submitSecurity(widget.id, auction.id,
                                securityType: securityType,
                                securityValue: showValue ? value : null,
                                guarantorName: showParty ? guarantorName : null,
                                guarantorPhone:
                                    showParty ? guarantorPhone : null,
                                details: details,),);
                      },
                      child: const Text('Submit'),
                    ),
                    OutlinedButton(
                      onPressed: () {
                        Navigator.pop(ctx);
                        _runAction(() => ref
                            .read(chitServiceProvider)
                            .reviewSecurity(widget.id, auction.id,
                                action: 'verify',),);
                      },
                      child: const Text('Verify'),
                    ),
                    ElevatedButton(
                      onPressed: () {
                        Navigator.pop(ctx);
                        _runAction(() => ref
                            .read(chitServiceProvider)
                            .reviewSecurity(widget.id, auction.id,
                                action: 'approve',),);
                      },
                      child: const Text('Approve'),
                    ),
                  ],
                ),
              ],
            ),
          ),
        );
      },),
    );
  }

  /// Audit 03 parity: edit member details (ticket no + nominee). The service
  /// method existed but had no UI; mirrors the web Edit-member modal.
  void _showEditMemberSheet(ChitMember member) {
    final ticketCtrl = TextEditingController(text: member.ticketNo ?? '');
    final nomineeCtrl = TextEditingController(text: member.nomineeName ?? '');
    final nomineePhoneCtrl =
        TextEditingController(text: member.nomineePhone ?? '');
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(
            20, 20, 20, MediaQuery.of(ctx).viewInsets.bottom + 20,),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Edit member — ${member.customerName}',
                style: AppTypography.sectionTitle,),
            const SizedBox(height: 14),
            TextField(
              controller: ticketCtrl,
              decoration: const InputDecoration(
                  labelText: 'Ticket no', border: OutlineInputBorder(),),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: nomineeCtrl,
              decoration: const InputDecoration(
                  labelText: 'Nominee name', border: OutlineInputBorder(),),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: nomineePhoneCtrl,
              keyboardType: TextInputType.phone,
              decoration: const InputDecoration(
                  labelText: 'Nominee phone', border: OutlineInputBorder(),),
            ),
            const SizedBox(height: 16),
            Row(
              mainAxisAlignment: MainAxisAlignment.end,
              children: [
                TextButton(
                    onPressed: () => Navigator.pop(ctx),
                    child: const Text('Cancel'),),
                const SizedBox(width: 8),
                ElevatedButton(
                  onPressed: () async {
                    Navigator.pop(ctx);
                    await _runAction(() async {
                      await ref.read(chitServiceProvider).updateMember(
                            widget.id,
                            member.id,
                            ticketNo: ticketCtrl.text.trim().isEmpty
                                ? null
                                : ticketCtrl.text.trim(),
                            nomineeName: nomineeCtrl.text.trim().isEmpty
                                ? null
                                : nomineeCtrl.text.trim(),
                            nomineePhone: nomineePhoneCtrl.text.trim().isEmpty
                                ? null
                                : nomineePhoneCtrl.text.trim(),
                          );
                    });
                  },
                  child: const Text('Save'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  /// Audit 03 parity: reschedule a pending/notice-sent auction (web had a
  /// modal for this; mobile had none). Resets the reminder stamps server-side.
  Future<void> _rescheduleAuction(ChitAuction auction) async {
    final current =
        auction.scheduledAt ?? auction.auctionDate ?? DateTime.now();
    final date = await showDatePicker(
      context: context,
      initialDate: current.isAfter(DateTime.now()) ? current : DateTime.now(),
      firstDate: DateTime.now(),
      lastDate: DateTime.now().add(const Duration(days: 365)),
    );
    if (date == null || !mounted) return;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(current),
    );
    if (time == null || !mounted) return;
    final scheduledAt =
        DateTime(date.year, date.month, date.day, time.hour, time.minute);
    await _runAction(() async {
      await ref
          .read(chitServiceProvider)
          .rescheduleAuction(widget.id, auction.id, scheduledAt);
    });
  }

  void _showAuctionManageSheet(ChitAuction auction, Map<String, dynamic> group,
      List<ChitMember> members,) {
    final auctionType = (group['auctionType'] as String?) ?? 'open_manual';
    final isDrawType =
        auctionType == 'lottery' || auctionType == 'fixed_rotation';
    final locked = ['confirmed', 'paid', 'cancelled'].contains(auction.status);
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: Text('Period ${auction.periodNumber} · ${auction.status}',
                  style: AppTypography.sectionTitle,),
            ),
            if (auctionType == 'open_live' && !locked)
              ListTile(
                leading: Icon(Icons.podcasts, color: AppColors.primary),
                title: const Text('Live bidding room'),
                onTap: () {
                  Navigator.pop(ctx);
                  Navigator.push(
                    context,
                    MaterialPageRoute<void>(
                      builder: (_) => ChitLiveAuctionScreen(
                        groupId: widget.id,
                        auctionId: auction.id,
                        periodNumber: auction.periodNumber,
                        members: members,
                        isAdmin: true,
                        chitValue: _asDouble(group['chitValue']),
                      ),
                    ),
                  ).then((_) => _refresh());
                },
              ),
            if (!isDrawType && !locked)
              ListTile(
                leading: Icon(Icons.gavel, color: AppColors.primary),
                title: const Text('Add bid'),
                onTap: () {
                  Navigator.pop(ctx);
                  _showAddBidSheet(auction, members);
                },
              ),
            if (['pending', 'notice_sent'].contains(auction.status))
              ListTile(
                leading: const Icon(Icons.event, color: AppColors.info),
                title: const Text('Reschedule auction'),
                onTap: () {
                  Navigator.pop(ctx);
                  _rescheduleAuction(auction);
                },
              ),
            if (isDrawType && !locked)
              ListTile(
                leading: Icon(Icons.casino, color: AppColors.primary),
                title: Text(auctionType == 'lottery'
                    ? 'Draw winner (audited lottery)'
                    : 'Resolve next in rotation',),
                onTap: () {
                  Navigator.pop(ctx);
                  _runAction(() async {
                    await ref
                        .read(chitServiceProvider)
                        .drawWinner(widget.id, auction.id);
                  });
                },
              ),
            if (!isDrawType && !locked)
              ListTile(
                leading:
                    const Icon(Icons.check_circle, color: AppColors.success),
                title: const Text('Confirm highest bid'),
                subtitle: const Text('No money moves until security approval'),
                onTap: () {
                  Navigator.pop(ctx);
                  _runAction(() => ref
                      .read(chitServiceProvider)
                      .confirmAuction(widget.id, auction.id),);
                },
              ),
            if (auction.status == 'confirmed')
              ListTile(
                leading: const Icon(Icons.shield, color: AppColors.warning),
                title: const Text('Security (submit / verify / approve)'),
                onTap: () {
                  Navigator.pop(ctx);
                  _showSecuritySheet(auction);
                },
              ),
            if (auction.status == 'confirmed')
              ListTile(
                leading: const Icon(Icons.payments, color: AppColors.success),
                title: const Text('Release prize payout'),
                subtitle: const Text('Mode, reference & cash denominations'),
                onTap: () {
                  Navigator.pop(ctx);
                  _showPayoutReleaseSheet(auction);
                },
              ),
            ListTile(
              leading: const Icon(Icons.picture_as_pdf_outlined),
              title: const Text('Period Settlement PDF'),
              subtitle: const Text('Preview in 6 languages, print or share'),
              onTap: () {
                Navigator.pop(ctx);
                showChitPeriodReportPreviewSheet(
                  context,
                  groupId: widget.id,
                  auctionId: auction.id,
                  periodNumber: auction.periodNumber,
                );
              },
            ),
            const SizedBox(height: 8),
          ],
        ),
      ),
    );
  }

  Future<void> _showPayoutReleaseSheet(ChitAuction auction) async {
    String paymentMode = 'cash';
    bool deductArrears = true;
    bool waivePenalties = false;
    Map<String, dynamic>? summary;
    try {
      summary = await ref
          .read(chitServiceProvider)
          .payoutSummary(widget.id, auction.id);
    } catch (_) {
      summary = null;
    }
    if (!mounted) return;
    final grossPrize = _asDouble(summary?['grossPrizeAmount']) ??
        auction.prizeAmount ??
        0;
    final initialNet = _asDouble(summary?['remainingPayableAmount']) ??
        _asDouble(summary?['netPayableAmount']) ??
        grossPrize;
    final amountCtrl = TextEditingController(
      text: initialNet > 0 ? initialNet.toStringAsFixed(0) : '',
    );
    final refCtrl = TextEditingController();
    final notesCtrl = TextEditingController();
    Map<int, int> denomCounts = <int, int>{};
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) {
          final arrearsDed = _asDouble(summary?['arrearsDeductedAmount']) ?? 0;
          final penDed = _asDouble(summary?['penaltyDeductedAmount']) ?? 0;
          final netPayable =
              _asDouble(summary?['netPayableAmount']) ?? grossPrize;
          final alreadyPaid = _asDouble(summary?['totalDisbursedAmount']) ?? 0;
          final remainingBal =
              _asDouble(summary?['remainingPayableAmount']) ?? netPayable;
          final nettingLocked = summary?['nettingLocked'] == true;
          final disburseNow =
              double.tryParse(amountCtrl.text.trim()) ?? remainingBal;
          return SingleChildScrollView(
            padding: EdgeInsets.fromLTRB(
              20,
              20,
              20,
              MediaQuery.of(ctx).viewInsets.bottom + 20,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Release Payout — Period ${auction.periodNumber}',
                  style: AppTypography.sectionTitle,
                ),
                const SizedBox(height: 10),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AppColors.background,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Column(
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Text('Gross Prize'),
                          Text('₹${grossPrize.toStringAsFixed(0)}'),
                        ],
                      ),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Text('(-) Arrears Netted (FIFO)'),
                          Text('- ₹${arrearsDed.toStringAsFixed(0)}'),
                        ],
                      ),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Text('(-) Pending Penalties'),
                          Text('- ₹${penDed.toStringAsFixed(0)}'),
                        ],
                      ),
                      const Divider(),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Text(
                            '= Net Payable / Balance',
                            style: TextStyle(fontWeight: FontWeight.w700),
                          ),
                          Text(
                            '₹${netPayable.toStringAsFixed(0)} (Paid ₹${alreadyPaid.toStringAsFixed(0)} · Left ₹${remainingBal.toStringAsFixed(0)})',
                            style: const TextStyle(fontWeight: FontWeight.w700),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                if (!nettingLocked) ...[
                  CheckboxListTile(
                    dense: true,
                    contentPadding: EdgeInsets.zero,
                    value: deductArrears,
                    title: const Text('Auto-deduct unpaid arrears (FIFO)'),
                    onChanged: (val) async {
                      final next = val ?? true;
                      final fresh = await ref
                          .read(chitServiceProvider)
                          .payoutSummary(
                            widget.id,
                            auction.id,
                            deductArrears: next,
                            waivePenalties: waivePenalties,
                          );
                      setLocal(() {
                        deductArrears = next;
                        summary = fresh;
                        final rem = _asDouble(fresh['remainingPayableAmount']) ??
                            grossPrize;
                        amountCtrl.text = rem.toStringAsFixed(0);
                      });
                    },
                  ),
                  CheckboxListTile(
                    dense: true,
                    contentPadding: EdgeInsets.zero,
                    value: waivePenalties,
                    title: const Text('Waive pending penalties'),
                    onChanged: (val) async {
                      final next = val ?? false;
                      final fresh = await ref
                          .read(chitServiceProvider)
                          .payoutSummary(
                            widget.id,
                            auction.id,
                            deductArrears: deductArrears,
                            waivePenalties: next,
                          );
                      setLocal(() {
                        waivePenalties = next;
                        summary = fresh;
                        final rem = _asDouble(fresh['remainingPayableAmount']) ??
                            grossPrize;
                        amountCtrl.text = rem.toStringAsFixed(0);
                      });
                    },
                  ),
                ],
                const SizedBox(height: 10),
                TextField(
                  controller: amountCtrl,
                  keyboardType: TextInputType.number,
                  onChanged: (_) => setLocal(() {}),
                  decoration: const InputDecoration(
                    labelText: 'Disburse Amount Now (₹)',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: paymentMode,
                  decoration: const InputDecoration(labelText: 'Payment Mode'),
                  items: const [
                    DropdownMenuItem(value: 'cash', child: Text('Cash')),
                    DropdownMenuItem(value: 'upi', child: Text('UPI')),
                    DropdownMenuItem(value: 'bank', child: Text('Bank Transfer')),
                    DropdownMenuItem(value: 'cheque', child: Text('Cheque')),
                  ],
                  onChanged: (v) =>
                      setLocal(() => paymentMode = v ?? 'cash'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: refCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Reference No (optional)',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: notesCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Notes (optional)',
                    border: OutlineInputBorder(),
                  ),
                ),
                if (paymentMode == 'cash') ...[
                  const SizedBox(height: 12),
                  CashDenominationCounter(
                    expectedAmount: disburseNow,
                    mode: 'OPTIONAL',
                    counts: denomCounts,
                    onChanged: (next) => setLocal(() => denomCounts = next),
                  ),
                ],
                const SizedBox(height: 16),
                Row(
                  mainAxisAlignment: MainAxisAlignment.end,
                  children: [
                    TextButton(
                      onPressed: () => Navigator.pop(ctx),
                      child: const Text('Cancel'),
                    ),
                    const SizedBox(width: 8),
                    ElevatedButton(
                      onPressed: disburseNow <= 0
                          ? null
                          : () {
                              final breakdown = paymentMode == 'cash'
                                  ? serializeDenominationBreakdown(denomCounts)
                                  : null;
                              final idem =
                                  'payout-${auction.id}-${DateTime.now().millisecondsSinceEpoch}';
                              Navigator.pop(ctx);
                              _runAction(
                                () => ref
                                    .read(chitServiceProvider)
                                    .releasePayout(
                                      widget.id,
                                      auction.id,
                                      paymentMode: paymentMode,
                                      referenceNo: refCtrl.text,
                                      notes: notesCtrl.text,
                                      denominationBreakdown: breakdown,
                                      disburseNowAmount: disburseNow,
                                      deductArrears: deductArrears,
                                      waivePenalties: waivePenalties,
                                      idempotencyKey: idem,
                                    ),
                              );
                            },
                      child: Text(
                        disburseNow < remainingBal
                            ? 'Disburse ₹${disburseNow.toStringAsFixed(0)}'
                            : 'Confirm Release',
                      ),
                    ),
                  ],
                ),
              ],
            ),
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final detail = ref.watch(_detailProvider(widget.id));
    final members = ref.watch(_membersProvider(widget.id));
    final auctions = ref.watch(_auctionsProvider(widget.id));
    final subscriptions = ref.watch(_subscriptionsProvider(widget.id));
    final fmt = ref.watch(currencyFmtProvider);
    final t = T.of(ref);
    // Agreement signing / verification is staff-only (server enforces
    // ['admin','superadmin','developer']); agents can view but not act.
    final currentUser = ref.watch(authControllerProvider).user;
    final isAdmin =
        currentUser != null && currentUser.role != UserRole.agent;

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: Text(t.x('title.chit_detail')),
        centerTitle: true,
        actions: [
          if (detail.valueOrNull != null)
            IconButton(
              icon: const Icon(Icons.forum_outlined),
              tooltip: 'Group Chat & Live Room',
              onPressed: () {
                Navigator.push(
                  context,
                  MaterialPageRoute<void>(
                    builder: (_) => ChitGroupRoomScreen(
                      groupId: widget.id,
                      isStaff: true,
                      groupName: detail.valueOrNull?['name'] as String?,
                    ),
                  ),
                );
              },
            ),
          if (detail.valueOrNull != null)
            PopupMenuButton<String>(
              onSelected: (v) {
                if (v == 'edit') {
                  context.push('/chits/${widget.id}/edit',
                      extra: detail.valueOrNull,);
                } else if (v == 'payment_proofs') {
                  Navigator.push(
                    context,
                    MaterialPageRoute<void>(
                      builder: (_) =>
                          ChitPaymentIntentsScreen(groupId: widget.id),
                    ),
                  );
                } else if (v == 'activate') {
                  _activateGroup();
                } else if (v == 'cancel') {
                  _cancelGroup();
                }
              },
              itemBuilder: (_) => [
                const PopupMenuItem(value: 'edit', child: Text('Edit')),
                const PopupMenuItem(
                    value: 'payment_proofs', child: Text('Payment proofs'),),
                if ((detail.valueOrNull?['status'] as String?) == 'draft')
                  const PopupMenuItem(
                      value: 'activate', child: Text('Activate Group'),),
                const PopupMenuItem(
                    value: 'cancel',
                    child: Text('Cancel Group',
                        style: TextStyle(color: AppColors.danger),),),
              ],
            ),
        ],
      ),
      body: _busy
          ? const Center(child: CircularProgressIndicator())
          : detail.when(
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (e, _) => Center(child: Text(e.toString())),
              data: (group) {
                final status = (group['status'] as String?) ?? 'active';
                return RefreshIndicator(
                  color: AppColors.primary,
                  onRefresh: () async => _refresh(),
                  child: ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      if (_error != null)
                        Container(
                          padding: const EdgeInsets.all(10),
                          margin: const EdgeInsets.only(bottom: 12),
                          decoration: BoxDecoration(
                            color: AppColors.dangerBg,
                            borderRadius:
                                BorderRadius.circular(AppTokens.radius),
                          ),
                          child: Text(_error!,
                              style: AppTypography.caption
                                  .copyWith(color: AppColors.danger),),
                        ),
                      // KPI Row
                      _KpiRow(group: group, fmt: fmt),
                      const SizedBox(height: 16),
                      _ChitDetailTabDock(
                        activeTab: _activeTab,
                        auctionsCount: auctions.valueOrNull?.length ?? 0,
                        membersCount: members.valueOrNull?.length ?? 0,
                        totalMembers:
                            (group['totalMembers'] as num?)?.toInt() ?? 0,
                        t: t,
                        onSelect: (idx) => setState(() => _activeTab = idx),
                      ),
                      const SizedBox(height: 16),
                      if (_activeTab == 0)
                        _OverviewTabSection(
                          group: group,
                          auctions: auctions.valueOrNull ?? const [],
                          fmt: fmt,
                          t: t,
                        )
                      else if (_activeTab == 1)
                        _SectionCard(
                          title: t.x('chit.tab.auctions'),
                          child: auctions.when(
                            loading: () => const Skeleton(
                              height: 100,
                              borderRadius: AppTokens.radius,
                            ),
                            error: (e, _) => Text(e.toString()),
                            data: (list) {
                              if (list.isEmpty) {
                                return Padding(
                                  padding: const EdgeInsets.all(16),
                                  child: Text(
                                    'No auctions yet',
                                    style: AppTypography.caption,
                                  ),
                                );
                              }
                              return Column(
                                children: list.map((a) {
                                  return _AuctionTile(
                                    auction: a,
                                    fmt: fmt,
                                    onPdf: () =>
                                        showChitPeriodReportPreviewSheet(
                                      context,
                                      groupId: widget.id,
                                      auctionId: a.id,
                                      periodNumber: a.periodNumber,
                                    ),
                                    onManage: () {
                                      final m = members.valueOrNull ?? [];
                                      _showAuctionManageSheet(a, group, m);
                                    },
                                    onLive: () {
                                      final m = members.valueOrNull ?? [];
                                      Navigator.push(
                                        context,
                                        MaterialPageRoute<void>(
                                          builder: (_) =>
                                              ChitLiveAuctionScreen(
                                            groupId: widget.id,
                                            auctionId: a.id,
                                            periodNumber: a.periodNumber,
                                            members: m,
                                            isAdmin: true,
                                            chitValue: _asDouble(
                                              group['chitValue'],
                                            ),
                                          ),
                                        ),
                                      ).then((_) => _refresh());
                                    },
                                  );
                                }).toList(),
                              );
                            },
                          ),
                        )
                      else if (_activeTab == 2)
                        _DividendLedgerTabSection(
                          subscriptions:
                              subscriptions.valueOrNull ?? const [],
                          auctions: auctions.valueOrNull ?? const [],
                          fmt: fmt,
                          t: t,
                        )
                      else if (_activeTab == 3)
                        _SectionCard(
                          title: t.x('chit.tab.members'),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              if (status != 'completed' &&
                                  status != 'cancelled')
                                Padding(
                                  padding:
                                      const EdgeInsets.fromLTRB(12, 8, 12, 4),
                                  child: OutlinedButton.icon(
                                    icon: const Icon(
                                      Icons.contacts_outlined,
                                      size: 18,
                                    ),
                                    label: const Text(
                                      'Quick-Add / Pick Contacts',
                                    ),
                                    onPressed: () {
                                      showModalBottomSheet<void>(
                                        context: context,
                                        isScrollControlled: true,
                                        backgroundColor: AppColors.surface,
                                        shape: const RoundedRectangleBorder(
                                          borderRadius: BorderRadius.vertical(
                                            top: Radius.circular(20),
                                          ),
                                        ),
                                        builder: (_) => ContactQuickAddSheet(
                                          groupId: widget.id,
                                          onAdded: _refresh,
                                        ),
                                      );
                                    },
                                  ),
                                ),
                              members.when(
                                loading: () => const Skeleton(
                                  height: 80,
                                  borderRadius: AppTokens.radius,
                                ),
                                error: (e, _) => Padding(
                                  padding: const EdgeInsets.all(12),
                                  child: Text(e.toString()),
                                ),
                                data: (list) {
                                  if (list.isEmpty) {
                                    return Padding(
                                      padding: const EdgeInsets.all(16),
                                      child: Text(
                                        'No members',
                                        style: AppTypography.caption,
                                      ),
                                    );
                                  }
                                  return Column(
                                    children: list
                                        .map(
                                          (m) => _MemberTile(
                                            member: m,
                                            groupStatus: status,
                                            isAdmin: isAdmin,
                                            busy: _busy,
                                            onSign: () =>
                                                _setAgreement(m.id, 'signed'),
                                            onVerify: () => _setAgreement(
                                              m.id,
                                              'verified',
                                            ),
                                            onReject: () => _setAgreement(
                                              m.id,
                                              'rejected',
                                            ),
                                            onEdit: () =>
                                                _showEditMemberSheet(m),
                                          ),
                                        )
                                        .toList(),
                                  );
                                },
                              ),
                            ],
                          ),
                        )
                      else if (_activeTab == 4)
                        _SectionCard(
                          title: t.x('chit.tab.payments'),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Padding(
                                padding:
                                    const EdgeInsets.fromLTRB(12, 8, 12, 4),
                                child: OutlinedButton.icon(
                                  icon: const Icon(
                                    Icons.receipt_long_outlined,
                                    size: 18,
                                  ),
                                  label: const Text('Review Payment Proofs'),
                                  onPressed: () {
                                    Navigator.push(
                                      context,
                                      MaterialPageRoute<void>(
                                        builder: (_) =>
                                            ChitPaymentIntentsScreen(
                                          groupId: widget.id,
                                        ),
                                      ),
                                    );
                                  },
                                ),
                              ),
                              subscriptions.when(
                                loading: () => const Skeleton(
                                  height: 120,
                                  borderRadius: AppTokens.radius,
                                ),
                                error: (e, _) => Text(e.toString()),
                                data: (list) {
                                  if (list.isEmpty) {
                                    return Padding(
                                      padding: const EdgeInsets.all(16),
                                      child: Text(
                                        'No payments yet',
                                        style: AppTypography.caption,
                                      ),
                                    );
                                  }
                                  final settledPeriods =
                                      (auctions.valueOrNull ?? const [])
                                          .where(
                                            (a) =>
                                                a.winnerMemberId != null ||
                                                const [
                                                  'confirmed',
                                                  'completed',
                                                  'paid',
                                                ].contains(a.status),
                                          )
                                          .map((a) => a.periodNumber)
                                          .toSet();
                                  return Column(
                                    children: list.map((s) {
                                      return _SubscriptionTile(
                                        sub: s,
                                        periodSettled: settledPeriods
                                            .contains(s.periodNumber),
                                        fmt: fmt,
                                        onPay: () =>
                                            _showRecordPaymentSheet(s, fmt),
                                        onMiss: () => _markMissed(s.id),
                                      );
                                    }).toList(),
                                  );
                                },
                              ),
                            ],
                          ),
                        )
                      else
                        _StatutoryRegistersTabSection(group: group, t: t),
                      const SizedBox(height: 32),
                    ],
                  ),
                );
              },
            ),
    );
  }
}

// ─── Sub-widgets ─────────────────────────────────────

class _KpiRow extends StatelessWidget {
  const _KpiRow({required this.group, required this.fmt});
  final Map<String, dynamic> group;
  final NumberFormat fmt;

  @override
  Widget build(BuildContext context) {
    double n(dynamic v) => v == null
        ? 0
        : (v is num ? v.toDouble() : double.tryParse(v.toString()) ?? 0);
    final members = (group['members'] as List?)?.length ??
        (group['_count']?['members'] as num?)?.toInt() ??
        0;
    final totalMembers = (group['totalMembers'] as num?)?.toInt() ?? 0;
    final auctionsDone = (group['auctions'] as List?)
            ?.where((dynamic a) => a['status'] == 'completed')
            .length ??
        0;
    final duration = (group['durationMonths'] as num?)?.toInt() ?? 0;

    return LayoutBuilder(
      builder: (context, constraints) {
        final chipWidth =
            constraints.maxWidth >= 600
                ? (constraints.maxWidth - 30) / 4
                : (constraints.maxWidth - 10) / 2;
        return Wrap(
          spacing: 10,
          runSpacing: 10,
          children: [
            _KpiChip(
              width: chipWidth,
              label: 'Chit Value',
              value: fmt.format(n(group['chitValue'])),
              color: AppColors.success,
            ),
            _KpiChip(
              width: chipWidth,
              label: 'Monthly',
              value: fmt.format(n(group['monthlyContrib'])),
              color: AppColors.info,
            ),
            _KpiChip(
              width: chipWidth,
              label: 'Members',
              value: '$members/$totalMembers',
              color: AppColors.warning,
            ),
            _KpiChip(
              width: chipWidth,
              label: 'Auctions',
              value: '$auctionsDone/$duration',
              color: AppColors.purple,
            ),
          ],
        );
      },
    );
  }
}

class _KpiChip extends StatelessWidget {
  const _KpiChip({
    required this.width,
    required this.label,
    required this.value,
    required this.color,
  });
  final double width;
  final String label, value;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: width,
      padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 12),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppTokens.radius),
        boxShadow: AppTokens.shadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(value, style: AppTypography.sectionTitle.copyWith(color: color)),
          const SizedBox(height: 2),
          Text(label, style: AppTypography.caption),
        ],
      ),
    );
  }
}

class _SectionCard extends StatelessWidget {
  const _SectionCard({required this.title, required this.child});
  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppTokens.radius),
        boxShadow: AppTokens.shadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
            child: Text(title, style: AppTypography.sectionTitle),
          ),
          child,
        ],
      ),
    );
  }
}

class _AuctionTile extends StatelessWidget {
  const _AuctionTile({
    required this.auction,
    required this.fmt,
    required this.onManage,
    required this.onLive,
    this.onPdf,
  });
  final ChitAuction auction;
  final NumberFormat fmt;
  final VoidCallback onManage;
  final VoidCallback onLive;
  final VoidCallback? onPdf;

  @override
  Widget build(BuildContext context) {
    final isPending = auction.status == 'pending';
    final dateStr = auction.auctionDate != null
        ? DateFormat('dd MMM yyyy').format(auction.auctionDate!)
        : '—';
    return ListTile(
      dense: true,
      onTap: onManage,
      title: Text('Period ${auction.periodNumber}',
          style: AppTypography.body.copyWith(fontWeight: FontWeight.w600),),
      subtitle: Text('${auction.winnerName ?? "—"} · $dateStr',
          style: AppTypography.caption,),
      trailing: isPending
          ? Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                FilledButton.icon(
                  onPressed: onLive,
                  style: FilledButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    foregroundColor: AppColors.onPrimary,
                    padding:
                        const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                    visualDensity: VisualDensity.compact,
                  ),
                  icon: const Icon(Icons.gavel_rounded, size: 16),
                  label: const Text('Live'),
                ),
                const SizedBox(width: 4),
                IconButton(
                  onPressed: onManage,
                  icon: const Icon(Icons.more_horiz),
                  color: AppColors.primary,
                  tooltip: 'Manage auction',
                ),
              ],
            )
          : Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (onPdf != null)
                  IconButton(
                    onPressed: onPdf,
                    icon: const Icon(Icons.picture_as_pdf_outlined, size: 19),
                    color: AppColors.primary,
                    tooltip: 'Period Settlement PDF',
                    visualDensity: VisualDensity.compact,
                  ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: auction.status == 'completed'
                        ? AppColors.successBg
                        : AppColors.warningBg,
                    borderRadius: BorderRadius.circular(AppTokens.radiusBadge),
                  ),
                  child: Text(
                    auction.status,
                    style: AppTypography.caption.copyWith(
                      color: auction.status == 'completed'
                          ? AppColors.success
                          : AppColors.warning,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ],
            ),
    );
  }
}

class _MemberTile extends StatelessWidget {
  const _MemberTile({
    required this.member,
    required this.groupStatus,
    required this.isAdmin,
    required this.busy,
    required this.onSign,
    required this.onVerify,
    required this.onReject,
    required this.onEdit,
  });
  final ChitMember member;
  final String groupStatus;
  final bool isAdmin;
  final bool busy;
  final VoidCallback onSign;
  final VoidCallback onVerify;
  final VoidCallback onReject;
  final VoidCallback onEdit;

  @override
  Widget build(BuildContext context) {
    final status = member.agreementStatus;
    final draft = groupStatus == 'draft';

    // Agreement status → chip label + colours (or "Won" once settled).
    String label;
    Color fg;
    Color bg;
    if (member.hasWon) {
      label = 'Won';
      fg = AppColors.success;
      bg = AppColors.successBg;
    } else {
      switch (status) {
        case 'verified':
          label = 'Verified';
          fg = AppColors.success;
          bg = AppColors.successBg;
          break;
        case 'signed':
          label = 'Signed';
          fg = AppColors.info;
          bg = AppColors.infoBg;
          break;
        case 'rejected':
          label = 'Rejected';
          fg = AppColors.danger;
          bg = AppColors.dangerBg;
          break;
        default:
          label = 'Pending';
          fg = AppColors.warning;
          bg = AppColors.warningBg;
      }
    }

    // Signing is the pre-condition for activation, so it's only offered while
    // the group is still a draft and the member isn't already finalised/won.
    final canSign = isAdmin && draft && !member.hasWon && status != 'verified';
    final canVerify = isAdmin && draft && status == 'signed';
    final canReject =
        isAdmin && draft && (status == 'signed' || status == 'verified');
    final hasActions = canSign || canVerify || canReject || isAdmin;

    return ListTile(
      dense: true,
      leading: CircleAvatar(
        radius: 16,
        backgroundColor: AppColors.primaryLight,
        child: Text('${member.memberNumber}',
            style: AppTypography.caption.copyWith(
                color: AppColors.primary, fontWeight: FontWeight.w700,),),
      ),
      title: Text(member.customerName, style: AppTypography.body),
      subtitle: Text(member.customerCode, style: AppTypography.caption),
      trailing: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
            decoration: BoxDecoration(
              color: bg,
              borderRadius: BorderRadius.circular(AppTokens.radiusBadge),
            ),
            child: Text(
              label,
              style: AppTypography.caption.copyWith(
                color: fg,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          if (hasActions)
            PopupMenuButton<String>(
              enabled: !busy,
              padding: EdgeInsets.zero,
              icon: Icon(Icons.more_vert,
                  size: 18, color: AppColors.textSecondary,),
              onSelected: (v) {
                if (v == 'sign') onSign();
                if (v == 'verify') onVerify();
                if (v == 'reject') onReject();
                if (v == 'edit') onEdit();
              },
              itemBuilder: (_) => [
                if (isAdmin)
                  const PopupMenuItem(
                      value: 'edit', child: Text('Edit member'),),
                if (canSign)
                  const PopupMenuItem(
                      value: 'sign', child: Text('Mark Agreement Signed'),),
                if (canVerify)
                  const PopupMenuItem(
                      value: 'verify', child: Text('Verify Agreement'),),
                if (canReject)
                  const PopupMenuItem(
                    value: 'reject',
                    child: Text('Reject Agreement',
                        style: TextStyle(color: AppColors.danger),),
                  ),
              ],
            ),
        ],
      ),
    );
  }
}

class _ContributionBreakdown extends StatelessWidget {
  const _ContributionBreakdown({required this.sub, required this.fmt});

  final ChitSubscription sub;
  final NumberFormat fmt;

  @override
  Widget build(BuildContext context) {
    final base = sub.baseDueAmount ?? sub.dueAmount + sub.dividendAmount;
    final netDue = sub.dueAmount + sub.penaltyAmount;
    final rows = <String>[
      'Base ${fmt.format(base)}',
      sub.dividendAmount > 0
          ? 'Dividend -${fmt.format(sub.dividendAmount)}'
          : 'Dividend -',
      sub.penaltyAmount > 0
          ? 'Penalty ${fmt.format(sub.penaltyAmount)}'
          : 'Penalty -',
      'Net due ${fmt.format(netDue)}',
      'Paid ${fmt.format(sub.paidAmount)}',
      'Outstanding ${fmt.format(sub.outstanding)}',
    ];
    return Wrap(
      spacing: 8,
      runSpacing: 4,
      children: rows
          .map(
            (text) => Text(
              text,
              style: AppTypography.caption.copyWith(
                color: AppColors.textSecondary,
              ),
            ),
          )
          .toList(growable: false),
    );
  }
}

class _SubscriptionTile extends StatelessWidget {
  const _SubscriptionTile({
    required this.sub,
    required this.fmt,
    required this.onPay,
    required this.onMiss,
    this.periodSettled = false,
  });
  final ChitSubscription sub;
  final NumberFormat fmt;
  final VoidCallback onPay;
  final VoidCallback onMiss;
  final bool periodSettled;

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    final isDueOrPast =
        periodSettled || !sub.dueDate.isAfter(DateTime(now.year, now.month, now.day, 23, 59, 59));
    final statusBadge = sub.status == 'paid'
        ? ('Paid', AppColors.success, AppColors.successBg)
        : sub.status == 'missed'
            ? ('Missed', AppColors.danger, AppColors.dangerBg)
            : isDueOrPast
                ? ('Pending', AppColors.warningText, AppColors.warningBg)
                : ('Upcoming', AppColors.infoText, AppColors.infoBg);

    return ListTile(
      dense: true,
      title: Text(
        '${sub.memberName} · Period ${sub.periodNumber}',
        style: AppTypography.body.copyWith(fontWeight: FontWeight.w500),
      ),
      subtitle: Padding(
        padding: const EdgeInsets.only(top: 4),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _ContributionBreakdown(sub: sub, fmt: fmt),
            const SizedBox(height: 4),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
              decoration: BoxDecoration(
                color: statusBadge.$3,
                borderRadius: BorderRadius.circular(999),
              ),
              child: Text(
                statusBadge.$1,
                style: AppTypography.tiny.copyWith(
                  color: statusBadge.$2,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ],
        ),
      ),
      trailing: sub.status == 'paid'
          ? const SizedBox.shrink()
          : Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextButton(
                  onPressed: onPay,
                  style: TextButton.styleFrom(
                    foregroundColor: AppColors.primary,
                    padding:
                        const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                    minimumSize: Size.zero,
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                  ),
                  child: const Text('Pay'),
                ),
                if (sub.status != 'missed')
                  TextButton(
                    onPressed: onMiss,
                    style: TextButton.styleFrom(
                      foregroundColor: AppColors.danger,
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 4,
                      ),
                      minimumSize: Size.zero,
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    ),
                    child: const Text('Miss'),
                  ),
              ],
            ),
    );
  }
}

class _ChitDetailTabDock extends StatelessWidget {
  const _ChitDetailTabDock({
    required this.activeTab,
    required this.auctionsCount,
    required this.membersCount,
    required this.totalMembers,
    required this.t,
    required this.onSelect,
  });

  final int activeTab;
  final int auctionsCount;
  final int membersCount;
  final int totalMembers;
  final T t;
  final ValueChanged<int> onSelect;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final tabs = <({IconData icon, String label, String? badge})>[
      (icon: Icons.tune_rounded, label: t.x('chit.tab.overview'), badge: null),
      (
        icon: Icons.gavel_rounded,
        label: t.x('chit.tab.auctions'),
        badge: '$auctionsCount',
      ),
      (
        icon: Icons.account_balance_wallet_outlined,
        label: t.x('chit.tab.ledger'),
        badge: null,
      ),
      (
        icon: Icons.people_outline_rounded,
        label: t.x('chit.tab.members'),
        badge: '$membersCount/$totalMembers',
      ),
      (
        icon: Icons.payments_outlined,
        label: t.x('chit.tab.payments'),
        badge: null,
      ),
      (
        icon: Icons.fact_check_outlined,
        label: t.x('chit.tab.registers'),
        badge: null,
      ),
    ];

    return Container(
      padding: const EdgeInsets.all(6),
      decoration: BoxDecoration(
        color: Color.alphaBlend(
          scheme.primary.withAlpha(20),
          scheme.surface,
        ),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: scheme.outlineVariant),
        boxShadow: AppTokens.shadow,
      ),
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(
          children: List.generate(tabs.length, (i) {
            final item = tabs[i];
            final active = i == activeTab;
            return Padding(
              padding: EdgeInsets.only(right: i == tabs.length - 1 ? 0 : 8),
              child: InkWell(
                borderRadius: BorderRadius.circular(999),
                onTap: () => onSelect(i),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 180),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 14,
                    vertical: 9,
                  ),
                  decoration: BoxDecoration(
                    color: active ? scheme.primary : scheme.surface,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(
                      color: active ? scheme.primary : scheme.outlineVariant,
                      width: 1.2,
                    ),
                    boxShadow: active ? AppTokens.shadow : null,
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        item.icon,
                        size: 16,
                        color: active ? scheme.onPrimary : scheme.onSurface,
                      ),
                      const SizedBox(width: 6),
                      Text(
                        item.label,
                        style: AppTypography.caption.copyWith(
                          color: active ? scheme.onPrimary : scheme.onSurface,
                          fontWeight:
                              active ? FontWeight.w700 : FontWeight.w600,
                        ),
                      ),
                      if (item.badge != null) ...[
                        const SizedBox(width: 6),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 6,
                            vertical: 1,
                          ),
                          decoration: BoxDecoration(
                            color: active
                                ? scheme.onPrimary.withAlpha(46)
                                : scheme.primary.withAlpha(20),
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(
                            item.badge!,
                            style: AppTypography.tiny.copyWith(
                              color:
                                  active ? scheme.onPrimary : scheme.primary,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            );
          }),
        ),
      ),
    );
  }
}

class _OverviewTabSection extends StatelessWidget {
  const _OverviewTabSection({
    required this.group,
    required this.auctions,
    required this.fmt,
    required this.t,
  });

  final Map<String, dynamic> group;
  final List<ChitAuction> auctions;
  final NumberFormat fmt;
  final T t;

  @override
  Widget build(BuildContext context) {
    final winners =
        auctions.where((a) => a.winnerName != null).toList(growable: false);
    final rules = <(String, String)>[
      ('Chit Style', '${group['chitType'] ?? 'unregistered'} · ${group['auctionType'] ?? 'open_manual'}'),
      ('Commission', '${group['commissionPct'] ?? 5}% · ${group['commissionBasis'] ?? 'BID_DISCOUNT'}'),
      ('Dividend Policy', '${group['dividendPolicy'] ?? 'ALL_MEMBERS'} · ${group['dividendDistribution'] ?? 'ADJUST_NEXT_DUE'}'),
      ('Tie Break', '${group['tieBreakRule'] ?? 'EARLIEST_BID'}'),
      if ((group['foremanName'] as String?)?.isNotEmpty == true)
        ('Foreman / Organizer', '${group['foremanName']}'),
    ];
    return Column(
      children: [
        _SectionCard(
          title: t.x('chit.tab.overview'),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              children: rules
                  .map(
                    (row) => Padding(
                      padding: const EdgeInsets.symmetric(vertical: 6),
                      child: Row(
                        children: [
                          Expanded(
                            flex: 2,
                            child: Text(row.$1, style: AppTypography.caption),
                          ),
                          Expanded(
                            flex: 3,
                            child: Text(
                              row.$2,
                              textAlign: TextAlign.end,
                              style: AppTypography.body.copyWith(
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  )
                  .toList(growable: false),
            ),
          ),
        ),
        const SizedBox(height: 16),
        _SectionCard(
          title: 'Winner History (${winners.length})',
          child: winners.isEmpty
              ? Padding(
                  padding: const EdgeInsets.all(16),
                  child: Text('No settled periods yet', style: AppTypography.caption),
                )
              : Column(
                  children: winners
                      .map(
                        (a) => ListTile(
                          dense: true,
                          leading: CircleAvatar(
                            radius: 14,
                            backgroundColor:
                                Theme.of(context).colorScheme.primary.withAlpha(24),
                            child: Text(
                              'P${a.periodNumber}',
                              style: AppTypography.tiny.copyWith(
                                color: Theme.of(context).colorScheme.primary,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                          title: Text(a.winnerName ?? '—', style: AppTypography.body),
                          subtitle: Text(
                            a.dividend != null
                                ? 'Dividend ${fmt.format(a.dividend)}'
                                : a.payoutStatus,
                            style: AppTypography.caption,
                          ),
                          trailing: Text(
                            a.prizeAmount != null
                                ? fmt.format(a.prizeAmount)
                                : '—',
                            style: AppTypography.body.copyWith(
                              fontWeight: FontWeight.w700,
                              color: AppColors.success,
                            ),
                          ),
                        ),
                      )
                      .toList(growable: false),
                ),
        ),
      ],
    );
  }
}

class _DividendLedgerTabSection extends StatelessWidget {
  const _DividendLedgerTabSection({
    required this.subscriptions,
    required this.auctions,
    required this.fmt,
    required this.t,
  });

  final List<ChitSubscription> subscriptions;
  final List<ChitAuction> auctions;
  final NumberFormat fmt;
  final T t;

  @override
  Widget build(BuildContext context) {
    final settledPeriods = auctions
        .where(
          (a) =>
              a.winnerMemberId != null ||
              const ['confirmed', 'completed', 'paid'].contains(a.status),
        )
        .map((a) => a.periodNumber)
        .toSet();
    final now = DateTime.now();

    return _SectionCard(
      title: t.x('chit.tab.ledger'),
      child: subscriptions.isEmpty
          ? Padding(
              padding: const EdgeInsets.all(16),
              child: Text(
                'No subscription ledger entries yet',
                style: AppTypography.caption,
              ),
            )
          : Column(
              children: subscriptions.map((s) {
                final dueOrPast = settledPeriods.contains(s.periodNumber) ||
                    !s.dueDate.isAfter(
                      DateTime(now.year, now.month, now.day, 23, 59, 59),
                    );
                final statusLabel = s.status == 'paid'
                    ? 'Paid'
                    : s.status == 'missed'
                        ? 'Missed'
                        : dueOrPast
                            ? 'Pending'
                            : 'Upcoming';
                return ListTile(
                  dense: true,
                  title: Text(
                    '${s.memberName} · P${s.periodNumber}',
                    style: AppTypography.body
                        .copyWith(fontWeight: FontWeight.w600),
                  ),
                  subtitle: Text(
                    'Due ${fmt.format(s.dueAmount)} · '
                    'Div ${fmt.format(s.dividendAmount)} · '
                    'Paid ${fmt.format(s.paidAmount)}',
                    style: AppTypography.caption,
                  ),
                  trailing: Text(
                    statusLabel,
                    style: AppTypography.caption.copyWith(
                      fontWeight: FontWeight.w700,
                      color: s.status == 'paid'
                          ? AppColors.success
                          : dueOrPast
                              ? AppColors.warningText
                              : AppColors.infoText,
                    ),
                  ),
                );
              }).toList(growable: false),
            ),
    );
  }
}

class _StatutoryRegistersTabSection extends StatelessWidget {
  const _StatutoryRegistersTabSection({
    required this.group,
    required this.t,
  });

  final Map<String, dynamic> group;
  final T t;

  @override
  Widget build(BuildContext context) {
    final chitType = (group['chitType'] as String?) ?? 'unregistered';
    final items = <(String, String)>[
      ('Chit Classification', chitType),
      ('Compliance Status', '${group['complianceStatus'] ?? 'draft'}'),
      if ((group['registrationNo'] as String?)?.isNotEmpty == true)
        ('Registration No', '${group['registrationNo']}'),
      if ((group['registrarOffice'] as String?)?.isNotEmpty == true)
        ('Registrar Office', '${group['registrarOffice']}'),
      if ((group['bylawNo'] as String?)?.isNotEmpty == true)
        ('Bylaw / PSO Ref', '${group['bylawNo']}'),
      if ((group['approvedBankName'] as String?)?.isNotEmpty == true)
        ('Approved Bank', '${group['approvedBankName']}'),
    ];
    return _SectionCard(
      title: t.x('chit.tab.registers'),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (final item in items)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Row(
                  children: [
                    Expanded(
                      flex: 2,
                      child: Text(item.$1, style: AppTypography.caption),
                    ),
                    Expanded(
                      flex: 3,
                      child: Text(
                        item.$2,
                        textAlign: TextAlign.end,
                        style: AppTypography.body
                            .copyWith(fontWeight: FontWeight.w600),
                      ),
                    ),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}
