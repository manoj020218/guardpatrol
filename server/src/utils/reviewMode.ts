/**
 * Google Play review account (User.reviewMode). Reviewers test from anywhere in the world, so for this one
 * account the site and checkpoint distance / accuracy limits are lifted. Fake-location detection stays on.
 * Only the demo agency's "Play Review Guard" has the flag; it is set by script, never from the dashboard.
 */
export const REVIEW_RADIUS_M = 20_000_000
export const REVIEW_ACCURACY_M = 100_000

export function reviewSite<T extends { radiusM: number; minAccuracyM: number }>(site: T, reviewMode?: boolean): T {
  return reviewMode ? { ...site, radiusM: REVIEW_RADIUS_M, minAccuracyM: REVIEW_ACCURACY_M } : site
}
