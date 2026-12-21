import { state, t } from './state.js';
import { getToday } from './utils.js';

let onModalClosedCallback = null;

export function initModal({ onClose }) {
    onModalClosedCallback = onClose;

    document.getElementById('overlay').addEventListener('click', closeModal);
    document.getElementById('btnCloseModal').addEventListener('click', closeModal);
    document.getElementById('btnAddPeriod').addEventListener('click', addRateRow);

    const modalTable = document.getElementById('modalTable');

    modalTable.addEventListener('change', (e) => {
        const idx = Number(e.target.dataset.idx);
        if (!state.currentEditingKey || Number.isNaN(idx)) return;
        const entry = state.rateData[state.currentEditingKey]?.[idx];
        if (!entry) return;

        if (e.target.classList.contains('modal-rate-date')) {
            entry.date = e.target.value;
        } else if (e.target.classList.contains('modal-rate-val')) {
            const val = parseFloat(e.target.value);
            if (Number.isFinite(val)) {
                entry.rate = val / 100;
            }
        }
    });

    modalTable.addEventListener('click', (e) => {
        const delBtn = e.target.closest('.modal-rate-del');
        if (!delBtn || !state.currentEditingKey) return;
        const idx = Number(delBtn.dataset.idx);
        if (!Number.isNaN(idx)) {
            state.rateData[state.currentEditingKey].splice(idx, 1);
            renderModalTable();
        }
    });
}

export function showModal(key) {
    state.currentEditingKey = key;
    document.getElementById('modalTitle').innerText = `${key.toUpperCase()} - ${t('modalTitle')}`;
    renderModalTable();
    document.getElementById('modal').style.display = 'block';
    document.getElementById('overlay').style.display = 'block';
}

export function renderModalTable() {
    const table = document.getElementById('modalTable');
    table.innerHTML = '';

    const headerRow = table.insertRow();
    headerRow.innerHTML = `
        <th>${t('lblStart')}</th>
        <th>${t('lblType')} (%)</th>
        <th>${t('thDelete')}</th>
    `;

    const rates = state.rateData[state.currentEditingKey] || [];
    rates.forEach((r, idx) => {
        const row = table.insertRow();
        const percentVal = Number((Number(r.rate) * 100).toFixed(4));
        row.innerHTML = `
            <td><input type="date" class="modal-rate-date" data-idx="${idx}" value="${r.date}"></td>
            <td><input type="number" step="0.01" class="num-input modal-rate-val" data-idx="${idx}" value="${percentVal}"></td>
            <td><button type="button" class="btn-row-delete modal-rate-del" data-idx="${idx}">✖</button></td>
        `;
    });
}

export function addRateRow() {
    if (!state.currentEditingKey || !state.rateData[state.currentEditingKey]) return;
    state.rateData[state.currentEditingKey].push({ date: getToday(), rate: 0.10 });
    renderModalTable();
}

export function closeModal() {
    document.getElementById('modal').style.display = 'none';
    document.getElementById('overlay').style.display = 'none';
    if (typeof onModalClosedCallback === 'function') {
        onModalClosedCallback();
    }
}
