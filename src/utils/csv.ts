/**
 * Shared RFC-4180 CSV serialization (with spreadsheet formula-injection neutralization)
 * and CSP-safe print document helpers used by booking, revenue, and stock exports.
 */

export function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) return '""';
  let str = String(val);
  // Neutralize spreadsheet formula triggers on text cells (keep negative numbers numeric)
  if (typeof val !== 'number' && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function downloadCsvFile(filename: string, headers: string[], rows: unknown[][]): void {
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function printHtmlDocument(
  iframeId: string,
  html: string,
  printButtonId = 'tcn-print-doc-btn'
): { ok: boolean; error?: string } {
  try {
    let iframe = document.getElementById(iframeId) as HTMLIFrameElement | null;
    if (!iframe) {
      iframe = document.createElement('iframe');
      iframe.id = iframeId;
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);
    }
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      doc.getElementById(printButtonId)?.addEventListener('click', () => {
        iframe?.contentWindow?.focus();
        iframe?.contentWindow?.print();
      });
      setTimeout(() => {
        try {
          iframe?.contentWindow?.focus();
          iframe?.contentWindow?.print();
        } catch (e) {
          console.warn('[Print Export] iframe focus failed:', e);
        }
      }, 250);
      return { ok: true };
    }
  } catch (err) {
    console.warn('[Print Export] Iframe print fallback:', err);
  }

  const printWindow = window.open('', '_blank');
  if (printWindow) {
    try {
      printWindow.opener = null;
    } catch {
      // Ignore read-only opener
    }
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.document.getElementById(printButtonId)?.addEventListener('click', () => {
      printWindow.focus();
      printWindow.print();
    });
    setTimeout(() => {
      printWindow.focus();
      printWindow.print();
    }, 250);
    return { ok: true };
  }

  return { ok: false, error: 'Please allow popups to print or save as PDF, or press Ctrl+P.' };
}
