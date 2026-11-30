/**
 * Consent words, exactly as docs/legal/07-consent-wording.md v1 (B37). Shared: onboarding asks
 * them now, and later flows (Near me, invite from contacts) ask with the same words and ConsentCard. The app must show these
 * words and store the ID and version with each answer; a test compares them with the document.
 * Change them only with a new version there.
 */
export interface ConsentWords {
  id: "C-LOC" | "C-CON" | "C-SEN" | "C-PER";
  type: "location" | "contacts" | "sensitive_profile" | "personalisation";
  /** Stored as consents.wording_version. */
  version: string;
  title: string;
  body: string;
  yes: string;
  no: string;
  ifNo: string;
  checkbox?: string;
}

export const C_LOC: ConsentWords = {
  id: "C-LOC",
  type: "location",
  version: "c-loc-1",
  title: "Use your location?",
  body: "Tonightly uses your location while the app is open to show what's near you and to find places that are fair for everyone in your plan. We don't keep a history of where you've been. Friends never see your location unless you share it for a night.",
  yes: "Allow while using the app",
  no: "Not now",
  ifNo: "You can type an area instead, like \"Westlands\".",
};

export const C_CON: ConsentWords = {
  id: "C-CON",
  type: "contacts",
  version: "c-con-1",
  title: "Find friends from your contacts?",
  body: "Your phone scrambles each number before anything leaves it, and we throw away every number that doesn't match a Tonightly user. We never see names or other details. We only learn which of your contacts already use Tonightly. We never message anyone unless you pick them and tap Send.",
  yes: "Find my friends",
  no: "Invite by link instead",
  ifNo: "Share a plan link on WhatsApp or anywhere else.",
};

export const C_SEN: ConsentWords = {
  id: "C-SEN",
  type: "sensitive_profile",
  version: "c-sen-1",
  title: "Allergies, diet and faith",
  body: "Tell us about allergies or food rules so we can filter places and flag dishes. This can be sensitive information about your health or beliefs. It is used only to filter places. It is never shown to friends or venues, and never used for ads. Allergen information comes from venues; always tell staff about allergies when you order.",
  checkbox: "I agree that Tonightly can use this information to filter places for me.",
  yes: "Save",
  no: "Skip",
  ifNo: "You can still search and filter by diet each time, without saving it.",
};

export const C_PER: ConsentWords = {
  id: "C-PER",
  type: "personalisation",
  version: "c-per-1",
  title: "Picks made for you?",
  body: "Tonightly can learn what you like from what you open, save, vote for and book, and use it to suggest places and events. Turn this off and you'll see what's popular in your city instead.",
  yes: "Personalise for me",
  no: "Show popular picks",
  // docs/legal/07 gives C-PER no "if no" line; the body already says what happens.
  ifNo: "",
};

/** The rights line under the asks (Kenya Data Protection Act 2019, s.26; prototype screen 6). */
export const DPA_RIGHTS =
  "Your rights under Kenya's Data Protection Act 2019: you can say no, change your mind in Settings, get a copy of your data, or delete it at any time.";
