/* SQL Server `datetime`/`date` columns have no timezone. The UI sends and
   expects wall-clock values ("2026-06-01T08:15"), so the digits must survive
   the round trip unchanged.

   Parsing those strings with `new Date(value)` applies the Node host timezone
   (e.g. a machine on UTC+05:30 stores 08:15 as 02:45), which silently shifts
   every Out/In time, schedule and voucher date. Building the Date from its
   UTC parts keeps the stored value identical to what the user typed, on any
   host, and tedious/mssql then reads it back as the same digits. */

const NAIVE_DATETIME = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?$/;

export const toSqlDateTime = (value?: Date | string | null): Date | null => {
  if (value === null || value === undefined || value === "") return null;

  if (value instanceof Date) {
    return isNaN(value.getTime()) ? null : value;
  }

  if (typeof value === "string") {
    const naive = value.trim().match(NAIVE_DATETIME);
    if (naive) {
      return new Date(
        Date.UTC(
          Number(naive[1]),
          Number(naive[2]) - 1,
          Number(naive[3]),
          Number(naive[4] ?? 0),
          Number(naive[5] ?? 0),
          Number(naive[6] ?? 0)
        )
      );
    }
  }

  const parsed = new Date(value);
  return isNaN(parsed.getTime()) ? null : parsed;
};

/* Current wall-clock time expressed the same way, for defaults on a
   `datetime` column (the host clock's digits, not its UTC instant). */
export const nowSqlDateTime = (): Date => {
  const now = new Date();
  return new Date(
    Date.UTC(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      now.getHours(),
      now.getMinutes(),
      now.getSeconds()
    )
  );
};
