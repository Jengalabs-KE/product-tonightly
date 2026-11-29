# Respia (2020-2021) product record: readout A

Scope: the 40 files in listA.txt plus the image-only PDF "Discovery Research". Folder: `scratchpad/text/` (file names below are the `.txt` extractions). Respia is the eating-out and social app. Some files in the set belong to a separate restaurant queue/wait-list product, "ETA", and are marked as such.

## 1. Source list

Duplicates are noted as "= X" (identical text).

**Respia product specs and briefs**
- `App_Specs_.docx.txt`: "App Specification For Respia", the main spec (sections 1-3, feature list, structural flow). No date. = `RESPIA_ADMIN_Material_for_designers_SHARED_BY_LINK_App_Specs_.docx.txt`.
- `App_specification.docx.txt`: same spec as above, with trailing spaces only. = `RESPIA_ADMIN_Material_for_designers_App_specification.docx.txt`.
- `RESPIA_ADMIN_Material_for_designers_App_specification(1).docx.txt`: a truncated, earlier variant. The group section stops mid-sentence and the Profile and Review sections are fragments. It adds one line: "The order and content of these reviews on the personal feed is provided by the backend."
- `Prototype_Brief.pptx.txt`: 10-slide brief (login, post sign-up, restaurant feed, restaurant page, profile, personal feed, NDA close). = `Prototype_Brief(1).pptx.txt`, `RESPIA_ADMIN_Material_for_designers_Prototype_Brief.pptx.txt`, `RESPIA_ADMIN_Material_for_designers_SHARED_BY_LINK_Prototype_Brief.pptx.txt`.
- `RESPIA_ADMIN_User_Preference_Bubbles.docx.txt`: concept note on "preference bubbles" for reviews and feed ranking. No date.
- `RESPIA_ADMIN_Tags_feature.docx.txt`: tag vocabulary (categories listed in section 2). No date.
- `RESPIA_ADMIN_Material_for_designers_Features.docx.txt`: short list of extra feature ideas (ML keyword highlighting, trending, COVID safety emblem, friend tagging, web link for non-app voters). No date.
- `RESPIA_ADMIN_Untitled_document.docx.txt`: problem and motivation notes ("people love to eat out", "no exclusive platform exists for both sides' demand"). No date.
- `Changes_to_wireframe.note.txt` (handwritten): review flow (overall slider, tags, custom tags), tags as restaurant-feed filters, time-range slider for groups, a constant "can't make it" button. Undated.
- `Feature_design_.note.txt` (handwritten): review card and reactions ("Great Ambience", view more, slide down), restaurant menu, story reels, map, recommended reviews and popular tags. Undated.
- `Final_changes.note.txt` (handwritten): remove sort title; remind the user of the suggestion limit; move distance and an address-on-map link up; a decided-restaurant screen without up/down votes. Undated.
- `Long_review_.note.txt` (handwritten): long-review templates and layouts; user-customisable; "creators content??". Undated.
- `Wireframe_analysis_.note.txt` (handwritten): search bar with quick filters; cuisine search; reactions on comments (up/down vote); "Right Now" mode; HFD changes (more diets, creative sign-in, tags as filters). Undated.
- `Notification_.note.txt`: 22 bytes, effectively empty.
- `RESPIA_ADMIN_Designer_Assessment_.docx.txt`: notes on a designer candidate and a second studio (see section 6).
- `RESPIA_ADMIN_Material_for_designers_Questions_for_Nickelfox.docx.txt`: questions for the design studio Nickelfox (group flow, process, budget). No date.
- `RESPIA_ADMIN_Material_for_designers_Discussion_agenda.docx.txt`: agenda for the first call with designers. No date.
- `RESPIA_ADMIN_Material_for_designers_Email_Template.docx.txt` = `Email_Template.docx.txt`: outreach email to design studios (NDA, zoom call, brief link).
- `RESPIA_ADMIN_Material_for_designers_Meeting_Schedule.xlsx.txt`: a schedule of about 10 meetings, serial dates 1-10 Jul 2020 (the extraction is raw cell values).
- `RESPIA_ADMIN_Material_for_designers_Questions_to_ask_-_legal.docx.txt`: legal questions (company formation, NDA scope, contract by country). No date.
- `RESPIA_ADMIN_Nickelfox_Wireframe_comments_Sept_2_.docx.txt`: 1 byte, empty. The Sept 2 comments exist only by name.

**UX discovery**
- `RESPIA_ADMIN_Material_for_designers_UX_DISCOVERY_Discovery_process.docx.txt`: project goals, problems to solve, and the process to follow (dated Jul 2020 by file metadata).
- `RESPIA_ADMIN_Material_for_designers_UX_DISCOVERY_Discovery_Research_.pdf.txt`: empty text layer. The PDF is 8 handwritten and scanned pages. I read them from the embedded images (section 6). Dated Jul 2020 by file metadata.

**Pitch, questions and critique**
- `Questions_for_Restaurants_.docx.txt` = `RESPIA_ADMIN_Questions_for_Restaurants_.docx.txt`: restaurant interview guide, mixing general tech questions with Respia-specific ones (Yelp advertising, monitoring Yelp reviews). The rest is ETA (queue) questions.
- `RESPIA_ADMIN_Yelp_is_shit_LOL.docx.txt`: notes on Yelp's review filtering and advertising model, with forum quotes.
- `RESPIA_ADMIN_Email_Template_to_Restaurants.docx.txt`: a research outreach email to restaurants. It is a student research request, closer to ETA than Respia.
- `Restaurant_Input_.note.txt`: ETA restaurant wait-list dashboard ideas. Not Respia.
- `Toast.note.txt`: ETA cost comparison against Toast. Not Respia.

**Other files in listA:** none. The full `text/` folder also holds Respia pitch, business plan, elevator pitch, and presentation files that were not in listA. They are out of scope for this readout.

## 2. Features, screens and flows

**Onboarding and sign-in**
- Splash (`App_Specs_`, section 3, item 2): animated or illustrated, 3-5 seconds, shown on every launch.
- Location permission requested after first install, "minimal effort while not disengaging" (item 3).
- Guest login: basic browsing without an account. Group, review and social actions prompt sign-up (item 4).
- Sign-up or login (item 5): Google, Apple, or email. Sign-up fields: name, email, password with confirm, phone number. The spec wants real names: "more real than Twitter".
- New-user onboarding (item 6): (1) "Food Allergy" page for intolerances and allergies, (2) "Food Preference" page for favourite foods and cuisines. Animated allergen pictures. Goal: "gather as much information as we can without making it a restless process" (Slide 5 and the sign-up notes also say post sign-up should cover allergies and dislikes).
- Intent: when a restaurant has high allergen risk, warn the user (section 2, On-Boarding).
- Vegan and vegetarian are the "barrier-free" options (section 2). `Wireframe_analysis_`: replace the three vegetarian options with more diets (vegan, pescetarian).

**Profile and preferences**
- Profile (spec item 11; slide 8): name, image, follower count, reviews written, favourite spots, facts such as favourite cuisine, a Follow button, and restaurants visited.
- Preferences: allergies, dislikes, cuisines (onboarding above).
- `User_Preference_Bubbles`: reviews are "personal to each user". Users form "micro-communities" by preference or follow links (section 7 has the full model).

**Search and discovery**
- Restaurant feed (item 8): search bar at top, change location, filters (distance, cuisine, open now, rating, price range, "etcetera"). Each card shows name, image, rating, verified tick, 1-2 line description, favourite button, and "suggest to group" when a group is active. Tap opens the restaurant page.
- Quick filters (`Wireframe_analysis_`): common filters as one-tap chips, not three steps. A cuisine search box instead of scrolling.
- Tags as filters (`Changes_to_wireframe`): tags on the restaurant feed; a "see more" pop-up to search a longer tag list.
- "Right Now" option (`Wireframe_analysis_`): users who want to eat within an hour; mostly walk-in venues.

**Restaurant page (spec item 9)**
- Name, images, location, opening hours, contact, other details, tags, menu (list and snapshots, searchable), reviews. Buttons: Favourite, Reserve, Review, Suggest.
- Menu filters (section 2, Restaurant Page): vegetarian, heavy meal, allergy info in two views ("my allergy" and "other people's allergies"), and popularity ("hopefully").
- Credential mark: restaurants that share menu names, allergy data, calorie and nutrient data earn a mark (section 2, Restaurant Feed; App_Specs_ section 2). Also a possible COVID health and safety emblem (`Features`).

**Group decision (spec item 10, plus section 2)**
- Forming a group: invite recents, contacts, or share a keycode. Create a new group or join an existing one.
- Activation: a member picks occasion (Breakfast, Lunch, Dinner, Munchies), a date and a suggested time. The app posts an automatic chat in the group ("Hey does Dinner today at 9pm work for you guys"). A push goes to members to stop "spontaneous active groups".
- Responses: "Works for me", "Suggest a different time", "I can't make it" (a no, and that member cannot suggest restaurants). The backend proposes the most viable option when people conflict.
- Suggesting: the group has a limit on how many restaurants each person can suggest (number not set). Sources: restaurant feed, personal feed, favourites, and possibly a "Right Now" list. A reminder push fires if a member has not suggested by a deadline.
- Voting: "Yes", "No", and a third option (not named). Members see the venue's details. Voting runs in parallel with suggesting. Reminder push if a member has not voted.
- Decision: a decision "splash" while the backend computes the best place. Then book if space exists; otherwise offer other options. If the venue does not take bookings, suggest ETAs.
- `Changes_to_wireframe`: time chosen as a slider range (times that fit each person), with the organiser confirming the agreed range. A booking window then shows slots inside that range.
- `Changes_to_wireframe`: "can't make it" must stay available throughout ("things come up").
- `Final_changes`: after a decision, show a simple screen with no up/down votes.
- Non-app voting: give voters without the app a web link (`Features`).
- Group feature is described as "anonymous" input (section 2), though members see each other's responses in the chat.

**Reviews and ratings**
- Overall rating: a slider for the whole experience (`Changes_to_wireframe`).
- Multi-criteria rating (section 2, Personal Feed): 3-5 criteria, named variously as taste, service, vibe, ambiance, authenticity, attitude. The spec calls it "sterical" (spatial) rather than planar.
- Tags during review: a selection, plus a way to type a custom tag. Two review pages may collapse into one scrollable page (`Changes_to_wireframe`).
- Review card (spec item 7): reviewer image and name, restaurant name, spatial rating, content (images or text), like, comment.
- Comments: only the original poster can reply. Others can view and react (item 7).
- Reactions: reaction box on a review; up and down vote on comments (`Feature_design_`, `Wireframe_analysis_`).
- Long review: a library of popular layouts and templates, plus a custom layout (`Long_review_`).
- Review flow: spec item 12 says "still working on how the review process could work". The notes are the only detail.
- Review tags vocabulary (`RESPIA_ADMIN_Tags_feature`): categories are time of day (Breakfast, Brunch, Lunch, Midday, Dinner, Late night); company (With friends, With family); taste (Tasty, Yummy, Delicious, Food not so good, Small/Large portion); vibe (Chill, Nice music, Party music, Country music, Fine dining, Casual, Good for dates, Coffee time, Travel, Food, Good wine, Good cocktail, Gourmet, Great chef, Cafe, Food porn, Healthy, Foodie, Seafood, Steak); meal type (Quick bite, Course meal); service (Self serve, Served food, Great service, Slow service); plus "(City name) food".
- Tags are auto-built from review keywords and shown on the restaurant page. Feature idea: ML highlights keywords such as "delicious" in review text (`Features`).

**Feeds:** see section 3.

**Friends and social**
- Follow users (profile). Tag friends in reviews (`Features`).
- Feed shows reviews from followed users (section 3).

**Restaurant side**
- Verified tick on restaurant cards (item 8).
- Restaurant "credential mark" for information shared (section 2).
- Restaurants can edit their own page to be "useful, helpful, and beautiful" (section 2). Restaurants can be rewarded for better experiences.
- Consultancy: restaurants get trend and customer-input advice (`Project Goals`).
- Booking and reservation: a Reserve button on the restaurant page. Group booking when the venue takes reservations.
- No restaurant back-office flows are specified in these files. The ETA dashboard (`Restaurant_Input_`) is a different product.

**Booking and ordering:** the spec only covers the reserve button and group booking. Nothing on ordering.

**Admin:** no admin or moderation screens are specified. The Yelp notes (section 5) suggest the team wanted review credibility to be "an efficient monitoring system ... credibility and monetization" (`Yelp_is_shit`).

**Notifications:** group chat auto-message; push for group activation; push to suggest if not yet suggested; push to vote if not yet voted (spec item 10). Notification timing is not specified.

## 3. Feeds and rankings

- **Personal feed (spec item 7 and section 2):** reviews from (a) users you follow, (b) restaurants near you, (c) nearby popular users and trending restaurants ("maybe"). Order and content "provided by the backend" (variant file). Cards for trending places "maybe advertised" (`App_specification(1)` and `App_Specs_`).
- **Restaurant feed (item 8):** nearby restaurants, filtered by distance, cuisine, open now, rating, price, and occasion (from onboarding preferences). Ranking not specified beyond that.
- **Trending and occasion collections:** section 2 example "Places for Good Dates", listing trending places with reviews summarised by occasion and cuisine. The spec also says reviews are "collected by occasions and cuisines".
- **Right Now (walk-in):** restaurants open for a walk-in within an hour (`Wireframe_analysis_`).
- **Favourites archive:** saved places; also a source for group suggestions.
- **Story reels / recommended reviews / popular tags / map** (`Feature_design_`): a page mixing reel-style reviews, recommended reviews, popular tags, and a map view.
- **Preference-bubble ranking** (`User_Preference_Bubbles`): a review is shown to a user when it matches their "preference constraints" and an interaction chain links them, e.g. user A (looking for "good for dates") sees that user B, who is linked to user D, liked D's date-night review. Goal: "less wastage of time" and "a decision backed by familiarity". Ranking inputs are follows, eating-out companions, past impressions, and tags.
- **Feed that "refines by itself"** (`Project Goals`): good reviews raise the quality of the feed over time. The mechanism is not specified.
- **Group suggestion pool:** restaurants from the restaurant feed, personal feed or favourites (section 3, item 10).
- **Group decision ranking:** the backend "calculates which place is most likely the best choice" from yes/no votes. The formula is not specified.

## 4. Problems the product was meant to solve

**Diners** (from `Project Goals` and `Untitled_document`, with no survey data in these files):
- "The stress to decide where to eat in a group" and "the unfairness": selecting a place makes the chooser responsible for the group's satisfaction (section 2, Group Page).
- Fake and solicited reviews, and platforms that allow them.
- Reviews are hard to browse: "hardship to look through other people's reviews". Users must know a restaurant's name, or browse one restaurant at a time (section 2, Personal Feed).
- Reviews lose value ("devaluation of reviews on some platforms").
- Allergy awareness is "lacking" on platforms.
- Reviewing is boring: "making reading reviews less boring by including social interaction".
- A demand gap: "no exclusive platform exists for both sides' demand" (`Untitled_document`). Also "people do not feel the need to share their thoughts" and "hurdles to create good inputs from introspection".

**Restaurants:**
- They rely on reviews, but platforms allow "dirty competition": winning by gaming the system or marketing, not by quality.
- "There is no platform which ties customers for restaurants."
- Restaurants "demand a better reviewing system" (`Untitled_document`).

**Evidence:** The files contain no survey results, interview quotes or numbers. The discovery PDF says the team's own customer research was in a Google Form, and the note asks "what happened to the Google form we created??" (section 6). The restaurant interview guide (`Questions_for_Restaurants_`) has no answers in the set.

## 5. Competitor critique

**Yelp** (`RESPIA_ADMIN_Yelp_is_shit_LOL`, a collection of notes and forum quotes; the quotes are not verified):
- Unrecommended reviews: good reviews get hidden "due to inefficient review monitoring". The note argues that an efficient monitoring system based on credibility makes the unrecommended section unnecessary.
- Advertising link: the note alleges that Yelp hides positive reviews from businesses that stop paying for ads, and hides positive reviews even from paying ones. It says advertising and reviews "should not interfere ... they are 2 independent variables".
- Low-activity reviewers: forum quotes say reviews from inactive accounts do not count.
- The Respia position: "Let us do the work of filtering fake reviews, in a manner that doesn't depend on you paying us."
- Yelp in the restaurant interview guide: "Do you use Softwares such as Yelp to advertise?", "Do you monitor your Yelp reviews?", "How do you feel about current advertisement systems?"

**Google and Facebook** are cited as "mostly unfiltered" review platforms, with different score patterns (`Yelp_is_shit`, a forum quote).

**OpenTable and Yelp** are named as reservation platforms (`Questions_for_Restaurants_`, ETA-related), not critiqued.

**Zomato, TripAdvisor, and other review and food-delivery apps:** not mentioned in the listA files. Delivery platforms (Postmates, Grubhub, DoorDash) appear only in the restaurant interview guide, as order sources.

**Toast** (`Toast.note.txt`, ETA-related): a POS cost comparison. Handwritten and noisy. Toast is priced at about 165 a month with no hardware. The ETA plan is about 50 a month plus about 700 one-off hardware. This is not a Respia critique.

**Competitor analysis in the product wireframes:** `Wireframe_analysis_` mentions "HFD" (the earlier prototype name, meaning unclear). The notes say changes were made to the earlier version.

## 6. UX research, personas and wireframe feedback

**Discovery research PDF (8 pages, handwritten and scanned; read from embedded images):**
- Page 1: "Respia" notes. Customer research is still open ("what happened to the Google form we created??"). Personas are needed for the designers: "focused, concised user models", i.e. the users who will use the app. Question: "Are we looking for a MVP or a representative model?" Answer in red: an MVP is "version of product with just enough features to satisfy early customers and future developments". A Wikipedia-style MVP definition is pasted below (purposes: test a hypothesis with minimal resources, accelerate learning, get the product to early customers quickly, brand building).
- Page 2 (handwritten): "Discovery Process": exploratory research (broad to narrow), and "guerilla research" as a low-cost option. Methods: user interviews, questionnaires (Google Forms, SurveyMonkey, Typeform). Ways to fill them: social media, paid panels, "survey circle". Ask Nickelfox for their discovery insights. Then workshops.
- Page 3: a workshop method flow (third-party diagram, logo cut off). At start: define goals and problems, map domain, identify users. During workshops: develop personas, discover user needs, create user stories, prioritise needs; discover scenarios, define user journeys, identify gaps. At end: manage risks, define MVP. Learning: review process, design for cultural context, build capacity.
- Pages 4-8 (handwritten, one long page): six steps.
  1. Define project goals and business problem (1 hour): what problem, what goals, list business problems. Problem analysis: key problems, causes, effects; convert negatives into solutions.
  2. Identify users and groups (1 hour): decisions around user needs and motivations; pain points; who will use the app (age, location, interests); psychographics (personality, values, behaviour, habits); core users versus "key users"; group users with similar needs.
  3. Develop user personas (2 hours): personas "who embody specific key characteristics of target user groups"; so the team knows the key users; use a template; base on step 2.
  4. Discover user needs (1 hour): each persona's expectation, task, feature request, or frustration. Create a priority list.
  5. Discover scenario triggers and outcomes (1 hour): when users face a problem and what triggers them to use the app. Also "how will we know when they have achieved their goal".
  6. Define user journeys (1.5 hours): map the whole journey through the app, before, during and after use.
  - Conclusion: all six steps are essential. Most tasks can be done with Nickelfox or in-house. All should read each step and follow the time guidelines.

**Designer process (`Discovery_process`, `Nickelfox` questions):**
- Analysis, complete feature set, competitor review, flowcharts, screen connections, wireframing "complete blueprint", weekly reports, branding (logo, iconography, colours).
- Design brief: "minimalistic, smooth, and comprises creative color choices" (`Email_Template`). Interaction design "to maximise user-friendliness".

**Personas:** the files do not contain persona profiles. Personas were planned, not drafted.

**Wireframe feedback** (handwritten notes, dated only by context):
- Reviews: first review page should show overall slider and tags. Collapse two review pages into one scroll if space allows (`Changes_to_wireframe`).
- Restaurant feed: tags as filters; "see more" pop-up for a longer tag list.
- Group time selection: range slider instead of buttons; booking window after decision (`Changes_to_wireframe`).
- Group: "can't make it" always available.
- Restaurant card: move details down to show distance; add address-on-map link (`Final_changes`).
- Group suggestions: remind users of the suggestion limit (`Final_changes`).
- Decided restaurant: a simpler screen with no vote buttons (`Final_changes`).
- Review reactions: react to comments with up and down votes (`Wireframe_analysis_`).
- Search: quick filters and cuisine search (`Wireframe_analysis_`).
- Sign-in page: "more interesting and creative" (`Wireframe_analysis_`).
- Diets: more than three choices, e.g. vegan and pescetarian (`Wireframe_analysis_`).
- Long reviews: templates; "how do we make it customisable?" (`Long_review_`).

**Designer assessment (`Designer_Assessment_`):** one candidate had decent design and was "honest" about quality and illustration. The quote was $1,400 fixed price for a standard food app with a few extras, or $30 an hour (negotiable). A larger studio was "more expensive and better quality". Budget was discussed in the Nickelfox questions: "5k is kind of a lot for us" (`Questions_for_Nickelfox`).

## 7. Open questions and ideas not settled

- **Review process:** the spec's review page is blank ("still working on how"). Review layouts, templates, and customisation are open (`Long_review_`).
- **Rating model:** the criteria differ across files (taste, service, vibe, ambiance, authenticity; with "attitude" in the variant). The "sterical" rating is not defined.
- **Preference bubbles:** the matching rules and data thresholds are not defined. The note says reviews "are not exposed to people sharing the same preference", which contradicts the bubble idea and may be a typo. This needs a decision.
- **Feed ranking:** the backend "provides" the feed order, but the ranking inputs and weights are not specified. Also whether "trending" is in or out ("maybe" in the spec).
- **Restaurant data:** allergy data, calorie data, and menus must come from restaurants. The files do not say how restaurants sign up, get verified, or are paid. The credential mark's rules are open.
- **Monetisation:** "maybe advertised" cards and "hopefully" availability. No plan. The Yelp critique implies a principle of keeping ads separate from reviews, but no model is set.
- **Group logic:** suggestion limit (number not set); voting scale (third option unnamed); scoring formula; what happens with conflicting times beyond "backend produces the most viable option"; anonymous voting versus visible responses; how the time range slider and organiser confirmation interact.
- **Booking:** which restaurants take bookings; how ETAs are estimated when they do not; crowding estimates (`Questions_for_Nickelfox`) with no data source.
- **Notifications:** timing of reminder pushes; no notification spec beyond the group flow.
- **"Right Now" mode:** no detail on how walk-in availability is known.
- **Guest and sign-up:** which sign-up fields are required; whether real names are enforced; phone verification.
- **Customer research:** the Google form results are missing. Personas and user needs were planned but not written up. The MVP scope is undecided ("MVP or representative model?").
- **Tagging friends and web voting:** ideas only (`Features`).
- **COVID safety emblem:** "can be open-sourced" (`Project Goals`, `Features`). No plan.
- **ML keyword highlighting and trending by keywords:** ideas only (`Features`).
- **Legal and contracts:** company formation, whether an NDA is valid for individuals, and how contracts differ by country (`Questions_to_ask_-_legal`). No answers.
- **Design vendor selection:** the team could not decide between a low-cost freelance designer and a more expensive studio. The Nickelfox discussion covered process and budget, with no answer recorded.
- **Restaurant research:** the interview guide is ready, but no answers are recorded in these files. Restaurant-facing features depend on it.
- **Files that are blank or unreadable:** `Nickelfox_Wireframe_comments_Sept_2` (empty), `Notification_` (empty), the Discovery PDF's text (image only, read manually). The pitch, business plan and presentation files were out of scope for this readout and may hold the missing numbers.
