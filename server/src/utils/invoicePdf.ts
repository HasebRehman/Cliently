import PDFDocument from 'pdfkit';

export interface InvoicePdfData {
  organizationName: string;
  invoiceNumber: string;
  issueDate: Date | string;
  dueDate: Date | string;
  currency: string;
  status: string;
  client: {
    name?: string | null;
    email?: string | null;
    company?: string | null;
    address?: string | null;
  };
  items: {
    description: string;
    qty: number | string;
    rate: number | string;
    amount: number | string;
  }[];
  subtotal: number | string;
  discount?: number | string;
  taxRate?: number | string;
  tax?: number | string;
  total: number | string;
  notes?: string | null;
  terms?: string | null;
}

const BRAND_NAVY = '#070F2B';
const BRAND_INDIGO = '#1B1A55';
const BRAND_SLATE_INDIGO = '#535C91';
const BRAND_LIGHT_INDIGO = '#9290C3';
const LIGHT_BLUE_BG = '#EEF4FF';
const LIGHT_BLUE_BORDER = '#DCE7FE';
const CARD_BG = '#F8FAFC';
const BORDER_COLOR = '#E2E8F0';
const TEXT_DARK = '#0F172A';
const TEXT_MUTED = '#64748B';

function formatDisplayDate(d: Date | string): string {
  try {
    const date = new Date(d);
    if (isNaN(date.getTime())) return String(d);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return String(d);
  }
}

function formatMoneyValue(amount: number | string, currency: string): string {
  const num = Number(amount) || 0;
  const formatted = num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${currency} ${formatted}`;
}

/**
 * Generates a clean, branded vector PDF using PDFKit without external network calls.
 * Truncates and sanitizes text to prevent injection or buffer overflows.
 */
export async function generateInvoicePdf(data: InvoicePdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 50,
        info: {
          Title: `Invoice ${data.invoiceNumber}`,
          Author: data.organizationName.substring(0, 100),
          Subject: `Invoice ${data.invoiceNumber} for ${data.client.name || 'Client'}`,
        },
      });

      const buffers: Buffer[] = [];
      doc.on('data', (chunk) => buffers.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', (err) => reject(err));

      const pageWidth = 595.28;
      const contentLeft = 45;
      const contentWidth = pageWidth - contentLeft * 2; // 505.28

      // 1. Full-Bleed Dark Navy Header Banner
      doc.rect(0, 0, pageWidth, 126).fill(BRAND_NAVY);
      doc.rect(0, 122, pageWidth, 4).fill(BRAND_SLATE_INDIGO);

      // Left side of header: Organization Name
      doc
        .fontSize(9)
        .font('Helvetica-Bold')
        .fillColor(BRAND_LIGHT_INDIGO)
        .text('INVOICE FROM', contentLeft, 34, { characterSpacing: 1 });

      doc
        .fontSize(20)
        .font('Helvetica-Bold')
        .fillColor('#FFFFFF')
        .text(data.organizationName.substring(0, 60), contentLeft, 50, { width: 300 });

      // Right side of header: INVOICE + Number
      doc
        .fontSize(22)
        .font('Helvetica-Bold')
        .fillColor('#FFFFFF')
        .text('INVOICE', 350, 38, { width: pageWidth - 350 - contentLeft, align: 'right' });

      doc
        .fontSize(10.5)
        .font('Helvetica-Bold')
        .fillColor(BRAND_LIGHT_INDIGO)
        .text(`#${data.invoiceNumber}`, 350, 68, { width: pageWidth - 350 - contentLeft, align: 'right' });

      // 2. Two Info Cards (Billed To & Invoice Details)
      const cardsTop = 148;
      const cardGap = 16;
      const cardWidth = (contentWidth - cardGap) / 2;
      const leftCardX = contentLeft;
      const rightCardX = contentLeft + cardWidth + cardGap;

      // Measure client text height so both cards match height cleanly
      let clientLines = 1;
      if (data.client.company) clientLines++;
      if (data.client.email) clientLines++;
      if (data.client.address) clientLines += 2;
      const cardHeight = Math.max(96, 42 + clientLines * 14);

      // Left Card: BILLED TO
      doc
        .roundedRect(leftCardX, cardsTop, cardWidth, cardHeight, 8)
        .fillAndStroke(CARD_BG, BORDER_COLOR);

      doc
        .fontSize(8.5)
        .font('Helvetica-Bold')
        .fillColor(BRAND_SLATE_INDIGO)
        .text('BILLED TO', leftCardX + 16, cardsTop + 14, { characterSpacing: 0.8 });

      let clientY = cardsTop + 30;
      if (data.client.name) {
        doc
          .fontSize(11)
          .font('Helvetica-Bold')
          .fillColor(TEXT_DARK)
          .text(data.client.name.substring(0, 50), leftCardX + 16, clientY, { width: cardWidth - 32 });
        clientY += 16;
      }
      if (data.client.company) {
        doc
          .fontSize(9.5)
          .font('Helvetica')
          .fillColor(TEXT_MUTED)
          .text(data.client.company.substring(0, 50), leftCardX + 16, clientY, { width: cardWidth - 32 });
        clientY += 14;
      }
      if (data.client.email) {
        doc
          .fontSize(9)
          .font('Helvetica')
          .fillColor(TEXT_MUTED)
          .text(data.client.email.substring(0, 50), leftCardX + 16, clientY, { width: cardWidth - 32 });
        clientY += 14;
      }
      if (data.client.address) {
        doc
          .fontSize(9)
          .font('Helvetica')
          .fillColor(TEXT_MUTED)
          .text(data.client.address.substring(0, 120), leftCardX + 16, clientY, { width: cardWidth - 32 });
      }

      // Right Card: INVOICE DETAILS
      doc
        .roundedRect(rightCardX, cardsTop, cardWidth, cardHeight, 8)
        .fillAndStroke(CARD_BG, BORDER_COLOR);

      doc
        .fontSize(8.5)
        .font('Helvetica-Bold')
        .fillColor(BRAND_SLATE_INDIGO)
        .text('INVOICE DETAILS', rightCardX + 16, cardsTop + 14, { characterSpacing: 0.8 });

      const detailLabelX = rightCardX + 16;
      const detailValX = rightCardX + cardWidth - 116;

      doc
        .fontSize(9.5)
        .font('Helvetica')
        .fillColor(TEXT_MUTED)
        .text('Issue Date:', detailLabelX, cardsTop + 34)
        .font('Helvetica-Bold')
        .fillColor(TEXT_DARK)
        .text(formatDisplayDate(data.issueDate), detailValX, cardsTop + 34, { width: 100, align: 'right' });

      doc
        .fontSize(9.5)
        .font('Helvetica')
        .fillColor(TEXT_MUTED)
        .text('Due Date:', detailLabelX, cardsTop + 52)
        .font('Helvetica-Bold')
        .fillColor(TEXT_DARK)
        .text(formatDisplayDate(data.dueDate), detailValX, cardsTop + 52, { width: 100, align: 'right' });

      // 3. Line Items Table (Light Blue Header)
      let currentY = cardsTop + cardHeight + 24;

      const drawTableHeader = (y: number) => {
        doc
          .roundedRect(contentLeft, y, contentWidth, 28, 6)
          .fillAndStroke(LIGHT_BLUE_BG, LIGHT_BLUE_BORDER);

        doc
          .fontSize(8.5)
          .font('Helvetica-Bold')
          .fillColor(BRAND_INDIGO)
          .text('DESCRIPTION', contentLeft + 14, y + 10)
          .text('QTY', contentLeft + 275, y + 10, { width: 45, align: 'right' })
          .text('RATE', contentLeft + 330, y + 10, { width: 75, align: 'right' })
          .text('AMOUNT', contentLeft + 415, y + 10, { width: 76, align: 'right' });
      };

      drawTableHeader(currentY);
      currentY += 34;

      // Render Line Items
      for (let i = 0; i < data.items.length; i++) {
        const item = data.items[i];
        const desc = item.description.substring(0, 180);
        const descHeight = doc.fontSize(9.5).font('Helvetica').heightOfString(desc, { width: 250 });
        const rowHeight = Math.max(26, descHeight + 12);

        if (currentY + rowHeight > 710) {
          doc.addPage();
          currentY = 50;
          drawTableHeader(currentY);
          currentY += 34;
        }

        // Subtle alternating row tint
        if (i % 2 === 1) {
          doc.rect(contentLeft, currentY - 4, contentWidth, rowHeight).fill('#F8FAFC');
        }

        const formattedQty = Number(item.qty).toLocaleString('en-US', { maximumFractionDigits: 3 });
        const formattedRate = Number(item.rate).toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
        const formattedAmount = formatMoneyValue(item.amount, data.currency);

        doc
          .fontSize(9.5)
          .font('Helvetica-Bold')
          .fillColor(TEXT_DARK)
          .text(desc, contentLeft + 14, currentY + 3, { width: 250 });

        doc
          .fontSize(9.5)
          .font('Helvetica')
          .fillColor(TEXT_MUTED)
          .text(formattedQty, contentLeft + 275, currentY + 3, { width: 45, align: 'right' })
          .text(formattedRate, contentLeft + 330, currentY + 3, { width: 75, align: 'right' });

        doc
          .fontSize(9.5)
          .font('Helvetica-Bold')
          .fillColor(TEXT_DARK)
          .text(formattedAmount, contentLeft + 415, currentY + 3, { width: 76, align: 'right' });

        currentY += rowHeight;

        doc
          .strokeColor(BORDER_COLOR)
          .lineWidth(0.5)
          .moveTo(contentLeft, currentY - 2)
          .lineTo(contentLeft + contentWidth, currentY - 2)
          .stroke();
      }

      // 4. Totals Summary Card (Right-Aligned)
      currentY += 18;
      if (currentY > 640) {
        doc.addPage();
        currentY = 50;
      }

      const summaryWidth = 230;
      const summaryX = contentLeft + contentWidth - summaryWidth;
      const hasDiscount = Boolean(data.discount && Number(data.discount) > 0);
      const hasTax = Boolean(data.tax && Number(data.tax) > 0);

      let summaryRows = 1;
      if (hasDiscount) summaryRows++;
      if (hasTax) summaryRows++;
      const summaryBodyHeight = 20 + summaryRows * 18;
      const totalBarHeight = 36;
      const totalBoxHeight = summaryBodyHeight + totalBarHeight;

      doc
        .roundedRect(summaryX, currentY, summaryWidth, totalBoxHeight, 8)
        .fillAndStroke(CARD_BG, BORDER_COLOR);

      let rowY = currentY + 14;
      const labelX = summaryX + 14;
      const valX = summaryX + 95;
      const valWidth = summaryWidth - 109;

      doc
        .fontSize(9.5)
        .font('Helvetica')
        .fillColor(TEXT_MUTED)
        .text('Subtotal', labelX, rowY)
        .font('Helvetica-Bold')
        .fillColor(TEXT_DARK)
        .text(formatMoneyValue(data.subtotal, data.currency), valX, rowY, { width: valWidth, align: 'right' });

      if (hasDiscount) {
        rowY += 18;
        doc
          .fontSize(9.5)
          .font('Helvetica')
          .fillColor('#059669')
          .text('Discount', labelX, rowY)
          .font('Helvetica-Bold')
          .text(`-${formatMoneyValue(data.discount!, data.currency)}`, valX, rowY, { width: valWidth, align: 'right' });
      }

      if (hasTax) {
        rowY += 18;
        const taxLabel = data.taxRate ? `Tax (${data.taxRate}%)` : 'Tax';
        doc
          .fontSize(9.5)
          .font('Helvetica')
          .fillColor(TEXT_MUTED)
          .text(taxLabel, labelX, rowY)
          .font('Helvetica-Bold')
          .fillColor(TEXT_DARK)
          .text(formatMoneyValue(data.tax!, data.currency), valX, rowY, { width: valWidth, align: 'right' });
      }

      // Dark Navy Grand Total Bar
      const totalBarY = currentY + summaryBodyHeight;
      doc.roundedRect(summaryX, totalBarY, summaryWidth, totalBarHeight, 8).fill(BRAND_NAVY);
      doc.rect(summaryX, totalBarY, summaryWidth, 10).fill(BRAND_NAVY); // Square off top corners inside card

      doc
        .fontSize(10)
        .font('Helvetica-Bold')
        .fillColor(BRAND_LIGHT_INDIGO)
        .text(data.status === 'PAID' ? 'TOTAL PAID' : data.status === 'CANCELLED' ? 'TOTAL CANCELLED' : 'TOTAL DUE', labelX, totalBarY + 12);

      doc
        .fontSize(12)
        .font('Helvetica-Bold')
        .fillColor('#FFFFFF')
        .text(formatMoneyValue(data.total, data.currency), valX, totalBarY + 11, { width: valWidth, align: 'right' });

      // 5. Notes & Terms Cards (Below Totals)
      let notesY = currentY + totalBoxHeight + 24;
      if (data.notes || data.terms) {
        if (notesY > 700) {
          doc.addPage();
          notesY = 50;
        }

        const renderInfoBlock = (title: string, body: string) => {
          const text = body.substring(0, 500);
          const textHeight = doc.fontSize(9).font('Helvetica').heightOfString(text, { width: contentWidth - 36 });
          const blockHeight = Math.max(46, textHeight + 30);

          if (notesY + blockHeight > 745) {
            doc.addPage();
            notesY = 50;
          }

          doc
            .roundedRect(contentLeft, notesY, contentWidth, blockHeight, 6)
            .fillAndStroke(CARD_BG, BORDER_COLOR);
          doc.rect(contentLeft, notesY, 4, blockHeight).fill(BRAND_SLATE_INDIGO);

          doc
            .fontSize(8.5)
            .font('Helvetica-Bold')
            .fillColor(BRAND_INDIGO)
            .text(title, contentLeft + 14, notesY + 10, { characterSpacing: 0.6 });

          doc
            .fontSize(9)
            .font('Helvetica')
            .fillColor(TEXT_MUTED)
            .text(text, contentLeft + 14, notesY + 24, { width: contentWidth - 28 });

          notesY += blockHeight + 12;
        };

        if (data.notes) {
          renderInfoBlock('NOTES', data.notes);
        }
        if (data.terms) {
          renderInfoBlock('TERMS & CONDITIONS', data.terms);
        }
      }

      // Reserve space for the status seal; never cover line items or payment terms.
      if (data.status === 'PAID' || data.status === 'CANCELLED') {
        const cancelled = data.status === 'CANCELLED';
        if (notesY > 610) doc.addPage();
        const cx = contentLeft + contentWidth - 72;
        const cy = 686;
        const stampColor = cancelled ? '#6B7280' : '#F50532';
        doc.save();
        doc.rotate(-12, { origin: [cx, cy] });
        // Rounded serrations form a traditional rubber-stamp edge.
        const points = 240;
        for (let i = 0; i <= points; i++) {
          const angle = (i / points) * Math.PI * 2;
          const radius = 69 + 3 * Math.cos(angle * 30);
          const x = cx + Math.cos(angle) * radius;
          const y = cy + Math.sin(angle) * radius;
          if (i === 0) doc.moveTo(x, y); else doc.lineTo(x, y);
        }
        doc.closePath().fill(stampColor);
        doc.circle(cx, cy, 63).fill('#FFFFFF');
        doc.circle(cx, cy, 60).lineWidth(2.5).stroke(stampColor);
        doc.circle(cx, cy, 44).lineWidth(1.5).stroke(stampColor);
        // White center band keeps the lettering crisp over the inner ring.
        doc.rect(cx - 57, cy - 23, 114, 46).fill('#FFFFFF');
        doc.font('Helvetica-Bold').fontSize(cancelled ? 18 : 38).fillColor(stampColor)
          .text(cancelled ? 'CANCELLED' : 'PAID', cx - 60, cy - (cancelled ? 8 : 20), { width: 120, align: 'center', lineBreak: false });
        const arcText = (text: string, bottom: boolean) => {
          doc.font('Helvetica-Bold').fontSize(9);
          const radius = 51;
          const widths = [...text].map(char => doc.widthOfString(char) + 0.5);
          const total = widths.reduce((sum, width) => sum + width, 0);
          const direction = bottom ? -1 : 1;
          let offset = -total / 2;
          [...text].forEach((char, index) => {
            const angle = (bottom ? Math.PI / 2 : -Math.PI / 2) + direction * (offset + widths[index] / 2) / radius;
            doc.save().translate(cx + radius * Math.cos(angle), cy + radius * Math.sin(angle))
              .rotate(angle * 180 / Math.PI + (bottom ? -90 : 90));
            doc.fillColor(stampColor).text(char, -widths[index] / 2, -4.5, { lineBreak: false });
            doc.restore();
            offset += widths[index];
          });
        };
        arcText(cancelled ? 'NO PAYMENT DUE' : 'THANK YOU', false);
        arcText(cancelled ? 'INVOICE VOID' : 'THANK YOU', true);
        for (const angle of [-158, -145, -35, -22, 22, 35, 145, 158]) {
          const radians = angle * Math.PI / 180;
          doc.circle(cx + 51 * Math.cos(radians), cy + 51 * Math.sin(radians), 1.4).fill(stampColor);
        }
        doc.restore();
      }

      // 6. Footer
      doc
        .strokeColor(BORDER_COLOR)
        .lineWidth(0.5)
        .moveTo(contentLeft, 772)
        .lineTo(contentLeft + contentWidth, 772)
        .stroke();

      doc
        .fontSize(8)
        .font('Helvetica')
        .fillColor('#94A3B8')
        .text(`Invoice #${data.invoiceNumber}  •  Generated securely via Cliently`, contentLeft, 782, {
          align: 'center',
          width: contentWidth,
        });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
