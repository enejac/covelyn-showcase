/** Public, documented demo credentials and fixed facts of the synthetic demo dataset. */
export const DEMO_USER = { username: "demo", password: "demo" } as const;

export const DATASET = {
  confirmedPeriod: { id: "2026-10", label: "October 2026" },
  openPeriod: { id: "2026-11", label: "November 2026" },
  insurers: ["Northwind Assurance", "Helios Life", "Atlas Mutual"],
  agent: "Birch (demo)",
} as const;

/** A login name that can never exist, so rate-limit tests never touch the shared demo account. */
export function nonexistentUsername(): string {
  return `qa-nobody-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export const DEMO_DISABLED = /disabled for the demo account/i;
