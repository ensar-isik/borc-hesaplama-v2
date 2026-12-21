import { getToday, sanitizeFilenamePart } from './utils.js';

export function readCaseInfoFromDOM() {
    const fullNameEl = document.getElementById('caseFullName');
    const detailsEl = document.getElementById('caseDetails');
    return {
        fullName: fullNameEl ? fullNameEl.value.trim() : '',
        details: detailsEl ? detailsEl.value.trim() : ''
    };
}

export function applyCaseInfoToDOM(caseInfo = {}) {
    const fullNameEl = document.getElementById('caseFullName');
    const detailsEl = document.getElementById('caseDetails');
    if (fullNameEl) fullNameEl.value = caseInfo.fullName || '';
    if (detailsEl) detailsEl.value = caseInfo.details || '';
}

export function clearCaseInfoDOM() {
    applyCaseInfoToDOM({ fullName: '', details: '' });
}

/**
 * Ad Soyad + Tarih formatında güvenli dosya adı üretir.
 * Örn: "Ahmet Yılmaz" -> "ahmet_yilmaz_2026-12-21.json"
 */
export function buildCaseFilename(fullName, extension = 'json', suffix = '') {
    const safeName = sanitizeFilenamePart(fullName);
    const today = getToday();
    const base = safeName ? `${safeName}_${today}` : `borc_hesaplama_${today}`;
    const extra = suffix ? `_${sanitizeFilenamePart(suffix)}` : '';
    return `${base}${extra}.${extension}`;
}
