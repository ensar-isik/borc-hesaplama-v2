import { state, t } from './state.js';
import { escapeHTML, formatNum, getToday, parseNum } from './utils.js';

export function applyLanguageToUI() {
    document.documentElement.lang = state.currentLang;
    document.getElementById('btnLang').innerText =
        state.currentLang === 'tr' ? '🌐 Language: EN' : '🌐 Language: TR';
    document.getElementById('btnFmt').innerText = `⚙️ Format: ${state.currentFormat}`;

    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        const prefix = el.getAttribute('data-i18n-prefix') || '';
        el.innerText = prefix + t(key);
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
        const key = el.getAttribute('data-i18n-placeholder');
        el.placeholder = t(key);
    });

    const note1El = document.getElementById('txtNote1');
    if (note1El) {
        const noteText = state.rateNotes?.[state.currentLang] || state.rateNotes?.tr || '';
        note1El.innerText = noteText;
        note1El.classList.toggle('hidden', !noteText);
    }

    const currency = state.currentFormat === 'tr-TR' ? 'TL' : 'USD/EUR';
    document.getElementById('thAmount').innerText = `${t('lblPrincipal')} (${currency})`;
    document.getElementById('thPayAmount').innerText = `${t('thPayAmount')} (${currency})`;

    document.querySelectorAll('.pName').forEach(el => {
        el.placeholder = t('phClaimName');
    });
    document.querySelectorAll('.payDesc').forEach(el => {
        el.placeholder = t('phPayDesc');
    });
}

export function getRateLabel(key) {
    if (key === 'faizsiz') return t('noInterest');
    const labels = state.i18n[state.currentLang]?.rateLabels || {};
    if (labels[key]) return labels[key];
    return key.toLocaleUpperCase(state.currentLang === 'tr' ? 'tr-TR' : 'en-US');
}

export function reformatAllInputs(previousFormat, newFormat) {
    document.querySelectorAll('.pAmount, .payAmount, #labPrincipal, #labResult, #instAmount').forEach(el => {
        const val = parseNum(el.value, previousFormat);
        if (val > 0) {
            el.value = formatNum(val, newFormat);
        }
    });
}

export function syncInstallmentModeUI() {
    const mode = document.getElementById('instMode').value;
    const countWrap = document.getElementById('instCountWrap');
    const amountWrap = document.getElementById('instAmountWrap');
    if (mode === 'byCount') {
        countWrap.classList.remove('hidden');
        amountWrap.classList.add('hidden');
    } else {
        countWrap.classList.add('hidden');
        amountWrap.classList.remove('hidden');
    }
}

export function addPrincipalRow({
    name = '',
    amount = '',
    type = 'yasal',
    lockType = false,
    customDate = null,
    onUpdateSelectors = null
} = {}) {
    const tbody = document.querySelector('#principalTable tbody');
    const row = tbody.insertRow();

    const formattedAmount =
        typeof amount === 'number'
            ? (amount > 0 ? formatNum(amount, state.currentFormat) : '')
            : (amount || '');

    row.innerHTML = `
        <td><input type="text" class="pName" placeholder="${escapeHTML(t('phClaimName'))}"></td>
        <td><input type="text" class="pAmount num-input" placeholder="0,00"></td>
        <td><select class="pType" ${lockType ? 'disabled' : ''}></select></td>
        <td><input type="date" class="pStart"></td>
        <td><button type="button" class="btn-row-delete btn-del-principal">✖</button></td>
    `;

    row.querySelector('.pName').value = name;
    row.querySelector('.pAmount').value = formattedAmount;
    row.querySelector('.pStart').value = customDate || getToday();

    const select = row.querySelector('.pType');
    select.setAttribute('data-val', type || 'yasal');

    if (typeof onUpdateSelectors === 'function') {
        onUpdateSelectors();
    }
}

export function addPaymentRow({ date = null, amount = '', desc = '' } = {}) {
    const tbody = document.querySelector('#paymentTable tbody');
    const row = tbody.insertRow();

    row.innerHTML = `
        <td><input type="date" class="payDate"></td>
        <td><input type="text" class="payAmount num-input" placeholder="0,00"></td>
        <td><input type="text" class="payDesc" placeholder="${escapeHTML(t('phPayDesc'))}"></td>
        <td><button type="button" class="btn-row-delete btn-del-payment">✖</button></td>
    `;

    row.querySelector('.payDate').value = date || getToday();
    row.querySelector('.payAmount').value = amount || '';
    row.querySelector('.payDesc').value = desc || '';
}

export function updateInterestSelectors({ onEditRate, onDeleteRate } = {}) {
    const selects = document.querySelectorAll('.pType');
    const labSelect = document.getElementById('labType');
    const settingsCont = document.getElementById('settingsContainer');
    const curLab = labSelect.value;

    labSelect.innerHTML = '';
    settingsCont.innerHTML = '';

    const officialSet = new Set(state.officialRateKeys);

    Object.keys(state.rateData).forEach(key => {
        const opt = document.createElement('option');
        opt.value = key;
        opt.innerText = getRateLabel(key);
        labSelect.appendChild(opt);

        const isOfficial = officialSet.has(key);
        const btnGroup = document.createElement('div');
        btnGroup.className = 'btn-rate-group';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `btn btn-rate-edit ${isOfficial ? '' : 'has-delete'}`;
        btn.innerText = getRateLabel(key);
        btn.addEventListener('click', () => onEditRate && onEditRate(key));
        btnGroup.appendChild(btn);

        if (!isOfficial) {
            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'btn-rate-delete';
            delBtn.innerHTML = '✖';
            delBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (confirm(`${getRateLabel(key)} ${t('delRateConfirm')}`)) {
                    onDeleteRate && onDeleteRate(key);
                }
            });
            btnGroup.appendChild(delBtn);
        }

        settingsCont.appendChild(btnGroup);
    });

    labSelect.value = state.rateData[curLab] ? curLab : (Object.keys(state.rateData)[0] || '');

    selects.forEach(select => {
        const val = select.getAttribute('data-val') || select.value;
        select.innerHTML = '';

        Object.keys(state.rateData).forEach(k => {
            const opt = document.createElement('option');
            opt.value = k;
            opt.innerText = getRateLabel(k);
            select.appendChild(opt);
        });

        const fz = document.createElement('option');
        fz.value = 'faizsiz';
        fz.innerText = t('noInterest');
        select.appendChild(fz);

        select.value = (state.rateData[val] || val === 'faizsiz') ? val : 'yasal';
        select.setAttribute('data-val', select.value);
    });
}

export function renderResult(result, endDate, targetId) {
    const div = document.getElementById(targetId);
    if (!result) {
        div.innerHTML = '';
        return;
    }

    const fmt = (n) => formatNum(n, state.currentFormat);
    const { items, paymentLog, totalPrincipal, totalInterest, grandTotal } = result;

    let html = `
        <h4>${escapeHTML(t('reportTitle'))} ${escapeHTML(endDate.toLocaleDateString(state.currentFormat))}</h4>
        <div class="summary-card">
            ${escapeHTML(t('remPrincipal'))} <span class="font-mono">${fmt(totalPrincipal)}</span> |
            ${escapeHTML(t('remInterest'))} <span class="font-mono">${fmt(totalInterest)}</span>
        </div>
        <table id="table-${targetId}">
            <thead>
                <tr>
                    <th>${escapeHTML(t('itemCol'))}</th>
                    <th class="text-right">${escapeHTML(t('remPrincipal'))}</th>
                    <th>${escapeHTML(t('lblType'))}</th>
                    <th class="text-right">${escapeHTML(t('totalCol'))}</th>
                </tr>
            </thead>
            <tbody>
    `;

    items.forEach(p => {
        html += `
            <tr>
                <td>${escapeHTML(p.name)}</td>
                <td class="text-right font-mono">${fmt(p.amount)}</td>
                <td>${escapeHTML(getRateLabel(p.type))}</td>
                <td class="text-right font-mono"><b>${fmt(p.amount + p.interest)}</b></td>
            </tr>
        `;
    });

    html += `</tbody></table>`;

    if (paymentLog.length > 0) {
        html += `<h4 class="payment-title">${escapeHTML(t('paymentTitle'))}</h4>`;
        html += `
            <table id="table-${targetId}-payments" class="payment-log-table">
                <thead>
                    <tr>
                        <th>${escapeHTML(t('thPayDate'))}</th>
                        <th>${escapeHTML(t('thPayDesc'))}</th>
                        <th class="text-right">${escapeHTML(t('paidCol'))}</th>
                        <th class="text-right">${escapeHTML(t('intCutCol'))}</th>
                        <th class="text-right">${escapeHTML(t('prnCutCol'))}</th>
                        <th class="text-right">${escapeHTML(t('remDebtCol'))}</th>
                    </tr>
                </thead>
                <tbody>
        `;

        paymentLog.forEach(log => {
            html += `
                <tr>
                    <td>${escapeHTML(log.date)}</td>
                    <td>${escapeHTML(log.desc)}</td>
                    <td class="text-right font-mono">${fmt(log.amount)}</td>
                    <td class="text-right font-mono text-danger">${fmt(log.interestCut)}</td>
                    <td class="text-right font-mono text-success">${fmt(log.principalCut)}</td>
                    <td class="text-right font-mono"><b>${fmt(log.remaining)}</b></td>
                </tr>
            `;
        });

        html += `</tbody></table>`;
    }

    html += `<div class="total-badge">${escapeHTML(t('grandTotal'))} <span class="font-mono">${fmt(grandTotal)}</span></div>`;
    div.innerHTML = html;
}

export function renderInstallmentPlan(plan) {
    const container = document.getElementById('installmentResult');
    if (!plan) {
        container.innerHTML = '';
        return;
    }

    const fmt = (n) => formatNum(n, state.currentFormat);

    if (plan.status === 'alreadyPaid') {
        container.innerHTML = `<div class="installment-alert info">${escapeHTML(t('instAlreadyPaidMsg'))}</div>`;
        return;
    }

    if (plan.status === 'error') {
        let msg = '';
        if (plan.code === 'noItems') msg = t('instNoItemsErr');
        else if (plan.code === 'invalidDate') msg = t('instInvalidDateErr');
        else if (plan.code === 'invalidCount') msg = t('instInvalidCountErr');
        else if (plan.code === 'invalidAmount') msg = t('instInvalidAmountErr');
        else if (plan.code === 'notAmortizing') {
            msg = t('instNotAmortizingErr').replace('{min}', fmt(plan.minPayment || 0));
        } else if (plan.code === 'maxCapExceeded') {
            msg = t('instMaxCapErr');
        }
        container.innerHTML = `<div class="installment-alert error">${escapeHTML(msg)}</div>`;
        return;
    }

    const { rows, summary, hasFutureExistingPayments } = plan;

    let html = '';
    if (hasFutureExistingPayments) {
        html += `<div class="installment-alert info">${escapeHTML(t('instFuturePayNote'))}</div>`;
    }

    html += `
        <div class="installment-summary-grid">
            <div class="inst-stat-card">
                <span class="inst-stat-label">${escapeHTML(t('instSummaryCount'))}</span>
                <span class="inst-stat-value font-mono">${summary.installmentCount}</span>
            </div>
            <div class="inst-stat-card">
                <span class="inst-stat-label">${escapeHTML(t('instSummaryBasePay'))}</span>
                <span class="inst-stat-value font-mono">${fmt(summary.basePayment)}</span>
            </div>
            <div class="inst-stat-card">
                <span class="inst-stat-label">${escapeHTML(t('instSummaryDates'))}</span>
                <span class="inst-stat-value font-mono">${escapeHTML(summary.firstDateLabel)} - ${escapeHTML(summary.lastDateLabel)}</span>
            </div>
            <div class="inst-stat-card">
                <span class="inst-stat-label">${escapeHTML(t('instSummaryTotalInt'))}</span>
                <span class="inst-stat-value font-mono text-danger">${fmt(summary.totalInterestPaid)}</span>
            </div>
            <div class="inst-stat-card">
                <span class="inst-stat-label">${escapeHTML(t('instSummaryTotalPaid'))}</span>
                <span class="inst-stat-value font-mono text-success">${fmt(summary.totalPaid)}</span>
            </div>
        </div>
        <div class="installment-table-wrap">
            <table id="table-installment" class="installment-table">
                <thead>
                    <tr>
                        <th class="text-center">${escapeHTML(t('thInstNo'))}</th>
                        <th>${escapeHTML(t('thInstDate'))}</th>
                        <th class="text-right">${escapeHTML(t('thInstAccrued'))}</th>
                        <th class="text-right">${escapeHTML(t('thInstPaid'))}</th>
                        <th class="text-right">${escapeHTML(t('thInstIntCut'))}</th>
                        <th class="text-right">${escapeHTML(t('thInstPrnCut'))}</th>
                        <th class="text-right">${escapeHTML(t('thInstRemPrn'))}</th>
                        <th class="text-right">${escapeHTML(t('thInstRemInt'))}</th>
                        <th class="text-right">${escapeHTML(t('thInstRemTotal'))}</th>
                    </tr>
                </thead>
                <tbody>
    `;

    rows.forEach(r => {
        html += `
            <tr>
                <td class="text-center font-mono">${r.no}</td>
                <td class="font-mono">${escapeHTML(r.dateLabel)}</td>
                <td class="text-right font-mono">${fmt(r.accruedInterest)}</td>
                <td class="text-right font-mono"><b>${fmt(r.paid)}</b></td>
                <td class="text-right font-mono text-danger">${fmt(r.interestCut)}</td>
                <td class="text-right font-mono text-success">${fmt(r.principalCut)}</td>
                <td class="text-right font-mono">${fmt(r.remainingPrincipal)}</td>
                <td class="text-right font-mono">${fmt(r.remainingInterest)}</td>
                <td class="text-right font-mono"><b>${fmt(r.remainingTotal)}</b></td>
            </tr>
        `;
    });

    html += `
                </tbody>
                <tfoot>
                    <tr>
                        <td colspan="2">${escapeHTML(t('totalCol'))}</td>
                        <td class="text-right font-mono">${fmt(summary.totalAccrued)}</td>
                        <td class="text-right font-mono">${fmt(summary.totalPaid)}</td>
                        <td class="text-right font-mono text-danger">${fmt(summary.totalInterestPaid)}</td>
                        <td class="text-right font-mono text-success">${fmt(summary.totalPrincipalPaid)}</td>
                        <td class="text-right font-mono">${fmt(0)}</td>
                        <td class="text-right font-mono">${fmt(0)}</td>
                        <td class="text-right font-mono">${fmt(0)}</td>
                    </tr>
                </tfoot>
            </table>
        </div>
    `;

    container.innerHTML = html;
}