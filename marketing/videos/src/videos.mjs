/**
 * The nine videos: what is on screen, for how long, and the words over it.
 * Follows docs/marketing/CONTENT-CALENDAR-2026-12-22.md (M and V1 to V8). To change a video, change it here
 * and run `bash marketing/videos/make.sh`.
 *
 * title(seconds, [[at, words], ...])      flat Cobalt opening card; the first words are there from frame one
 * shot(seconds, words, clip, from, to, y) a piece of a filmed clip, between two of its marks ("mark+frames")
 *     y: where the top of the phone sits on the 1920-high picture. [[second, y], ...] moves it.
 *     A lower phone or a higher one is also how a chip we must not show stays out of the frame.
 * end(seconds, words)                     logo card
 */
// WORDS=english swaps the two lines that still need a Nairobi speaker's check for the calendar's English ones.
const english = process.env.WORDS === "english";
const title = (sec, lines) => ({ kind: "title", sec, lines });
const shot = (sec, words, clip, from, to, y = 440) => ({ kind: "shot", sec, words, clip, from, to, y: Array.isArray(y) ? y : [[0, y]] });
const end = (sec, words = "Everyone's in.") => ({ kind: "end", sec, words });

export const VIDEOS = [
  {
    id: "m-main", name: "From \"what are we doing?\" to \"It's on\"", length: [45, 60], cover: 0.9,
    scenes: [
      title(3.5, [[0, "So, what are we doing?"]]),
      shot(5, "Amani starts a plan.", "newplan", "open", "end", [[0, 440], [2.9, 440], [3.6, -170]]),
      shot(5.5, "One link. Amani sends it.", "invite", "open", "end"),
      shot(9, "Friends vote. No app needed.", "guest", "open", "end"),
      shot(7, "Totals, not names.", "vote", "open", "locked-4", [[0, 440], [2.9, 440], [3.7, -170]]),
      shot(5.5, "It's on.", "result", "deciding+12", "end"),
      shot(6, "The message is written. Amani sends it.", "booking", "open", "end", [[0, 440], [2.8, 440], [3.6, -170]]),
      shot(5, "Get there.", "night", "directions", "ride", [[0, 440], [0.6, 440], [1.1, -60], [2.4, -60], [2.9, 300]]),
      shot(5, "Square up.", "bill", "open+75", "share", 440),
      end(2.5),
    ],
  },
  {
    id: "v1-send-this-instead", name: "Send this instead", length: [15, 25], cover: 2.6,
    scenes: [
      title(3, [[0, "Always the one who has to choose?"], [1, "Send this instead."]]),
      shot(6, "Pick the occasion and the time.", "newbirthday", "open", "end", [[0, 440], [4.2, 440], [5, -170]]),
      shot(5.5, "The invite is written.", "invitebirthday", "open", "share-20"),
      shot(3, "You send it.", "invitebirthday", "share-20", "end"),
      end(2.5),
    ],
  },
  {
    id: "v2-form-ni-gani", name: "Form ni gani?", length: [15, 25], cover: 2.6,
    scenes: [
      title(3, [[0, english ? "So, what are we doing?" : "Form ni gani?"], [0.9, "...and the group goes quiet."]]),
      shot(5, "Send one link instead.", "guest", "open", "list+10"),
      shot(6, "Tap. Done.", "guest", "list+10", "end"),
      shot(5, "The votes come to one place.", "vote", "open", "lock"),
      end(2.5),
    ],
  },
  {
    id: "v3-no-download", name: "They don't have to download anything", length: [15, 25], cover: 2.6,
    scenes: [
      title(3.4, [[0, "Your friend won't download apps."], [1, "Good. They don't have to."]]),
      shot(4.4, "They open the link.", "note", "open", "list+6"),
      shot(3.2, "They tap.", "note", "list+6", "in+6", [[0, 440], [1.4, 440], [2.1, 300]]),
      shot(3.8, "That's it.", "note", "in+6", "end", 300),
      end(2.4),
    ],
  },
  {
    id: "v4-simply-decide", name: "Simply decide", length: [15, 25], cover: 1,
    scenes: [
      title(1.6, [[0, "Hate long votes?"]]),
      shot(4, "Tap Simply decide.", "simply", "open", "end", 760),
      shot(3.6, "One tap.", "simpleguest", "open", "in"),
      shot(2.8, "You're in.", "simpleguest", "in", "on-4"),
      shot(4, english ? "It's on. Friday, 8pm." : "Form iko set: Furahiday, 8pm.", "simpleguest", "on", "end", 660),
      end(2.4),
    ],
  },
  {
    id: "v5-only-you", name: "Only you need to know", length: [15, 25], cover: 2.6,
    scenes: [
      title(3.6, [[0, "Tight week?"], [0.9, "Only you need to know."]]),
      shot(4, "In the app, just for you.", "private", "open", "form-20", 780),
      shot(4.6, "Set your limit.", "private", "form", "nobody-26", 780),
      shot(3.8, "Nobody else sees it.", "private", "nobody-26", "end", 780),
      end(2.5),
    ],
  },
  {
    id: "v6-in-maybe-pass", name: "In. Maybe. Pass.", length: [15, 25], cover: 1.6,
    scenes: [
      title(2.4, [[0, "In."], [0.45, "Maybe."], [0.9, "Pass."]]),
      shot(6.6, "Swipe through the spots.", "swipe", "open", "done", 310),
      shot(2.4, "Done.", "swipe", "done", "end"),
      shot(4.4, "Time to go? Lock it.", "vote", "totals+20", "locked-4", [[0, 440], [0.8, 440], [1.6, -170]]),
      end(2.4),
    ],
  },
  {
    id: "v7-now-get-there", name: "Now get there", length: [15, 25], cover: 2.4,
    scenes: [
      title(2.8, [[0, "It's on."], [0.8, "Now get there."]]),
      shot(4.4, "See when to leave.", "night", "open", "directions"),
      shot(3.6, "Directions.", "night", "directions", "calendar-24", [[0, 440], [0.8, 440], [1.4, -60]]),
      shot(3, "Add it to your calendar.", "night", "calendar-12", "ride", 300),
      shot(2.4, "Your ride app, from the same screen.", "night", "ride", "end", 300),
      end(2.4),
    ],
  },
  {
    id: "v8-the-bill", name: "The bill lands", length: [15, 25], cover: 2.6,
    scenes: [
      title(3.4, [[0, "The bill lands."], [0.9, "Suddenly everyone needs the washroom."]]),
      shot(6, "Split it.", "bill", "open", "share"),
      shot(2.6, "Share it with the crew.", "bill", "share-6", "check-22", [[0, 440], [0.7, -110]]),
      shot(5.4, "Everyone sees their part.", "part", "mine", "paid-34", [[0, 440], [2.2, 440], [3.2, 220]]),
      end(3.6, "You pay each other.\nPlansy never\nholds the money."),
    ],
  },
];
