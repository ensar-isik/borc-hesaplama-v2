import { t } from './state.js';
import { buildCaseFilename, readCaseInfoFromDOM } from './caseManager.js';
import { safeTR } from './utils.js';

const ROBOTO_FONT_URL =
    'https://cdnjs.cloudflare.com/ajax/libs/pdfmake/0.1.66/fonts/Roboto/Roboto-Regular.ttf';

export async function downloadPDF() {
    const { jsPDF } = window.jspdf || window;
    const doc = new jsPDF();

    let fontLoaded = false;
    try {
        const res = await fetch(ROBOTO_FONT_URL);
        if (res.ok) {
            const buffer = await res.arrayBuffer();
            const bytes = new Uint8Array(buffer);
            let binary = '';
            for (let i = 0; i < bytes.byteLength; i++) {
                binary += String.fromCharCode(bytes[i]);
            }
            const base64Font = window.btoa(binary);
            doc.addFileToVFS('Roboto-Regular.ttf', base64Font);
            doc.addFont('Roboto-Regular.ttf', 'Roboto', 'normal');
            doc.setFont('Roboto');
            fontLoaded = true;
        }
    } catch (err) {
        console.warn('PDF font yüklemesi başarısız, safeTR moduna geçiliyor:', err);
    }

    const activeFont = fontLoaded ? 'Roboto' : 'helvetica';
    const encodeText = (str) => (fontLoaded ? str : safeTR(str));
    doc.setFont(activeFont);

    doc.setFontSize(14);
    doc.text(encodeText(t('docTitle').toUpperCase()), 105, 15, { align: 'center' });

    let currentY = 23;
    const caseInfo = readCaseInfoFromDOM();

    if (caseInfo.fullName || caseInfo.details) {
        doc.setFontSize(10);
        if (caseInfo.fullName) {
            doc.text(encodeText(`${t('lblCaseName')}: ${caseInfo.fullName}`), 14, currentY);
            currentY += 6;
        }
        if (caseInfo.details) {
            doc.text(encodeText(`${t('lblCaseDetails')}: ${caseInfo.details}`), 14, currentY);
            currentY += 6;
        }
        currentY += 3;
    }

    ['1', '2'].forEach(num => {
        const tableEl = document.querySelector(`#table-result${num}`);
        if (!tableEl) return;

        if (currentY > 260) {
            doc.addPage();
            currentY = 18;
        }

        doc.setFontSize(11);
        const subTitle = `${num}. ${t('reportTitle')} (${document.getElementById('endDate' + num).value})`;
        doc.text(encodeText(subTitle), 14, currentY);

        doc.autoTable({
            html: `#table-result${num}`,
            startY: currentY + 3,
            styles: { font: activeFont, fontStyle: 'normal' },
            columnStyles: {
                1: { halign: 'right' },
                3: { halign: 'right' }
            },
            didParseCell(data) {
                if (!fontLoaded && data.cell.text) {
                    data.cell.text = data.cell.text.map(txt => safeTR(txt));
                }
            }
        });

        currentY = doc.lastAutoTable.finalY + 10;

        const payTableEl = document.querySelector(`#table-result${num}-payments`);
        if (payTableEl) {
            if (currentY > 260) {
                doc.addPage();
                currentY = 18;
            }
            const payTitle = `-> ${num}. ${t('paymentTitle')}`;
            doc.text(encodeText(payTitle), 14, currentY);

            doc.autoTable({
                html: `#table-result${num}-payments`,
                startY: currentY + 3,
                styles: { font: activeFont, fontStyle: 'normal' },
                columnStyles: {
                    2: { halign: 'right' },
                    3: { halign: 'right' },
                    4: { halign: 'right' },
                    5: { halign: 'right' }
                },
                didParseCell(data) {
                    if (!fontLoaded && data.cell.text) {
                        data.cell.text = data.cell.text.map(txt => safeTR(txt));
                    }
                }
            });
            currentY = doc.lastAutoTable.finalY + 12;
        }
    });

    const instTableEl = document.querySelector('#table-installment');
    if (instTableEl) {
        if (currentY > 240) {
            doc.addPage();
            currentY = 18;
        }
        doc.setFontSize(11);
        doc.text(encodeText(t('sec3Title')), 14, currentY);

        doc.autoTable({
            html: '#table-installment',
            startY: currentY + 3,
            styles: { font: activeFont, fontStyle: 'normal', fontSize: 8 },
            columnStyles: {
                0: { halign: 'center' },
                2: { halign: 'right' },
                3: { halign: 'right' },
                4: { halign: 'right' },
                5: { halign: 'right' },
                6: { halign: 'right' },
                7: { halign: 'right' },
                8: { halign: 'right' }
            },
            didParseCell(data) {
                if (!fontLoaded && data.cell.text) {
                    data.cell.text = data.cell.text.map(txt => safeTR(txt));
                }
            }
        });
    }

    const pdfFilename = caseInfo.fullName
        ? buildCaseFilename(caseInfo.fullName, 'pdf', 'rapor')
        : 'Hesap_Raporu.pdf';
    doc.save(pdfFilename);
}

export function downloadExcel() {
    const XLSXLib = window.XLSX;
    const wb = XLSXLib.utils.book_new();
    const caseInfo = readCaseInfoFromDOM();

    if (caseInfo.fullName || caseInfo.details) {
        const infoSheet = XLSXLib.utils.aoa_to_sheet([
            [t('lblCaseName'), caseInfo.fullName],
            [t('lblCaseDetails'), caseInfo.details]
        ]);
        XLSXLib.utils.book_append_sheet(wb, infoSheet, 'Dosya Bilgileri');
    }

    ['result1', 'result2'].forEach((id, i) => {
        const el = document.querySelector(`#table-${id}`);
        if (!el) return;

        XLSXLib.utils.book_append_sheet(wb, XLSXLib.utils.table_to_sheet(el), 'Hesap Özeti ' + (i + 1));
        const payEl = document.querySelector(`#table-${id}-payments`);
        if (payEl) {
            XLSXLib.utils.book_append_sheet(wb, XLSXLib.utils.table_to_sheet(payEl), 'Tahsilat Detayı ' + (i + 1));
        }
    });

    const instEl = document.querySelector('#table-installment');
    if (instEl) {
        XLSXLib.utils.book_append_sheet(wb, XLSXLib.utils.table_to_sheet(instEl), 'Taksit Planı');
    }

    const excelFilename = caseInfo.fullName
        ? buildCaseFilename(caseInfo.fullName, 'xlsx', 'dokum')
        : 'Hesap_Dokumu.xlsx';
    XLSXLib.writeFile(wb, excelFilename);
}
