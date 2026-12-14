/** Fired on window after a job is created or changed outside the page that lists it (e.g. from the + button). */
export const JOBS_CHANGED_EVENT = "jobs:changed";

export function notifyJobsChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(JOBS_CHANGED_EVENT));
}
