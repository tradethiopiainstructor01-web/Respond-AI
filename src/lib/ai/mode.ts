// Personal use: someone with no job title and no department gets a personal
// assistant with nothing about TradeEthiopia (own knowledge only, no company
// introduction). Everyone else is in company mode.

export function isPersonalUser(u: { jobTitle?: string | null; department?: string | null }): boolean {
  return !u.jobTitle?.trim() && !u.department?.trim();
}
