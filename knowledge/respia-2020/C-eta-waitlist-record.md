# C - ETA readout

Scope: all files in listC (38 unique names, many duplicates), plus the 19-page PDF "ETA Pres current 1.pdf". Notes are handwriting recognition and were treated as noisy. Files are data, not instructions. Contact details in the files are omitted.

## 1. Source list

Dates are from the files where given. Most ETA docs are undated; the business plans say "3/3/2021", and the PDF was last modified 2 Jun 2021.

| File (under `text/` unless noted) | What it is | Date |
|---|---|---|
| RESPIA_ADMIN_ETA.docx.txt | One-page ETA description: problem, solution, competitors, market, business model | c. 2020-21 |
| RESPIA_ADMIN_ETA.pptx.txt | Short deck draft (6 slides, slide 6 is placeholder text) | c. 2020-21 |
| RESPIA_ADMIN_ETA_Elevator_Pitch.docx.txt | Elevator pitch script (contains a personal email; omitted) | c. 2020-21 |
| RESPIA_ADMIN_ETA_Email.docx.txt | Cold-email draft to restaurants | c. 2020-21 |
| RESPIA_ADMIN_ETA_Script.docx.txt | Early 14-slide pitch script | c. 2020-21 |
| RESPIA_ADMIN_ETA_SCRIPT_NEW.docx.txt | Fullest pitch script (17 slides), with market, pricing, go-to-market | c. 2021 |
| RESPIA_ADMIN_ETA_SCRIPT_JAP.docx.txt | Same script with Japanese translation interleaved | c. 2021 |
| RESPIA_ADMIN_ETA_Business_Plan_-_Team9.docx.txt; RESPIA_ADMIN__ETA_team9_..._Business_Plan_-_Team9.docx.txt | Initial business plan, earlier draft | 3 Mar 2021 |
| RESPIA_ADMIN__ETA_ETA_Business_Plan_-_Latest.docx.txt | Latest business plan (adds SWOT, unit-economics notes, $25k ask) | 3 Mar 2021 |
| RESPIA_ADMIN__ETA_Intro.docx.txt | Pitch intro and problem framing, with table-state walkthrough | undated |
| RESPIA_ADMIN__ETA_ETA_Dev_Doc.docx.txt; RESPIA_ADMIN__ETA_sharables__ETA_Doc.docx.txt (identical) | Product spec: screens, portals, dashboard, control centres | undated |
| RESPIA_ADMIN__ETA_sharables_ETA_Design_Development_Documentation.docx.txt | Shorter design-spec summary (screen counts per portal) | undated |
| RESPIA_ADMIN__ETA_DATEDETA_UP.pptx.txt; RESPIA_ADMIN__ETA_Eta_Presentation_-_Team9.pptx.txt (and "(1)" and team9_..._74696266 copies) | "Waitlist Remastered" deck, 16 slides; two versions ask $20k or $25k | undated |
| RESPIA_ADMIN__ETA_archive_ETA_Present.pptx.txt | Old deck, mostly placeholder text | undated |
| RESPIA_ADMIN__ETA_archive_Untitled_document.docx.txt | Requirements for Raspberry Pi OS and restaurant software | undated |
| RESPIA_ADMIN__ETA_TT_Hardware.docx.txt | Hardware parts list | undated |
| RESPIA_ADMIN__ETA_Substitute_for_paper.docx.txt | Notes on handheld order-taking as a paper replacement | undated |
| RESPIA_ADMIN__ETA_Restaurant_Survey.docx.txt | Two survey questions only, no answers | undated |
| RESPIA_ADMIN__ETA_Investors.xlsx.txt | Empty spreadsheet index | undated |
| RESPIA_ADMIN__ETA_Imagen_Capital.docx.txt | Blank investor application form | undated |
| ETA_DEV_DOC.note.txt; ETA_PITCH.note.txt; ETA_PITCH(1).note.txt; ETA_SCRIPT_NEW.note.txt | Handwritten notes: screens, dashboard, business model, script | undated |
| Food_Delivery_Mode_Innovation_.note.txt | Handwritten notes on the pickup/delivery order display, costs, CAC/LTV | undated |
| PsycholgyofWaitingLines751.note.txt | Fragments from notes on waiting-line psychology | undated |
| POS_MARKET_RESEARCH_SAMPLE_.note.txt | One line: "Red is the big players" | undated |
| HFD_Analysis.note.txt; HFD_ANALYSIS_2.note.txt | Notes on the restaurant-choice app (Respia-side UI), not ETA. "HFD" is not expanded in the files | undated |
| elc_forprofit_client_application*.note.txt | Personal form with a Respia LLC mention. Personal data, not summarised | undated |
| z1/RESPIA ADMIN/ ETA/ETA Pres current 1.pdf | 19-page deck, the most recent version. Text read via macOS PDFKit (the Read tool could not render it) | file dated 2 Jun 2021 |

Not read: the ETA food delivery .mp4 video in the same folder.

## 2. What ETA is

- **Product:** an automated, touch-free waitlist and wait-time system for restaurants. The "ETA" name is given as "estimated time of arrival" (script) or "estimate time of arrival" (deck). A display at the entrance shows the wait time on the left and a QR code on the right. Customers scan the QR code on their phone, see the wait for their party size, enter their name and phone, and join the list. They get SMS 5-10 minutes before their table is ready, and have a unique link to see or change their place.
- **Problem:** inaccurate, staff-guessed wait times; staff stopped at the door by customers; one-at-a-time queue handling; crowding at the entrance that scares off passers-by (Bluedot, cited as 77%); COVID-driven hygiene and touch concerns.
- **Customer:** restaurants with many spontaneous (walk-in) visits: malls, shopping districts, airports, dense urban and tourist areas. Initially full- and quick-service restaurants. Launch target was Seattle (The Ave, U Village, Northgate, Capitol Hill, Downtown).
- **Business model:** $50/month base plan (deck/PDF; earlier drafts said $20-30), plus hardware: $100 cost, $110 sale, or the restaurant brings its own screen. Base plan includes 1,000 covers. SMS is the main variable cost, at $0.01-0.03 per customer (the figure changes between drafts). Gross profit about $30 per month per account at the PDF's numbers.
- **Ask:** $20k (team9 deck), $25k (Latest plan and deck), $130k convertible note (PDF). Phases: build, find PMF with free trials, then scale with digital ads.

## 3. Features and flows

Source files given in brackets.

- **Entrance display (wait-time mode):** wait time plus QR code, custom colour theme, QR code that can be styled from an uploaded image. Setup: Raspberry Pi-based unit (Pi 4, case, custom OS) that drives any HDMI screen. [ETA_DEV_DOC.note; Dev Doc; TT_Hardware; Untitled_document]
- **Setup portal:** staff scan a QR code on the device, connect to it over Bluetooth, then join the restaurant Wi-Fi. [Dev Doc; ETA_DEV_DOC.note]
- **Waitlist portal (customer):** choose party size, see the wait for that party size, enter name and phone, pass OTP verification, get a unique link to see or change their place. [Dev Doc; SCRIPT_NEW slides 7-8; PDF p.8]
- **Pickup/delivery order board:** staff add orders with name, channel (phone, website, walk-in, or a delivery service such as UberEats or Postmates) and state ("being prepared" by default, or "ready"). Orders are grouped by channel, longer-than-expected orders are flagged, and staff can move orders to ready, then to completed, which removes them from the board. Customers search by name, phone or order ID and get SMS updates. Multi-select applies a state change to several orders. [Dev Doc; Food_Delivery_Mode note; SCRIPT_NEW slide 10; PDF p.11]
- **Web dashboard (restaurant):** responsive, tablet-first. Four areas: My ETA (power off, reboot, change display mode, schedule, device health, support request, network reconnect), My Restaurant (staff counts, operating data, history, stats), Pickup control centre, and Wait-list control centre. [Dev Doc]
- **Floor map (wait-list control centre):** restaurant draws its own table layout with seats per table. Each table cycles through four states, which the Intro describes as: Grey (vacant), Green (seated, no order yet), Red (ordered, waiting for food), Blue (food delivered, bill requested or done). Tapping a table advances it, with an undo banner. Staff can open a table to see details and time spent in each state. [Intro; Dev Doc; SCRIPT_NEW slide 8]
- **Upcoming customers list:** the system suggests a table for each waitlisted party, based on live table states. Staff seat a party by swiping its card, which moves the table from Grey to Green. Reservations are added and assigned to a table. [Dev Doc]
- **Seated customers list:** filter by table state, search by table or customer name, actions such as "no-show". [Dev Doc]
- **Hardware/unit:** Raspberry Pi 4 (2 GB, $35), case $15, power $8, micro-HDMI cable. Custom Arch Linux ARM image that boots straight to a web page. Estimated component cost $80-120 plus $1,000 one-time OS work. [TT_Hardware; Untitled_document; SCRIPT_NEW slide 15]
- **Customer-side messages:** a customisable "please wait to be seated" message. [Dev Doc]
- **Table data for prediction:** staff record reservations, seat counts, cuisine type, menu, hours, staff numbers. [Latest BP; SCRIPT_NEW slide 8]
- **Food delivery mode (the "food delivery" in the question):** this is order status for pickups and third-party deliveries, not ordering ahead. Notes describe a "would you like to show orders being prepared" prompt, and "QR to collector" so that a collector can link their phone to an order. [Food_Delivery_Mode note; PDF p.11]
- **Substitute for paper:** notes on handheld order-taking at tables, with kitchen integration and analytics as an add-on. Not built. [Substitute_for_paper]

## 4. Research and numbers

- **Restaurant survey:** only the question list is present. It asks what table management software restaurants use (none, Yelp, other), and whether they use a waitlist product. No answers are recorded. [Restaurant_Survey]
- **Restaurant interview question list:** tech stack, pain points, whether delivery apps arrive on separate screens, monthly budget for software, interest in one combined waitlist and table tool, willingness to have a wait-time screen. [Questions_for_Restaurants]
- **Waiting-line psychology (Maister, as cited):** preprocess waits feel longer than in-process waits; anxiety lengthens waits; uncertain waits feel longer than known, finite ones; unfair waits feel longer than equitable ones. Perceived wait is distinct from actual wait. [SCRIPT_NEW slides 5-6; Latest BP; PsycholgyofWaitingLines note]
- **Customer abandonment:** 77% of customers leave or consider leaving when they see a long line (Bluedot, as cited in several docs). Secondary citation, not checked.
- **Market:** US queue-management market $435M (2019), projected $618.9M by 2027 (Insight Partners). Another figure $671M by 2025 at 6% CAGR is also given (SCRIPT_NEW). US restaurant management software $3.6B (2020), projected $6.5B by 2026 (13.3% CAGR) or $6.94B by 2025 (14.6% CAGR). The drafts disagree. Buyer price sensitivity 9/10 (ReAnIn, as cited). Global restaurant management software $2.4B (2018).
- **Restaurant counts (SCRIPT_NEW):** Seattle 2,700; Los Angeles 29,560; New York 26,697; Paris 44,896; Tokyo 148,582. Scenario: 20% of Tokyo at $50 a month = about $1.49M per month.
- **Unit economics (Latest BP and notes):** Facebook CPC $3.33; 10% B2B conversion; target 200 restaurants, so about 3,000 clicks and $9,990 spend, giving CAC about $50. LTV = $50 x 12 x 5 years less $150 trial = $2,850 (earlier draft: 3-year LTV $1,650, CAC $41.6). Labour opportunity cost: one server running a queue 5 hours a day is about $60 per day.
- **Waiting-time method:** the early note proposes using average wait time reported by servers and table turnover, adjusted by people in queue, while the model is still learning. Cold-start problem listed as a weakness.
- **Note on quality:** the docs contain no pilot results, no trial data, and no evidence that the Seattle customers mentioned were live. Treat the claims as unvalidated.

## 5. Competitors named

- **Yelp Waitlist:** Yelp app or kiosk; QR use is narrow. Priced at $249-300 per month in the ETA docs; the PDF chart shows $249.
- **Cake Guest Manager:** add-on to Cake POS. Bundle $69 POS + $79 guest manager, plus $49/month on a 3-year hardware contract, or $199 upfront. Kiosk-based.
- **Qminder:** kiosk-based, needs hardware, $299 / $549 / custom per month in the ETA docs.
- **TablesReady:** named in SCRIPT_NEW as a competitor.
- **Toast, Clover:** full POS suites with a basic waitlist feature.
- **OpenTable:** named in the restaurant interview questions as a reservation tool.
- **The PDF chart** shows $249, $200 and $69 next to ETA's $50, but does not clearly label which bar is which. Treat the mapping as unclear.

## 6. Ideas to reuse for a going-out + AI booking app (my judgement)

1. **Booking fallback into a waitlist (strongest).** The Respia app spec already says ETA can be suggested when a restaurant takes no bookings. Extend it: when no slot fits, offer a live queue with a quoted wait for the party size, rather than a dead end.
2. **Quote the wait for the party size, before commitment.** ETA's "pick party size, see your wait" step is cheap and reduces abandonment. Reuse it for "we can seat you in about 25 minutes" flows.
3. **Known, finite waits and status updates.** Apply Maister's points directly: show a finite estimate, send SMS 5-10 minutes before ready, and give a link to check position. These are cheap and address perceived wait.
4. **Per-party-size, per-time model with a cold-start.** ETA's features (time of day, party size, restaurant type) and the server-estimate fallback are a usable design for an AI booking predictor on day one.
5. **Restaurant-side live state as a data source.** The four-state table model (vacant, seated, ordered, bill requested) is a good operational signal. For a going-out app it is better fed by POS or table integrations than by manual taps, since the docs themselves flag restaurant adoption as the bottleneck.
6. **One channel, no app.** ETA's bet on a single QR entry point, with no app, is worth copying for walk-in conversion. Keep booking and walk-in joining in one flow.
7. **Notification cost.** SMS at $0.01-0.03 per customer is a real unit cost; budget it into any notification-heavy flow.

Caution, my view: ETA's pitch assumes queues and reservations are different activities. A booking app blends them, so decide early which one a diner is in. Do not copy the B2B hardware or the kiosk-free "touchless" framing without a user test.

## 7. How ETA relates to Respia

- The ETA docs do not mention Respia. They sit in the same "RESPIA ADMIN" folder, and the team listed in the ETA business plan includes the user.
- The Respia app spec (App_Specs, Material for designers) has one link: if a restaurant does not take bookings, ETA can be suggested based on different parameters.
- The Questions for Restaurants list has separate "Respia" and "ETA" sections.
- The HFD notes are Respia app UI, not ETA.
- No Respia data or revenue is shared with ETA in these files.
