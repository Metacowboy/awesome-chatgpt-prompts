/**
 * Convert a calendar date (YYYY-MM-DD) in the given IANA time zone into the
 * UTC range [gte, lt) that covers that local day (used by the ?date= filter).
 */
export function localDayRangeUtc(
  dateStr: string,
  timeZone = "Europe/Vienna"
): { gte: Date; lt: Date } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const startOfLocalDay = (y: number, mo: number, d: number): Date => {
    const guess = new Date(Date.UTC(y, mo - 1, d, 0, 0, 0));
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(guess);
    const num = (type: string) =>
      Number(parts.find((p) => p.type === type)?.value ?? "0");
    const asLocalUtc = Date.UTC(
      num("year"),
      num("month") - 1,
      num("day"),
      num("hour"),
      num("minute"),
      num("second")
    );
    const offset = asLocalUtc - guess.getTime();
    return new Date(guess.getTime() - offset);
  };

  return { gte: startOfLocalDay(year, month, day), lt: startOfLocalDay(year, month, day + 1) };
}
