// The public addresses a build may carry. The staging build gives the browser the API as a path ("/_api"),
// so it follows whatever address the page was opened from. A path means nothing to the web server's own calls.

/** The setting only when it is a full address a server can call; a path or nothing is undefined. */
export const fullAddress = (value: string | undefined): string | undefined => (value && /^https?:\/\//i.test(value) ? value : undefined);
