/* ===== Format helpers — ports React src/lib/format.ts =====
   Currency/date/relative-time respecting the active i18n language. */
(function (global) {
  const LOCALE_MAP = {
    'pt-BR': { locale: 'pt-BR', currency: 'BRL' },
    en: { locale: 'en-US', currency: 'USD' },
    es: { locale: 'es-ES', currency: 'EUR' },
  };

  function cfgFor(lang) {
    return LOCALE_MAP[lang || 'pt-BR'] || LOCALE_MAP['pt-BR'];
  }

  function formatCurrency(value, lang) {
    const cfg = cfgFor(lang);
    return new Intl.NumberFormat(cfg.locale, {
      style: 'currency',
      currency: cfg.currency,
      maximumFractionDigits: value % 1 === 0 ? 0 : 2,
    }).format(value);
  }

  function formatCompact(value, lang) {
    const cfg = cfgFor(lang);
    return new Intl.NumberFormat(cfg.locale, { notation: 'compact', maximumFractionDigits: 1 }).format(value);
  }

  function formatNumber(value, lang) {
    const cfg = cfgFor(lang);
    return new Intl.NumberFormat(cfg.locale).format(value);
  }

  function formatDate(iso, lang) {
    const cfg = cfgFor(lang);
    return new Intl.DateTimeFormat(cfg.locale, { dateStyle: 'medium' }).format(new Date(iso));
  }

  function fromNow(iso, lang) {
    const cfg = cfgFor(lang);
    const rtf = new Intl.RelativeTimeFormat(cfg.locale, { numeric: 'auto' });
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.round(diff / 60000);
    if (Math.abs(mins) < 60) return rtf.format(-mins, 'minute');
    const hours = Math.round(mins / 60);
    if (Math.abs(hours) < 24) return rtf.format(-hours, 'hour');
    const days = Math.round(hours / 24);
    return rtf.format(-days, 'day');
  }

  /** Whole-day difference between two ISO dates (b - a), floored at 0. */
  function leadDays(fromIso, toIso) {
    const d = (+new Date(toIso) - +new Date(fromIso)) / 86400000;
    return Math.max(0, Math.round(d));
  }

  /** Days from now until an ISO date (negative = overdue). */
  function daysUntil(iso) {
    return Math.ceil((+new Date(iso) - Date.now()) / 86400000);
  }

  global.Format = {
    formatCurrency,
    formatCompact,
    formatNumber,
    formatDate,
    fromNow,
    leadDays,
    daysUntil,
  };
})(window);
