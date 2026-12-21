export function getToday() {
    return new Date().toISOString().split('T')[0];
}

export function addMonthsKeepDay(isoDateStr, monthsToAdd) {
    if (!isoDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(isoDateStr)) return null;
    const [year, month, day] = isoDateStr.split('-').map(Number);
    const totalMonths = (month - 1) + monthsToAdd;
    const targetYear = year + Math.floor(totalMonths / 12);
    const targetMonth = ((totalMonths % 12) + 12) % 12 + 1;
    const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
    const targetDay = Math.min(day, daysInTargetMonth);
    const mm = String(targetMonth).padStart(2, '0');
    const dd = String(targetDay).padStart(2, '0');
    return `${targetYear}-${mm}-${dd}`;
}

export function safeTR(str) {
    if (!str) return '';
    return str.toString()
        .replace(/Ğ/g, 'G').replace(/ğ/g, 'g')
        .replace(/Ü/g, 'U').replace(/ü/g, 'u')
        .replace(/Ş/g, 'S').replace(/ş/g, 's')
        .replace(/İ/g, 'I').replace(/ı/g, 'i')
        .replace(/Ö/g, 'O').replace(/ö/g, 'o')
        .replace(/Ç/g, 'C').replace(/ç/g, 'c');
}

export function sanitizeFilenamePart(str) {
    return safeTR(str || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
}

export function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return str.toString()
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function parseNum(str, format = 'tr-TR') {
    if (typeof str === 'number') return Number.isFinite(str) ? parseFloat(str.toFixed(2)) : 0;
    if (!str) return 0;
    let clean = str.toString().trim();
    if (format === 'tr-TR') {
        clean = clean.replace(/\./g, '').replace(',', '.');
    } else {
        clean = clean.replace(/,/g, '');
    }
    const parsed = parseFloat(clean);
    return Number.isFinite(parsed) ? parseFloat(parsed.toFixed(2)) : 0;
}

export function formatNum(num, format = 'tr-TR') {
    const safe = Number.isFinite(num) ? num : 0;
    return safe.toLocaleString(format, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

export function formatAmountInput(el, format = 'tr-TR') {
    const digits = el.value.replace(/\D/g, '');
    if (!digits) {
        el.value = '';
        return;
    }
    el.value = (parseInt(digits, 10) / 100).toLocaleString(format, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

export function cloneDeep(obj) {
    return JSON.parse(JSON.stringify(obj));
}
