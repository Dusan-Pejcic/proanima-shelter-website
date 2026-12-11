/**
 * Date / number / currency / age formatting - the ONLY place that knows about locale formatting.
 * In WordPress: wp_date(), number_format_i18n(), and a currency helper (or WooCommerce/Intl).
 */
export function createFormatter({ locale, currency }, t) {
  const dateFormats = {
    long: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
    short: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }),
  };
  const numberFormat = new Intl.NumberFormat(locale);
  const currencyFormat = new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0 });

  return {
    date(value, style = 'long') {
      return (dateFormats[style] || dateFormats.long).format(new Date(value + 'T00:00:00Z'));
    },
    isoDate(value) {
      return value;
    },
    number(value) {
      return numberFormat.format(value);
    },
    currency(value) {
      return currencyFormat.format(value);
    },
    /** "20 months" -> "1 year" / "1 godina" (plural rules via i18n keys unit.year_one/_few/_other) */
    age(months) {
      if (months < 12) return t('unit.month', { count: months });
      return t('unit.year', { count: Math.floor(months / 12) });
    },
  };
}
