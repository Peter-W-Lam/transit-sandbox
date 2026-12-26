export function count(amount: number, one: string, many: string): string {
  return `${amount.toLocaleString('en-US')} ${amount === 1 ? one : many}`;
}

/** Whole dollars, rounded down so that it never shows money the player doesn't have yet. */
export function dollars(amount: number): string {
  const whole = Math.floor(amount);
  return `${whole < 0 ? '−' : ''}$${Math.abs(whole).toLocaleString('en-US')}`;
}

/** For money coming in or going out, such as +$146 or −$16. */
export function signedDollars(amount: number): string {
  const whole = Math.floor(amount);
  return whole <= 0 ? dollars(whole) : `+${dollars(whole)}`;
}

/** Rounded down to 10 minutes, because the minutes go by too fast to read. Hours can pass 24. */
export function clockTime(hour: number): string {
  const minutes = Math.floor((hour * 60) / 10 + 1e-6) * 10;
  const hours = Math.floor(minutes / 60) % 24;
  const shownHour = hours % 12 === 0 ? 12 : hours % 12;
  return `${shownHour}:${String(minutes % 60).padStart(2, '0')} ${hours < 12 ? 'am' : 'pm'}`;
}

export function fareText(fare: number): string {
  return fare === 0 ? 'Free' : `$${fare.toFixed(2)}`;
}
