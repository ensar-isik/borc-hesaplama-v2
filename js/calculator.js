/**
 * Saf hesaplama motoru (DOM bağımsız).
 * Kademeli faiz ve TBK m. 100 mahsup sırası (önce faiz, sonra anapara) uygular.
 */

export function stepCalc(principal, start, end, type, rateData) {
    if (type === 'faizsiz' || !rateData[type] || principal <= 0) return 0;
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return 0;

    let total = 0;
    const rates = [...rateData[type]]
        .filter(r => r && r.date && Number.isFinite(Number(r.rate)))
        .sort((a, b) => new Date(a.date) - new Date(b.date));

    rates.forEach((r, i) => {
        const rStart = new Date(r.date);
        const rEnd = rates[i + 1] ? new Date(rates[i + 1].date) : new Date(end);
        const cStart = new Date(Math.max(start.getTime(), rStart.getTime()));
        const cEnd = new Date(Math.min(end.getTime(), rEnd.getTime()));

        if (cStart < cEnd) {
            const days = Math.round((cEnd - cStart) / 86400000);
            total += principal * Number(r.rate) * (days / 365);
        }
    });

    return total;
}

export function applyTBK100Deduction(items, paymentAmount) {
    let rem = paymentAmount;
    let paidToInterest = 0;
    let paidToPrincipal = 0;

    // TBK m. 100: Önce birikmiş faizlerden düşülür
    items.forEach(p => {
        if (rem <= 0) return;
        if (p.interest > 0) {
            if (rem >= p.interest) {
                rem -= p.interest;
                paidToInterest += p.interest;
                p.interest = 0;
            } else {
                p.interest -= rem;
                paidToInterest += rem;
                rem = 0;
            }
        }
    });

    // Kalan tutar anaparadan düşülür
    items.forEach(p => {
        if (rem <= 0) return;
        if (p.amount > 0) {
            if (rem >= p.amount) {
                rem -= p.amount;
                paidToPrincipal += p.amount;
                p.amount = 0;
            } else {
                p.amount -= rem;
                paidToPrincipal += rem;
                rem = 0;
            }
        }
    });

    return { paidToInterest, paidToPrincipal, unused: rem };
}

export function calculateDebt(rawItems, rawPayments, endDate, rateData, locale = 'tr-TR') {
    if (Number.isNaN(endDate.getTime())) {
        return null;
    }

    const items = rawItems
        .filter(item => item.amount > 0 && !Number.isNaN(item.startDate.getTime()))
        .map(item => ({
            name: item.name,
            amount: item.amount,
            type: item.type,
            lastDate: new Date(item.startDate.getTime()),
            interest: 0
        }));

    const payments = rawPayments
        .filter(pay => pay.amount > 0 && !Number.isNaN(pay.date.getTime()))
        .map(pay => ({
            date: new Date(pay.date.getTime()),
            amount: pay.amount,
            desc: pay.desc
        }))
        .sort((a, b) => a.date - b.date);

    const paymentLog = [];

    payments.forEach(pay => {
        if (pay.date > endDate) return;

        items.forEach(p => {
            if (pay.date > p.lastDate) {
                p.interest += stepCalc(p.amount, p.lastDate, pay.date, p.type, rateData);
                p.lastDate = new Date(pay.date.getTime());
            }
        });

        const { paidToInterest, paidToPrincipal } = applyTBK100Deduction(items, pay.amount);
        const currentTotal = items.reduce((sum, p) => sum + p.amount + p.interest, 0);

        paymentLog.push({
            date: pay.date.toLocaleDateString(locale),
            desc: pay.desc,
            amount: pay.amount,
            interestCut: paidToInterest,
            principalCut: paidToPrincipal,
            remaining: currentTotal
        });
    });

    items.forEach(p => {
        if (endDate > p.lastDate) {
            p.interest += stepCalc(p.amount, p.lastDate, endDate, p.type, rateData);
            p.lastDate = new Date(endDate.getTime());
        }
    });

    const totalPrincipal = items.reduce((sum, p) => sum + p.amount, 0);
    const totalInterest = items.reduce((sum, p) => sum + p.interest, 0);

    return {
        items,
        paymentLog,
        totalPrincipal,
        totalInterest,
        grandTotal: totalPrincipal + totalInterest
    };
}
