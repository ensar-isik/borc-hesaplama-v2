export const state = {
    currentLang: 'tr',
    currentFormat: 'tr-TR',
    currentEditingKey: null,
    i18n: {},
    rateNotes: {},
    rateData: {},
    officialRateKeys: [],
    ratesVersion: null,
    lastInstallmentPlan: null
};

export function t(key) {
    const dict = state.i18n[state.currentLang] || state.i18n.tr || {};
    return dict[key] ?? key;
}
