import { jsPDF } from 'jspdf';
import type { PackageRouteEntry } from '../services/supabaseSync';

export interface FlexReportPdfStats {
  routeCount: number;
  loaded: number;
  delivered: number;
  failed: number;
  baseTotal: number;
  bonusTotal: number;
  discountTotal?: number;
  grandTotal: number;
  denom: number;
  successRate: number;
}

export interface FlexReportPdfParams {
  periodTitle: string;
  companyScope: string;
  courierName?: string;
  bikeModel?: string;
  paymentInfo?: string;
  fileTag: string;
  routes: PackageRouteEntry[];
  stats: FlexReportPdfStats;
}

export interface GeneratedFlexReportPdf {
  doc: jsPDF;
  blob: Blob;
  fileName: string;
}

function sanitizePdfText(raw: string): string {
  // Mantém letras acentuadas do Português (Latin-1 / Windows-1252) e pontuação básica,
  // removendo emojis/símbolos fora de WinAnsi que quebrariam fontes padrão do PDF.
  return String(raw || '')
    .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/[^\u0020-\u00FF\u2013\u2014\u2022]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function fmtMoney(v: number): string {
  return (
    'R$ ' +
    (Number(v) || 0).toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

function formatDatePt(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  if (!m) return ymd;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  const weekDays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab'];
  return `${m[3]}/${m[2]}/${m[1]} (${weekDays[d.getDay()] || ''})`;
}

function fitTextToWidth(doc: jsPDF, text: string, maxWidth: number): string {
  const clean = sanitizePdfText(text);
  if (doc.getTextWidth(clean) <= maxWidth) return clean;
  let truncated = clean;
  while (truncated.length > 1 && doc.getTextWidth(`${truncated}...`) > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated}...`;
}

export function buildFlexReportPdf(params: FlexReportPdfParams): GeneratedFlexReportPdf {
  const {
    periodTitle,
    companyScope,
    courierName,
    bikeModel,
    paymentInfo,
    fileTag,
    routes,
    stats,
  } = params;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2; // 182mm
  const bottomMargin = 18;

  const now = new Date();
  const emissionDate = now.toLocaleDateString('pt-BR');
  const emissionDateTime = `${emissionDate} as ${now.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;

  // Header
  let y = 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 106, 26); // #FF6A1A
  doc.text('Mochilinha - Prestacao de Contas Flex', marginX, y);

  // Right side courier metadata
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    fitTextToWidth(doc, courierName || 'Entregador Flex', 68),
    pageWidth - marginX,
    y,
    { align: 'right' }
  );

  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(15, 23, 42);
  doc.text('RELATORIO DE ENTREGAS PARA PAGAMENTO', marginX, y);

  if (bikeModel) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(fitTextToWidth(doc, bikeModel, 64), pageWidth - marginX, y, { align: 'right' });
  }

  y += 5.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    fitTextToWidth(doc, `Periodo: ${periodTitle}  ·  Empresa: ${companyScope}`, 124),
    marginX,
    y
  );
  doc.text(`Emissao: ${emissionDate}`, pageWidth - marginX, y, { align: 'right' });

  y += 4;
  doc.setDrawColor(255, 106, 26);
  doc.setLineWidth(0.7);
  doc.line(marginX, y, pageWidth - marginX, y);

  // 4 KPI Cards
  y += 5.5;
  const gap = 3.5;
  const cardW = (contentWidth - gap * 3) / 4; // ~42.875mm
  const cardH = 21;

  const kpis = [
    {
      label: 'ENTREGAS FEITAS',
      value: stats.delivered.toLocaleString('pt-BR'),
      sub: `${stats.loaded.toLocaleString('pt-BR')} carregados`,
      bg: [240, 253, 244] as const,
      border: [134, 239, 172] as const,
      accent: [5, 150, 105] as const,
    },
    {
      label: 'GANHOS ACUMULADOS',
      value: fmtMoney(stats.grandTotal),
      sub:
        (stats.discountTotal || 0) > 0
          ? `Base ${fmtMoney(stats.baseTotal)} - Desc. ${fmtMoney(stats.discountTotal || 0)}`
          : stats.bonusTotal > 0
          ? `Base ${fmtMoney(stats.baseTotal)} + Bonus`
          : `${stats.routeCount} ${stats.routeCount === 1 ? 'rota' : 'rotas'}`,
      bg: [255, 247, 237] as const,
      border: [253, 186, 116] as const,
      accent: [234, 88, 12] as const,
    },
    {
      label: 'NAO ENTREGUES',
      value: stats.failed.toLocaleString('pt-BR'),
      sub: 'Sem sucesso',
      bg: [255, 241, 242] as const,
      border: [253, 164, 175] as const,
      accent: [225, 29, 72] as const,
    },
    {
      label: 'TAXA DE SUCESSO',
      value: `${stats.successRate.toFixed(1)}%`,
      sub: 'Aproveitamento',
      bg: [240, 249, 255] as const,
      border: [125, 211, 252] as const,
      accent: [2, 132, 199] as const,
    },
  ];

  kpis.forEach((kpi, idx) => {
    const cx = marginX + idx * (cardW + gap);
    doc.setFillColor(kpi.bg[0], kpi.bg[1], kpi.bg[2]);
    doc.setDrawColor(kpi.border[0], kpi.border[1], kpi.border[2]);
    doc.setLineWidth(0.35);
    doc.roundedRect(cx, y, cardW, cardH, 2.2, 2.2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, cx + 2.8, y + 5.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(kpi.accent[0], kpi.accent[1], kpi.accent[2]);
    doc.text(fitTextToWidth(doc, kpi.value, cardW - 5.6), cx + 2.8, y + 12.6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(fitTextToWidth(doc, kpi.sub, cardW - 5.6), cx + 2.8, y + 17.8);
  });

  y += cardH + 7;

  // Section header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `DETALHAMENTO DAS ROTAS (${stats.routeCount} ${stats.routeCount === 1 ? 'registro' : 'registros'})`,
    marginX,
    y
  );
  y += 4;

  // Table columns (sum = 182mm)
  const col = {
    dateX: marginX + 1.5,
    companyX: marginX + 33,
    loadedRight: marginX + 94,
    delivRight: marginX + 112,
    failRight: marginX + 130,
    rateRight: marginX + 144,
    bonusRight: marginX + 162,
    totalRight: pageWidth - marginX - 1.5,
  };

  const drawTableHeader = (topY: number) => {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.35);
    doc.rect(marginX, topY, contentWidth, 7.5, 'FD');

    const textY = topY + 5.1;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);

    doc.text('DATA', col.dateX, textY);
    doc.text('EMPRESA / ROTA', col.companyX, textY);
    doc.text('CARREG.', col.loadedRight, textY, { align: 'right' });
    doc.text('ENTREG.', col.delivRight, textY, { align: 'right' });
    doc.text('NAO ENTR.', col.failRight, textY, { align: 'right' });
    doc.text('TAXA', col.rateRight, textY, { align: 'right' });
    doc.text('BONUS', col.bonusRight, textY, { align: 'right' });
    doc.text('TOTAL (R$)', col.totalRight, textY, { align: 'right' });
  };

  if (routes.length === 0) {
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(marginX, y, contentWidth, 16, 2, 2, 'S');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('Nenhuma entrega registrada neste periodo.', pageWidth / 2, y + 9.5, {
      align: 'center',
    });
    y += 22;
  } else {
    drawTableHeader(y);
    y += 7.5;

    const rowHeight = 7.4;

    for (let i = 0; i < routes.length; i++) {
      const r = routes[i];
      if (y + rowHeight > pageHeight - bottomMargin) {
        doc.addPage();
        y = 16;
        drawTableHeader(y);
        y += 7.5;
      }

      const l = Number(r.loadedPackages) || 0;
      const d = Number(r.deliveredPackages) || 0;
      const f = Number(r.failedPackages) || 0;
      const den = l > 0 ? l : d + f;
      const pct = den > 0 ? (d / den) * 100 : 0;
      const bonusVal = Number(r.bonusAmount) || 0;

      if (i % 2 === 1) {
        doc.setFillColor(250, 251, 253);
        doc.rect(marginX, y, contentWidth, rowHeight, 'F');
      }

      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(marginX, y + rowHeight, pageWidth - marginX, y + rowHeight);

      const textY = y + 5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
      doc.text(formatDatePt(r.date), col.dateX, textY);

      const routeDisc = Number(r.discountAmount) || 0;
      const routeTitle =
        routeDisc > 0 ? `${r.routeName || 'Flex'} (-${fmtMoney(routeDisc)})` : r.routeName || 'Flex';
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(fitTextToWidth(doc, routeTitle, 44), col.companyX, textY);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      doc.text(l.toLocaleString('pt-BR'), col.loadedRight, textY, { align: 'right' });

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(5, 150, 105);
      doc.text(d.toLocaleString('pt-BR'), col.delivRight, textY, { align: 'right' });

      doc.setFont('helvetica', f > 0 ? 'bold' : 'normal');
      doc.setTextColor(f > 0 ? 225 : 100, f > 0 ? 29 : 116, f > 0 ? 72 : 139);
      doc.text(f.toLocaleString('pt-BR'), col.failRight, textY, { align: 'right' });

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(`${pct.toFixed(0)}%`, col.rateRight, textY, { align: 'right' });

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(bonusVal > 0 ? 180 : 148, bonusVal > 0 ? 83 : 163, bonusVal > 0 ? 9 : 184);
      doc.text(bonusVal > 0 ? fmtMoney(bonusVal) : '-', col.bonusRight, textY, { align: 'right' });

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(234, 88, 12);
      doc.text(fmtMoney(r.totalAmount), col.totalRight, textY, { align: 'right' });

      y += rowHeight;
    }

    // Totals footer row
    if (y + 8.5 > pageHeight - bottomMargin) {
      doc.addPage();
      y = 16;
    }
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.45);
    doc.rect(marginX, y, contentWidth, 8.2, 'FD');

    const totY = y + 5.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `Total do Periodo (${stats.routeCount} ${stats.routeCount === 1 ? 'rota' : 'rotas'})`,
      col.dateX,
      totY
    );
    doc.text(stats.loaded.toLocaleString('pt-BR'), col.loadedRight, totY, { align: 'right' });

    doc.setTextColor(5, 150, 105);
    doc.text(stats.delivered.toLocaleString('pt-BR'), col.delivRight, totY, { align: 'right' });

    doc.setTextColor(stats.failed > 0 ? 225 : 71, stats.failed > 0 ? 29 : 85, stats.failed > 0 ? 72 : 105);
    doc.text(stats.failed.toLocaleString('pt-BR'), col.failRight, totY, { align: 'right' });

    doc.setTextColor(15, 23, 42);
    doc.text(`${stats.successRate.toFixed(1)}%`, col.rateRight, totY, { align: 'right' });

    doc.setTextColor(180, 83, 9);
    doc.text(stats.bonusTotal > 0 ? fmtMoney(stats.bonusTotal) : '-', col.bonusRight, totY, {
      align: 'right',
    });

    doc.setTextColor(234, 88, 12);
    doc.text(fmtMoney(stats.grandTotal), col.totalRight, totY, { align: 'right' });

    y += 12;
  }

  // PIX / Dados para Pagamento box
  const cleanPix = sanitizePdfText(paymentInfo || '');
  if (cleanPix) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const wrappedPix = doc.splitTextToSize(`Dados para Pagamento / PIX: ${cleanPix}`, contentWidth - 8);
    const boxH = Math.max(11, wrappedPix.length * 4.4 + 5.5);

    if (y + boxH > pageHeight - bottomMargin) {
      doc.addPage();
      y = 16;
    }

    doc.setFillColor(255, 247, 237);
    doc.setDrawColor(253, 186, 116);
    doc.setLineWidth(0.35);
    doc.roundedRect(marginX, y, contentWidth, boxH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(194, 65, 12);
    doc.text(wrappedPix, marginX + 4, y + 6);
  }

  // Footer on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    const footY = pageHeight - 10;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(marginX, footY - 4, pageWidth - marginX, footY - 4);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Relatorio gerado pelo app Mochilinha', marginX, footY);
    doc.text(
      `Emitido em ${emissionDateTime}  ·  Pagina ${p} de ${totalPages}`,
      pageWidth - marginX,
      footY,
      { align: 'right' }
    );
  }

  const fileName = `Relatorio_Flex_${fileTag}.pdf`;
  const blob = doc.output('blob');
  return { doc, blob, fileName };
}
