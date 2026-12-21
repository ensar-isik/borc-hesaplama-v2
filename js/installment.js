import { applyTBK100Deduction, stepCalc } from './calculator.js';
import { addMonthsKeepDay } from './utils.js';

export const MAX_INSTALLMENTS = 360;
const EPSILON = 0.005;

function cloneItems(rawItems) {
    return rawItems
        .filter(item => item.amount > 0 && !Number.isNaN(item.startDate.getTime()))
        .map(item => ({
            name: item.name,
            amount: item.amount,
            type: item.type,
            lastDate: new Date(item.startDate.getTime()),
            interest: 0
        }));
}

function cloneSortedPayments(rawPayments) {
    return rawPayments
        .filter(pay => pay.amount > 0 && !Number.isNaN(pay.date.getTime()))
        .map(pay => ({
            date: new Date(pay.date.getTime()),
            amount: pay.amount,
            desc: pay.desc
        }))
        .sort((a, b) => a.date - b.date);
}

function accrueToDate(items, targetDate, rateData) {
    let accrued = 0;
    items.forEach(p => {
        if (targetDate > p.lastDate) {
            const added = stepCalc(p.amount, p.lastDate, targetDate, p.type, rateData);
            p.interest += added;
            p.lastDate = new Date(targetDate.getTime());
            accrued += added;
        }
    });
    return accrued;
}

function getTotals(items) {
    let principal = 0;
    let interest = 0;
    items.forEach(p => {
        principal += p.amount;
        interest += p.interest;
    });
    return { principal, interest, total: principal + interest };
}

function getLatestRateChangeDate(items, rateData) {
    let maxTime = 0;
    items.forEach(p => {
        const list = rateData[p.type];
        if (!Array.isArray(list)) return;
        list.forEach(entry => {
            const ts = new Date(entry.date).getTime();
            if (!Number.isNaN(ts) && ts > maxTime) maxTime = ts;
        });
    });
    return maxTime;
}

function estimateMonthlyInterest(items, atDate, rateData) {
    const nextIso = addMonthsKeepDay(atDate.toISOString().split('T')[0], 1);
    const nextDate = new Date(nextIso);
    let est = 0;
    items.forEach(p => {
        if (p.amount > 0) {
            est += stepCalc(p.amount, atDate, nextDate, p.type, rateData);
        }
    });
    return est;
}

/**
 * Verilen tarih dizisi ve taksit tutarı ile TBK m. 100 dinamik simülasyonu çalıştırır.
 * closeLast=true olduğunda son taksit kalan borcun tamamına eşitlenerek borcu 0,00 yapar.
 */
function runScheduleForDates(rawItems, rawPayments, isoDates, paymentAmount, rateData, locale, closeLast = false) {
    const items = cloneItems(rawItems);
    const payments = cloneSortedPayments(rawPayments);
    let payIdx = 0;
    const rows = [];
    const firstDate = new Date(isoDates[0]);
    const hasFutureExistingPayments = payments.some(p => p.date > firstDate);

    for (let i = 0; i < isoDates.length; i++) {
        const instDate = new Date(isoDates[i]);
        let accruedThisPeriod = 0;

        // Bu taksit tarihine kadar olan mevcut ara ödemeleri kronolojik olarak işle
        while (payIdx < payments.length && payments[payIdx].date <= instDate) {
            const pay = payments[payIdx];
            accruedThisPeriod += accrueToDate(items, pay.date, rateData);
            applyTBK100Deduction(items, pay.amount);
            payIdx++;
        }

        // Taksit tarihine kadar kalan anaparalara dinamik faiz işlet
        accruedThisPeriod += accrueToDate(items, instDate, rateData);

        const before = getTotals(items);
        if (before.total <= EPSILON) {
            break;
        }

        const isLastStep = i === isoDates.length - 1;
        let actualPay;
        if (closeLast && isLastStep) {
            actualPay = before.total;
        } else {
            actualPay = Math.min(paymentAmount, before.total);
        }

        const { paidToInterest, paidToPrincipal } = applyTBK100Deduction(items, actualPay);
        const after = getTotals(items);

        rows.push({
            no: i + 1,
            isoDate: isoDates[i],
            dateLabel: instDate.toLocaleDateString(locale),
            accruedInterest: accruedThisPeriod,
            paid: actualPay,
            interestCut: paidToInterest,
            principalCut: paidToPrincipal,
            remainingPrincipal: after.principal < EPSILON ? 0 : after.principal,
            remainingInterest: after.interest < EPSILON ? 0 : after.interest,
            remainingTotal: after.total < EPSILON ? 0 : after.total
        });

        if (after.total <= EPSILON) {
            break;
        }
    }

    const endTotals = getTotals(items);
    return {
        rows,
        remainingTotal: endTotals.total < EPSILON ? 0 : endTotals.total,
        hasFutureExistingPayments
    };
}

/**
 * Mod 1: Taksit sayısına göre (N eşit taksit, dinamik faiz + TBK m.100)
 */
export function calculateInstallmentsByCount({
    rawItems,
    rawPayments,
    firstDateStr,
    count,
    rateData,
    locale = 'tr-TR'
}) {
    const itemsCheck = cloneItems(rawItems);
    if (itemsCheck.length === 0) {
        return { status: 'error', code: 'noItems' };
    }
    if (!firstDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(firstDateStr)) {
        return { status: 'error', code: 'invalidDate' };
    }
    const n = parseInt(count, 10);
    if (!Number.isFinite(n) || n < 1 || n > MAX_INSTALLMENTS) {
        return { status: 'error', code: 'invalidCount' };
    }

    const isoDates = [];
    for (let k = 0; k < n; k++) {
        isoDates.push(addMonthsKeepDay(firstDateStr, k));
    }

    // Üst sınır: Hiç taksit ödenmeden son taksit tarihine kadar biriken borç
    const zeroSim = runScheduleForDates(rawItems, rawPayments, isoDates, 0, rateData, locale, false);
    if (zeroSim.remainingTotal <= EPSILON) {
        return { status: 'alreadyPaid', rows: [] };
    }

    // Tek taksit isteniyorsa doğrudan son tarihteki toplam borç ödenir
    if (n === 1) {
        const single = runScheduleForDates(rawItems, rawPayments, isoDates, zeroSim.remainingTotal, rateData, locale, true);
        return buildSuccessResult('byCount', single.rows, single.rows[0]?.paid || 0, single.hasFutureExistingPayments);
    }

    let low = 0;
    let high = zeroSim.remainingTotal + 1;

    for (let iter = 0; iter < 60; iter++) {
        const mid = (low + high) / 2;
        const sim = runScheduleForDates(rawItems, rawPayments, isoDates, mid, rateData, locale, false);
        if (sim.remainingTotal > 1e-7) {
            low = mid;
        } else {
            high = mid;
        }
    }

    // Kuruş yuvarlaması: erken kapanma olursa taban yuvarlamasına düşerek tam N taksit koru
    let baseInstallment = Math.round(high * 100) / 100;
    let finalSim = runScheduleForDates(rawItems, rawPayments, isoDates, baseInstallment, rateData, locale, true);

    if (finalSim.rows.length < n) {
        const floored = Math.floor(high * 100) / 100;
        if (floored > 0) {
            baseInstallment = floored;
            finalSim = runScheduleForDates(rawItems, rawPayments, isoDates, baseInstallment, rateData, locale, true);
        }
    }

    return buildSuccessResult('byCount', finalSim.rows, baseInstallment, finalSim.hasFutureExistingPayments);
}

/**
 * Mod 2: Sabit taksit tutarına göre (borç bitene kadar dinamik faiz + TBK m.100)
 */
export function calculateInstallmentsByAmount({
    rawItems,
    rawPayments,
    firstDateStr,
    fixedAmount,
    rateData,
    locale = 'tr-TR'
}) {
    const items = cloneItems(rawItems);
    if (items.length === 0) {
        return { status: 'error', code: 'noItems' };
    }
    if (!firstDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(firstDateStr)) {
        return { status: 'error', code: 'invalidDate' };
    }
    const payAmt = Number(fixedAmount);
    if (!Number.isFinite(payAmt) || payAmt <= 0) {
        return { status: 'error', code: 'invalidAmount' };
    }

    const payments = cloneSortedPayments(rawPayments);
    const firstDate = new Date(firstDateStr);
    const hasFutureExistingPayments = payments.some(p => p.date > firstDate);
    const latestRateTs = getLatestRateChangeDate(items, rateData);

    let payIdx = 0;
    const rows = [];
    let nonShrinkingStreak = 0;

    for (let k = 0; k < MAX_INSTALLMENTS; k++) {
        const isoDate = addMonthsKeepDay(firstDateStr, k);
        const instDate = new Date(isoDate);
        let accruedThisPeriod = 0;

        while (payIdx < payments.length && payments[payIdx].date <= instDate) {
            const pay = payments[payIdx];
            accruedThisPeriod += accrueToDate(items, pay.date, rateData);
            applyTBK100Deduction(items, pay.amount);
            payIdx++;
        }

        accruedThisPeriod += accrueToDate(items, instDate, rateData);

        const before = getTotals(items);
        if (before.total <= EPSILON) {
            if (k === 0) {
                return { status: 'alreadyPaid', rows: [] };
            }
            break;
        }

        // 2. taksitten itibaren (ve gelecekte daha düşük oran kalmadıysa) aylık faiz >= taksit kontrolü
        if (k >= 1 && instDate.getTime() >= latestRateTs && payIdx >= payments.length) {
            if (accruedThisPeriod >= payAmt - 1e-6) {
                nonShrinkingStreak++;
            } else {
                nonShrinkingStreak = 0;
            }
            if (nonShrinkingStreak >= 2) {
                const minNeeded = Math.ceil((estimateMonthlyInterest(items, instDate, rateData) + 1) * 100) / 100;
                return {
                    status: 'error',
                    code: 'notAmortizing',
                    minPayment: minNeeded
                };
            }
        }

        const actualPay = Math.min(payAmt, before.total);
        const { paidToInterest, paidToPrincipal } = applyTBK100Deduction(items, actualPay);
        const after = getTotals(items);

        rows.push({
            no: k + 1,
            isoDate,
            dateLabel: instDate.toLocaleDateString(locale),
            accruedInterest: accruedThisPeriod,
            paid: actualPay,
            interestCut: paidToInterest,
            principalCut: paidToPrincipal,
            remainingPrincipal: after.principal < EPSILON ? 0 : after.principal,
            remainingInterest: after.interest < EPSILON ? 0 : after.interest,
            remainingTotal: after.total < EPSILON ? 0 : after.total
        });

        if (after.total <= EPSILON) {
            return buildSuccessResult('byAmount', rows, payAmt, hasFutureExistingPayments);
        }
    }

    const finalTotals = getTotals(items);
    if (finalTotals.total > EPSILON) {
        return { status: 'error', code: 'maxCapExceeded' };
    }

    return buildSuccessResult('byAmount', rows, payAmt, hasFutureExistingPayments);
}

function buildSuccessResult(mode, rows, basePayment, hasFutureExistingPayments) {
    const totalPaid = rows.reduce((s, r) => s + r.paid, 0);
    const totalInterestPaid = rows.reduce((s, r) => s + r.interestCut, 0);
    const totalPrincipalPaid = rows.reduce((s, r) => s + r.principalCut, 0);
    const totalAccrued = rows.reduce((s, r) => s + r.accruedInterest, 0);

    return {
        status: 'ok',
        mode,
        rows,
        hasFutureExistingPayments,
        summary: {
            installmentCount: rows.length,
            firstDateLabel: rows[0]?.dateLabel || '-',
            lastDateLabel: rows[rows.length - 1]?.dateLabel || '-',
            basePayment,
            totalPaid,
            totalInterestPaid,
            totalPrincipalPaid,
            totalAccrued
        }
    };
}
