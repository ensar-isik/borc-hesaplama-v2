import { state, t } from './state.js';
import { calculateDebt, stepCalc } from './calculator.js';
import {
    calculateInstallmentsByAmount,
    calculateInstallmentsByCount
} from './installment.js';
import { applyCaseInfoToDOM, clearCaseInfoDOM } from './caseManager.js';
import { addMonthsKeepDay, formatAmountInput, formatNum, getToday, parseNum } from './utils.js';
import {
    addPaymentRow,
    addPrincipalRow,
    applyLanguageToUI,
    reformatAllInputs,
    renderInstallmentPlan,
    renderResult,
    syncInstallmentModeUI,
    updateInterestSelectors
} from './ui.js';
import { initModal, showModal } from './modal.js';
import {
    clearLocalStorage,
    exportBackupJSON,
    importBackupJSON,
    mergeSavedRates,
    readFromLocalStorage,
    saveToLocalStorage
} from './storage.js';
import { downloadExcel, downloadPDF } from './exporter.js';

let officialRatesCache = {};

function refreshSelectors() {
    updateInterestSelectors({
        onEditRate: (key) => showModal(key),
        onDeleteRate: (key) => {
            delete state.rateData[key];
            refreshSelectors();
            calculate();
        }
    });
}

function readPrincipalsFromDOM() {
    const items = [];
    document.querySelectorAll('#principalTable tbody tr').forEach(tr => {
        const amt = parseNum(tr.querySelector('.pAmount').value, state.currentFormat);
        if (amt > 0) {
            items.push({
                name: tr.querySelector('.pName').value || t('btnManual'),
                amount: amt,
                type: tr.querySelector('.pType').value,
                startDate: new Date(tr.querySelector('.pStart').value)
            });
        }
    });
    return items;
}

function readPaymentsFromDOM() {
    const payments = [];
    document.querySelectorAll('#paymentTable tbody tr').forEach(tr => {
        const amt = parseNum(tr.querySelector('.payAmount').value, state.currentFormat);
        const dt = new Date(tr.querySelector('.payDate').value);
        const desc = tr.querySelector('.payDesc').value || t('defaultPayDesc');
        if (amt > 0 && !Number.isNaN(dt.getTime())) {
            payments.push({ date: dt, amount: amt, desc });
        }
    });
    return payments;
}

function calculateInstallments({ silent = false } = {}) {
    const mode = document.getElementById('instMode').value;
    const firstDateStr = document.getElementById('instFirstDate').value;
    const rawItems = readPrincipalsFromDOM();
    const rawPayments = readPaymentsFromDOM();

    let plan;
    if (mode === 'byCount') {
        const count = document.getElementById('instCount').value;
        plan = calculateInstallmentsByCount({
            rawItems,
            rawPayments,
            firstDateStr,
            count,
            rateData: state.rateData,
            locale: state.currentFormat
        });
    } else {
        const fixedAmount = parseNum(document.getElementById('instAmount').value, state.currentFormat);
        plan = calculateInstallmentsByAmount({
            rawItems,
            rawPayments,
            firstDateStr,
            fixedAmount,
            rateData: state.rateData,
            locale: state.currentFormat
        });
    }

    if (silent && plan.status === 'error') {
        state.lastInstallmentPlan = null;
        renderInstallmentPlan(null);
        return;
    }

    state.lastInstallmentPlan = plan;
    renderInstallmentPlan(plan);
    saveToLocalStorage();
}

function clearInstallmentPlan() {
    state.lastInstallmentPlan = null;
    renderInstallmentPlan(null);
    saveToLocalStorage();
}

function calculate() {
    const items = readPrincipalsFromDOM();
    const payments = readPaymentsFromDOM();

    const d1 = new Date(document.getElementById('endDate1').value);
    const d2 = new Date(document.getElementById('endDate2').value);

    const res1 = calculateDebt(items, payments, d1, state.rateData, state.currentFormat);
    const res2 = calculateDebt(items, payments, d2, state.rateData, state.currentFormat);

    renderResult(res1, d1, 'result1');
    renderResult(res2, d2, 'result2');

    // Aktif bir taksit planı varsa alacak/ödeme değişikliğinde anlık güncelle
    if (state.lastInstallmentPlan) {
        calculateInstallments({ silent: true });
    }

    saveToLocalStorage();
}

function runLabCalc() {
    const p = parseNum(document.getElementById('labPrincipal').value, state.currentFormat);
    const type = document.getElementById('labType').value;
    const start = new Date(document.getElementById('labStart').value);
    const end = new Date(document.getElementById('labEnd').value);
    const resultEl = document.getElementById('labResult');

    if (p > 0 && !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end > start) {
        const interest = stepCalc(p, start, end, type, state.rateData);
        resultEl.value = formatNum(interest, state.currentFormat);
    } else {
        resultEl.value = '';
    }
}

function addLabResultToMain() {
    const res = parseNum(document.getElementById('labResult').value, state.currentFormat);
    if (res > 0) {
        addPrincipalRow({
            name: t('earnedInterest'),
            amount: res,
            type: 'faizsiz',
            lockType: true,
            customDate: document.getElementById('labEnd').value,
            onUpdateSelectors: refreshSelectors
        });
        calculate();
    }
}

function addDefaultPrincipals() {
    addPrincipalRow({ name: t('btnMainClaim'), onUpdateSelectors: refreshSelectors });
    addPrincipalRow({ name: t('btnAttFee'), onUpdateSelectors: refreshSelectors });
    addPrincipalRow({ name: t('btnCourtExp'), onUpdateSelectors: refreshSelectors });
}

function restoreInstallmentConfig(cfg, savedFormat) {
    const defaultFirstDate = addMonthsKeepDay(getToday(), 1) || getToday();
    document.getElementById('instMode').value = cfg?.mode === 'byAmount' ? 'byAmount' : 'byCount';
    document.getElementById('instFirstDate').value = cfg?.firstDate || defaultFirstDate;
    document.getElementById('instCount').value = cfg?.count || '6';

    const amtVal = parseNum(cfg?.amount, savedFormat);
    document.getElementById('instAmount').value = amtVal > 0 ? formatNum(amtVal, state.currentFormat) : '';

    syncInstallmentModeUI();
}

function restoreAppState(savedState) {
    const savedFormat = savedState.format || state.currentFormat;
    if (savedState.lang && state.i18n[savedState.lang]) {
        state.currentLang = savedState.lang;
    }
    if (savedState.format === 'tr-TR' || savedState.format === 'en-US') {
        state.currentFormat = savedState.format;
    }

    applyLanguageToUI();
    applyCaseInfoToDOM(savedState.caseInfo || {});
    restoreInstallmentConfig(savedState.installmentConfig, savedFormat);

    document.getElementById('endDate1').value = savedState.d1 || getToday();
    document.getElementById('endDate2').value = savedState.d2 || getToday();

    document.querySelector('#principalTable tbody').innerHTML = '';
    (savedState.principals || []).forEach(p => {
        addPrincipalRow({
            name: p.name,
            amount: parseNum(p.amount, savedFormat),
            type: p.type,
            lockType: false,
            customDate: p.start
        });
    });

    document.querySelector('#paymentTable tbody').innerHTML = '';
    (savedState.payments || []).forEach(p => {
        const payAmt = parseNum(p.amount, savedFormat);
        addPaymentRow({
            date: p.date,
            amount: payAmt > 0 ? formatNum(payAmt, state.currentFormat) : '',
            desc: p.desc
        });
    });

    state.lastInstallmentPlan = null;
    renderInstallmentPlan(null);
    refreshSelectors();
    calculate();

    if (savedState.installmentConfig?.active) {
        calculateInstallments({ silent: true });
    }
}

function toggleLanguage() {
    state.currentLang = state.currentLang === 'tr' ? 'en' : 'tr';
    applyLanguageToUI();
    refreshSelectors();
    calculate();
    if (state.lastInstallmentPlan) {
        calculateInstallments({ silent: false });
    }
}

function toggleFormat() {
    const previousFormat = state.currentFormat;
    state.currentFormat = state.currentFormat === 'tr-TR' ? 'en-US' : 'tr-TR';
    reformatAllInputs(previousFormat, state.currentFormat);
    applyLanguageToUI();
    runLabCalc();
    calculate();
    if (state.lastInstallmentPlan) {
        calculateInstallments({ silent: false });
    }
}

function addNewInterestType() {
    const nameInput = document.getElementById('newInterestName');
    const name = nameInput.value.trim().toLowerCase().replace(/\s+/g, '_');
    if (!name || state.rateData[name]) {
        alert(t('validNameErr'));
        return;
    }
    state.rateData[name] = [{ date: getToday(), rate: 0.09 }];
    refreshSelectors();
    showModal(name);
    nameInput.value = '';
}

function clearAll() {
    if (!confirm(t('clearConfirm'))) return;
    clearLocalStorage();
    clearCaseInfoDOM();
    state.lastInstallmentPlan = null;
    renderInstallmentPlan(null);

    document.querySelector('#principalTable tbody').innerHTML = '';
    document.querySelector('#paymentTable tbody').innerHTML = '';
    document.getElementById('result1').innerHTML = '';
    document.getElementById('result2').innerHTML = '';
    document.getElementById('endDate1').value = getToday();
    document.getElementById('endDate2').value = getToday();
    document.getElementById('instFirstDate').value = addMonthsKeepDay(getToday(), 1) || getToday();
    document.getElementById('instCount').value = '6';
    document.getElementById('instAmount').value = '';

    addDefaultPrincipals();
    calculate();
}

function triggerFileLoad() {
    document.getElementById('fileInput').click();
}

function bindEvents() {
    document.getElementById('btnLang').addEventListener('click', toggleLanguage);
    document.getElementById('btnFmt').addEventListener('click', toggleFormat);

    document.getElementById('caseFullName').addEventListener('input', saveToLocalStorage);
    document.getElementById('caseDetails').addEventListener('input', saveToLocalStorage);
    document.getElementById('btnCaseSave').addEventListener('click', exportBackupJSON);
    document.getElementById('btnCaseLoad').addEventListener('click', triggerFileLoad);

    document.getElementById('labPrincipal').addEventListener('input', (e) => {
        formatAmountInput(e.target, state.currentFormat);
        runLabCalc();
    });
    document.getElementById('labType').addEventListener('change', runLabCalc);
    document.getElementById('labStart').addEventListener('change', runLabCalc);
    document.getElementById('labEnd').addEventListener('change', runLabCalc);
    document.getElementById('btnLabAdd').addEventListener('click', addLabResultToMain);

    document.getElementById('btnAdd1').addEventListener('click', () => {
        addPrincipalRow({ name: t('btnMainClaim'), onUpdateSelectors: refreshSelectors });
        calculate();
    });
    document.getElementById('btnAdd2').addEventListener('click', () => {
        addPrincipalRow({ name: t('btnAttFee'), onUpdateSelectors: refreshSelectors });
        calculate();
    });
    document.getElementById('btnAdd3').addEventListener('click', () => {
        addPrincipalRow({ name: t('btnCourtExp'), onUpdateSelectors: refreshSelectors });
        calculate();
    });
    document.getElementById('btnAdd4').addEventListener('click', () => {
        addPrincipalRow({ name: '', onUpdateSelectors: refreshSelectors });
        calculate();
    });

    const principalTbody = document.querySelector('#principalTable tbody');
    principalTbody.addEventListener('input', (e) => {
        if (e.target.classList.contains('pAmount')) {
            formatAmountInput(e.target, state.currentFormat);
        }
        calculate();
    });
    principalTbody.addEventListener('change', (e) => {
        if (e.target.classList.contains('pType')) {
            e.target.setAttribute('data-val', e.target.value);
        }
        calculate();
    });
    principalTbody.addEventListener('click', (e) => {
        const delBtn = e.target.closest('.btn-del-principal');
        if (!delBtn) return;
        if (confirm(t('remConfirm'))) {
            delBtn.closest('tr').remove();
            calculate();
        }
    });

    document.getElementById('btnAddPayment').addEventListener('click', () => {
        addPaymentRow();
        calculate();
    });
    const paymentTbody = document.querySelector('#paymentTable tbody');
    paymentTbody.addEventListener('input', (e) => {
        if (e.target.classList.contains('payAmount')) {
            formatAmountInput(e.target, state.currentFormat);
        }
        calculate();
    });
    paymentTbody.addEventListener('change', calculate);
    paymentTbody.addEventListener('click', (e) => {
        const delBtn = e.target.closest('.btn-del-payment');
        if (!delBtn) return;
        if (confirm(t('remPayConfirm'))) {
            delBtn.closest('tr').remove();
            calculate();
        }
    });

    document.getElementById('endDate1').addEventListener('change', calculate);
    document.getElementById('endDate2').addEventListener('change', calculate);
    document.getElementById('btnCalc').addEventListener('click', calculate);
    document.getElementById('btnClear').addEventListener('click', clearAll);

    document.getElementById('instMode').addEventListener('change', () => {
        syncInstallmentModeUI();
        saveToLocalStorage();
    });
    document.getElementById('instAmount').addEventListener('input', (e) => {
        formatAmountInput(e.target, state.currentFormat);
        saveToLocalStorage();
    });
    document.getElementById('instFirstDate').addEventListener('change', saveToLocalStorage);
    document.getElementById('instCount').addEventListener('input', saveToLocalStorage);
    document.getElementById('btnCalcInst').addEventListener('click', () => {
        calculateInstallments({ silent: false });
    });
    document.getElementById('btnClearInst').addEventListener('click', clearInstallmentPlan);

    document.getElementById('btnPdf').addEventListener('click', downloadPDF);
    document.getElementById('btnExcel').addEventListener('click', downloadExcel);
    document.getElementById('btnSave').addEventListener('click', exportBackupJSON);
    document.getElementById('btnLoad').addEventListener('click', triggerFileLoad);
    document.getElementById('fileInput').addEventListener('change', (e) => {
        const file = e.target.files[0];
        importBackupJSON(
            file,
            (importedState) => {
                state.rateData = mergeSavedRates(officialRatesCache, state.ratesVersion, importedState);
                restoreAppState(importedState);
                saveToLocalStorage();
                e.target.value = '';
            },
            () => {
                alert(t('invalidJsonErr'));
                e.target.value = '';
            }
        );
    });

    document.getElementById('btnNewRate').addEventListener('click', addNewInterestType);
}

async function initApp() {
    try {
        const [ratesRes, langRes] = await Promise.all([
            fetch('./data/rates.json', { cache: 'no-cache' }),
            fetch('./data/i18n.json', { cache: 'no-cache' })
        ]);

        if (!ratesRes.ok || !langRes.ok) {
            throw new Error(`HTTP hata: rates=${ratesRes.status}, i18n=${langRes.status}`);
        }

        const [ratesConfig, langData] = await Promise.all([
            ratesRes.json(),
            langRes.json()
        ]);

        state.i18n = langData;
        state.ratesVersion = ratesConfig.version || null;
        officialRatesCache = ratesConfig.rates || {};
        state.officialRateKeys = Object.keys(officialRatesCache);

        state.rateNotes = ratesConfig.notes || {};

        const saved = readFromLocalStorage();
        state.rateData = mergeSavedRates(officialRatesCache, state.ratesVersion, saved);

        initModal({ onClose: calculate });
        bindEvents();

        document.getElementById('endDate1').value = getToday();
        document.getElementById('endDate2').value = getToday();
        document.getElementById('instFirstDate').value = addMonthsKeepDay(getToday(), 1) || getToday();
        syncInstallmentModeUI();

        if (saved) {
            restoreAppState(saved);
        } else {
            applyLanguageToUI();
            addDefaultPrincipals();
            refreshSelectors();
            calculate();
        }
    } catch (err) {
        console.error('Uygulama başlatma hatası:', err);
        alert('Veri dosyaları yüklenirken hata oluştu. Lütfen sayfayı yenileyin.');
    }
}

window.addEventListener('DOMContentLoaded', initApp);
