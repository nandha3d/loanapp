// Tenant clock minutes are inclusive, including the final minute of an overnight shift.
export function dutyWindow(start: string, end: string, zone: string) {
  const valid = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  const closed = () => false;
  if (!valid.test(start) || !valid.test(end) || !zone) return closed;
  try {
    const clock = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zone,
    });
    return (date: Date) => {
      if (!Number.isFinite(date.getTime())) return false;
      const time = clock.format(date);
      return start <= end ? time >= start && time <= end : time >= start || time <= end;
    };
  } catch {
    return closed;
  }
}

// Recheck entitlement at the existing upload cadence and never grant past duty end.
export function trackingLease(now: Date, allowed: (date: Date) => boolean) {
  if (!allowed(now)) return 0;
  const nextMinute = 60_000 - now.getTime() % 60_000;
  return nextMinute < 30_000 && !allowed(new Date(now.getTime() + nextMinute)) ? nextMinute : 30_000;
}
