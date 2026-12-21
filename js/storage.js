import { state } from './state.js';
import { buildCaseFilename, readCaseInfoFromDOM } from './caseManager.js';
import { cloneDeep } from './utils.js';

const STORAGE_KEY = 'borcHesap_state';

export function readInstallmentConfigFromDOM() {
    const modeEl = document.getElementById('instMode');
    const firstDateEl = document.getElementById('instFirstDate');
    const countEl = document.getElementById('instCount');
    const amountEl = document.getElementById('instAmount');

    return {
        mode: modeEl ? modeEl.value : 'byCount',
        firstDate: firstDateEl ? firstDateEl.value : '',
        count: countEl ? countEl.value : '',
        amount: amountEl ? amountEl.value : '',
        active: Boolean(state.lastInstallmentPlan && state.lastInstallmentPlan.status === 'ok')
    };
}

export function collectAppState() {
    const appState = {
        ratesVersion: state.ratesVersion,
        lang: state.currentLang,
        format: state.currentFormat,
        caseInfo: readCaseInfoFromDOM(),
        installmentConfig: readInstallmentConfigFromDOM(),
        principals: [],
        payments: [],
        d1: document.getElementById('endDate1').value,
        d2: document.getElementById('endDate2').value,
        rateData: state.rateData
    };

    document.querySelectorAll('#principalTable tbody tr').forEach(tr => {
        const select = tr.querySelector('.pType');
        appState.principals.push({
            name: tr.querySelector('.pName').value,
            amount: tr.querySelector('.pAmount').value,
            type: select.value || select.getAttribute('data-val') || 'yasal',
            start: tr.querySelector('.pStart').value
        });
    });

    document.querySelectorAll('#paymentTable tbody tr').forEach(tr => {
        appState.payments.push({
            date: tr.querySelector('.payDate').value,
            amount: tr.querySelector('.payAmount').value,
            desc: tr.querySelector('.payDesc').value
        });
    });

    return appState;
}

export function saveToLocalStorage() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(collectAppState()));
    } catch (err) {
        console.warn('localStorage kaydı başarısız:', err);
    }
}

export function readFromLocalStorage() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch (err) {
        console.warn('localStorage okuma hatası:', err);
        return null;
    }
}

export function clearLocalStorage() {
    localStorage.removeItem(STORAGE_KEY);
}

/**
 * Resmi faiz oranları (rates.json) güncellendiğinde eski localStorage/yedek verisinin
 * yeni resmi oranları ezmesini engeller; kullanıcının kendi eklediği özel oranları korur.
 */
export function mergeSavedRates(officialRates, officialVersion, savedState) {
    const merged = cloneDeep(officialRates);
    if (!savedState || !savedState.rateData) {
        return merged;
    }

    const officialKeys = new Set(Object.keys(officialRates));
    const isSameVersion = savedState.ratesVersion === officialVersion;

    Object.entries(savedState.rateData).forEach(([key, value]) => {
        if (!Array.isArray(value)) return;
        if (!officialKeys.has(key)) {
            merged[key] = cloneDeep(value);
        } else if (isSameVersion) {
            merged[key] = cloneDeep(value);
        }
    });

    return merged;
}

export function exportBackupJSON() {
    const appState = collectAppState();
    const filename = buildCaseFilename(appState.caseInfo.fullName, 'json');
    const dataStr =
        'data:text/json;charset=utf-8,' +
        encodeURIComponent(JSON.stringify(appState, null, 2));
    const dlAnchor = document.createElement('a');
    dlAnchor.setAttribute('href', dataStr);
    dlAnchor.setAttribute('download', filename);
    document.body.appendChild(dlAnchor);
    dlAnchor.click();
    dlAnchor.remove();
}

export function importBackupJSON(file, onSuccess, onError) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const importedState = JSON.parse(e.target.result);
            if (!importedState || typeof importedState !== 'object') {
                throw new Error('Invalid JSON structure');
            }
            onSuccess(importedState);
        } catch (err) {
            onError(err);
        }
    };
    reader.readAsText(file);
}
