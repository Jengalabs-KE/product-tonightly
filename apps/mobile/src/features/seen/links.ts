/** Links to the Seen pages this folder adds (hosted by `/seen`, like B17's other pages, see ../me/nav.ts). */
export const seenLinks = {
  findFriends: () => "/seen?view=find",
  invite: (token: string) => `/seen?view=invite&token=${encodeURIComponent(token)}`,
};
