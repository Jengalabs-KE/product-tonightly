/**
 * Unsaved work on the page: the tabs ask before leaving while a warning is set. One page at a
 * time sets it (the menu while its edits are not saved).
 */
let warning: string | null = null;
export const setLeaveWarning = (w: string | null) => {
  warning = w;
};
/** True when it is fine to leave (nothing unsaved, or the person said so). */
export const mayLeave = () => !warning || window.confirm(warning);
