import React from 'react';
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer';
import { getPdfBoldStyle, getPdfFontFamily } from '@/lib/reports/pdfFonts';

export type NidhiPdfColumn = {
  label: string;
  align?: 'left' | 'right' | 'center';
  weight?: number;
};

export type NidhiPdfKpi = {
  label: string;
  value: string;
  sub?: string;
};

export type NidhiPdfSection = {
  title: string;
  subtitle?: string;
  columns: NidhiPdfColumn[];
  rows: string[][];
  totalsRow?: string[];
  emptyMessage?: string;
};

export type NidhiPdfReportSpec = {
  companyName: string;
  branchLabel: string;
  reportTitle: string;
  reportCode?: string;
  asOfDate: string;
  generatedAt: string;
  language?: string | null;
  watermarkLabel?: string | null;
  metaPairs?: Array<{ label: string; value: string }>;
  kpis?: NidhiPdfKpi[];
  sections: NidhiPdfSection[];
  footerNote?: string;
  orientation?: 'portrait' | 'landscape';
};

const PALETTE = {
  ink: '#0F172A',
  inkSoft: '#334155',
  muted: '#64748B',
  primary: '#1E3A5F',
  primaryDark: '#102A43',
  primarySoft: '#EDF2F7',
  accent: '#0F766E',
  accentSoft: '#ECFDF5',
  border: '#CBD5E1',
  borderLight: '#E2E8F0',
  stripe: '#F8FAFC',
  warnBg: '#FEF3C7',
  warnText: '#92400E',
  white: '#FFFFFF',
};

function makeStyles(fontFamily: ReturnType<typeof getPdfFontFamily>, boldStyle: ReturnType<typeof getPdfBoldStyle>) {
  return StyleSheet.create({
    page: {
      fontFamily,
      fontSize: 7.5,
      color: PALETTE.ink,
      paddingTop: 28,
      paddingBottom: 38,
      paddingHorizontal: 26,
      backgroundColor: PALETTE.white,
    },
    headerBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      paddingBottom: 10,
      marginBottom: 10,
      borderBottomWidth: 1.5,
      borderBottomColor: PALETTE.primary,
    },
    brandBlock: {
      maxWidth: '62%',
    },
    companyName: {
      ...boldStyle,
      fontSize: 13.5,
      color: PALETTE.primaryDark,
      letterSpacing: 0.2,
    },
    branchText: {
      fontSize: 8,
      color: PALETTE.muted,
      marginTop: 2,
    },
    reportTitle: {
      ...boldStyle,
      fontSize: 11,
      color: PALETTE.ink,
      marginTop: 6,
    },
    headerRight: {
      alignItems: 'flex-end',
      maxWidth: '36%',
    },
    watermarkPill: {
      backgroundColor: PALETTE.warnBg,
      color: PALETTE.warnText,
      borderRadius: 4,
      paddingHorizontal: 6,
      paddingVertical: 2.5,
      fontSize: 6.5,
      ...boldStyle,
      marginBottom: 4,
    },
    metaLine: {
      fontSize: 7.2,
      color: PALETTE.inkSoft,
      marginTop: 1.5,
      textAlign: 'right',
    },
    metaGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      backgroundColor: PALETTE.primarySoft,
      borderWidth: 0.75,
      borderColor: PALETTE.borderLight,
      borderRadius: 5,
      paddingVertical: 6,
      paddingHorizontal: 10,
      marginBottom: 10,
      gap: 10,
    },
    metaCell: {
      minWidth: '22%',
      flexGrow: 1,
    },
    metaCellLabel: {
      fontSize: 6.2,
      color: PALETTE.muted,
      textTransform: 'uppercase',
    },
    metaCellValue: {
      ...boldStyle,
      fontSize: 8,
      color: PALETTE.ink,
      marginTop: 1.5,
    },
    kpiRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginBottom: 12,
    },
    kpiCard: {
      flexGrow: 1,
      flexBasis: '22%',
      borderWidth: 0.75,
      borderColor: PALETTE.border,
      borderRadius: 5,
      paddingVertical: 6,
      paddingHorizontal: 8,
      backgroundColor: PALETTE.stripe,
    },
    kpiLabel: {
      fontSize: 6.3,
      color: PALETTE.muted,
      textTransform: 'uppercase',
    },
    kpiValue: {
      ...boldStyle,
      fontSize: 10.5,
      color: PALETTE.primaryDark,
      marginTop: 2,
    },
    kpiSub: {
      fontSize: 6.2,
      color: PALETTE.accent,
      marginTop: 1,
    },
    section: {
      marginBottom: 12,
    },
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      marginBottom: 4,
    },
    sectionTitle: {
      ...boldStyle,
      fontSize: 9,
      color: PALETTE.primaryDark,
    },
    sectionSubtitle: {
      fontSize: 6.8,
      color: PALETTE.muted,
    },
    table: {
      borderWidth: 0.75,
      borderColor: PALETTE.border,
      borderRadius: 3,
      overflow: 'hidden',
    },
    thead: {
      flexDirection: 'row',
      backgroundColor: PALETTE.primaryDark,
      borderBottomWidth: 0.75,
      borderBottomColor: PALETTE.primaryDark,
    },
    tr: {
      flexDirection: 'row',
      borderBottomWidth: 0.5,
      borderBottomColor: PALETTE.borderLight,
      backgroundColor: PALETTE.white,
    },
    trStripe: {
      backgroundColor: PALETTE.stripe,
    },
    trTotal: {
      flexDirection: 'row',
      backgroundColor: PALETTE.accentSoft,
      borderTopWidth: 1,
      borderTopColor: PALETTE.accent,
    },
    thCell: {
      paddingVertical: 4.5,
      paddingHorizontal: 4,
      color: PALETTE.white,
      ...boldStyle,
      fontSize: 6.6,
    },
    tdCell: {
      paddingVertical: 3.8,
      paddingHorizontal: 4,
      fontSize: 6.8,
      color: PALETTE.ink,
    },
    tdTotal: {
      paddingVertical: 4.5,
      paddingHorizontal: 4,
      fontSize: 7,
      ...boldStyle,
      color: PALETTE.primaryDark,
    },
    emptyBox: {
      paddingVertical: 10,
      paddingHorizontal: 8,
      textAlign: 'center',
      color: PALETTE.muted,
      fontSize: 7.5,
      backgroundColor: PALETTE.stripe,
    },
    footer: {
      position: 'absolute',
      bottom: 14,
      left: 26,
      right: 26,
      borderTopWidth: 0.5,
      borderTopColor: PALETTE.border,
      paddingTop: 5,
      flexDirection: 'row',
      justifyContent: 'space-between',
      fontSize: 6.5,
      color: PALETTE.muted,
    },
    signRow: {
      marginTop: 18,
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: 24,
    },
    signBox: {
      flexGrow: 1,
      borderTopWidth: 0.75,
      borderTopColor: PALETTE.inkSoft,
      paddingTop: 4,
      alignItems: 'center',
      fontSize: 7,
      color: PALETTE.inkSoft,
    },
  });
}

function humanizeHeader(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (m) => m.toUpperCase())
    .trim();
}

function looksNumeric(val: string): boolean {
  const s = val.trim();
  if (!s || s === '-' || s === '—') return false;
  return /^-?(?:₹|INR\s*)?[\d,]+(?:\.\d+)?%?$/.test(s);
}

export function inferColumnAlignments(headers: string[], rows: string[][]): NidhiPdfColumn[] {
  return headers.map((h, idx) => {
    const sample = rows.slice(0, 15).map((r) => r[idx] ?? '').filter((v) => v && v !== '-' && v !== '—');
    const numericCount = sample.filter(looksNumeric).length;
    const isNum = sample.length > 0 && numericCount >= Math.ceil(sample.length * 0.7);
    const label = humanizeHeader(h);
    const weight = Math.min(2.4, Math.max(0.75, label.length / 10));
    return {
      label,
      align: isNum ? 'right' : 'left',
      weight,
    };
  });
}

export function NidhiReportPdfDocument({ spec }: { spec: NidhiPdfReportSpec }) {
  const fontFamily = getPdfFontFamily(spec.language ?? 'en');
  const boldStyle = getPdfBoldStyle(spec.language ?? 'en');
  const styles = makeStyles(fontFamily, boldStyle);

  const maxCols = spec.sections.reduce((m, s) => Math.max(m, s.columns.length), 0);
  const orientation = spec.orientation ?? (maxCols >= 8 ? 'landscape' : 'portrait');

  return (
    <Document
      title={`${spec.reportTitle} - ${spec.asOfDate}`}
      author={spec.companyName}
      subject={spec.reportCode ?? spec.reportTitle}
    >
      <Page size="A4" orientation={orientation} style={styles.page}>
        <View style={styles.headerBar} fixed>
          <View style={styles.brandBlock}>
            <Text style={styles.companyName}>{spec.companyName}</Text>
            <Text style={styles.branchText}>{spec.branchLabel}</Text>
            <Text style={styles.reportTitle}>{spec.reportTitle}</Text>
          </View>
          <View style={styles.headerRight}>
            {spec.watermarkLabel ? <Text style={styles.watermarkPill}>{spec.watermarkLabel}</Text> : null}
            {spec.reportCode ? <Text style={styles.metaLine}>Ref: {spec.reportCode}</Text> : null}
            <Text style={styles.metaLine}>As of: {spec.asOfDate}</Text>
            <Text style={styles.metaLine}>Generated: {spec.generatedAt}</Text>
          </View>
        </View>

        {spec.metaPairs && spec.metaPairs.length > 0 ? (
          <View style={styles.metaGrid}>
            {spec.metaPairs.map((pair, i) => (
              <View key={i} style={styles.metaCell}>
                <Text style={styles.metaCellLabel}>{pair.label}</Text>
                <Text style={styles.metaCellValue}>{pair.value || '—'}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {spec.kpis && spec.kpis.length > 0 ? (
          <View style={styles.kpiRow}>
            {spec.kpis.map((kpi, i) => (
              <View key={i} style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>{kpi.label}</Text>
                <Text style={styles.kpiValue}>{kpi.value}</Text>
                {kpi.sub ? <Text style={styles.kpiSub}>{kpi.sub}</Text> : null}
              </View>
            ))}
          </View>
        ) : null}

        {spec.sections.map((section, sIdx) => {
          const totalWeight = section.columns.reduce((sum, c) => sum + (c.weight ?? 1), 0) || 1;
          const colWidths = section.columns.map((c) => `${(((c.weight ?? 1) / totalWeight) * 100).toFixed(2)}%`);
          return (
            <View key={sIdx} style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>{section.title}</Text>
                {section.subtitle ? <Text style={styles.sectionSubtitle}>{section.subtitle}</Text> : null}
              </View>
              <View style={styles.table}>
                <View style={styles.thead} fixed>
                  {section.columns.map((col, cIdx) => (
                    <View key={cIdx} style={{ width: colWidths[cIdx] }}>
                      <Text style={[styles.thCell, { textAlign: col.align ?? 'left' }]}>{col.label}</Text>
                    </View>
                  ))}
                </View>
                {section.rows.length === 0 ? (
                  <Text style={styles.emptyBox}>{section.emptyMessage ?? 'No records found for the selected date and branch.'}</Text>
                ) : (
                  section.rows.map((row, rIdx) => (
                    <View key={rIdx} style={[styles.tr, rIdx % 2 === 1 ? styles.trStripe : {}]} wrap={false}>
                      {section.columns.map((col, cIdx) => (
                        <View key={cIdx} style={{ width: colWidths[cIdx] }}>
                          <Text style={[styles.tdCell, { textAlign: col.align ?? 'left' }]}>{row[cIdx] ?? ''}</Text>
                        </View>
                      ))}
                    </View>
                  ))
                )}
                {section.totalsRow ? (
                  <View style={styles.trTotal} wrap={false}>
                    {section.columns.map((col, cIdx) => (
                      <View key={cIdx} style={{ width: colWidths[cIdx] }}>
                        <Text style={[styles.tdTotal, { textAlign: col.align ?? 'left' }]}>{section.totalsRow?.[cIdx] ?? ''}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            </View>
          );
        })}

        <View style={styles.signRow} wrap={false}>
          <View style={styles.signBox}>
            <Text>Prepared By (Maker)</Text>
          </View>
          <View style={styles.signBox}>
            <Text>Verified By (Checker)</Text>
          </View>
          <View style={styles.signBox}>
            <Text>Authorized Signatory</Text>
          </View>
        </View>

        <View style={styles.footer} fixed>
          <Text>{spec.footerNote ?? `${spec.companyName} · Confidential Financial Record`}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export async function renderNidhiReportPdfBuffer(spec: NidhiPdfReportSpec): Promise<Uint8Array> {
  const buf = await renderToBuffer(<NidhiReportPdfDocument spec={spec} />);
  return new Uint8Array(buf);
}
