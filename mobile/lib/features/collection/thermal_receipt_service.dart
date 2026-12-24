/// Isolated Bluetooth ESC/POS thermal receipt layout & formatting helper
/// for the `fieldEnterprise` Android flavor (ILP-REQ-010, ILP-REQ-027).
///
/// NOTE: Never merge Bluetooth permissions into `play` or `playstore` manifests.
/// Non-Latin Indic slips should be rasterized to 1-bit monochrome bitmap via
/// Android Canvas/PdfRenderer at `paperWidthPx` before ESC/POS `GS v 0` send so
/// low-cost thermal printers never print garbled `?????` glyphs.
library;

enum ThermalPaperWidth {
  mm58(widthPx: 384, charsPerLine: 32),
  mm80(widthPx: 576, charsPerLine: 48);

  const ThermalPaperWidth({required this.widthPx, required this.charsPerLine});
  final int widthPx;
  final int charsPerLine;
}

class ThermalReceiptPayload {
  const ThermalReceiptPayload({
    required this.tenantName,
    required this.receiptNo,
    required this.dateLabel,
    required this.customerName,
    required this.maskedId,
    required this.loanCode,
    required this.amountPaidLabel,
    required this.paymentMode,
    required this.balanceLabel,
    required this.agentName,
    this.isDuplicate = false,
    this.isOfflineProvisional = false,
  });

  final String tenantName;
  final String receiptNo;
  final String dateLabel;
  final String customerName;
  final String maskedId;
  final String loanCode;
  final String amountPaidLabel;
  final String paymentMode;
  final String balanceLabel;
  final String agentName;
  final bool isDuplicate;
  final bool isOfflineProvisional;

  List<String> formatPlainLines(ThermalPaperWidth width) {
    final sep = '-' * width.charsPerLine;
    return [
      if (isDuplicate) '*** DUPLICATE / REPRINT ***',
      if (isOfflineProvisional) '*** PROVISIONAL - PENDING SYNC ***',
      tenantName,
      sep,
      'Receipt: $receiptNo',
      'Date: $dateLabel',
      'Borrower: $customerName',
      if (maskedId.isNotEmpty) 'ID: $maskedId',
      'Loan: $loanCode',
      sep,
      'Paid: $amountPaidLabel ($paymentMode)',
      'Balance: $balanceLabel',
      'Agent: $agentName',
      sep,
      'Thank you!',
    ];
  }
}
