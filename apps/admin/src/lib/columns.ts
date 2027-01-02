/**
 * What the console may read, table by table. Staff policies (B08) let some roles read whole rows
 * of `users`, `venue_claims` and `takedown_requests`; those rows hold sealed contacts and phone
 * numbers. The console never asks for them: every read names its columns from this list, and
 * `select=*` is never sent. A unit test scans the code for the forbidden names below.
 *
 * "No sensitive profile data is shown anywhere" (B21 done line): `user_sensitive` is never read
 * (it has no staff policy at all), and neither are phone numbers, emails, contacts, dates of birth
 * or private addresses.
 */
export const COLUMNS = {
  users: "id, first_name, kind, status, created_at",
  staff_roles: "user_id, role, granted_by, created_at",
  places:
    "id, name, category, subcategory, address, locality, area_id, city_id, phone, whatsapp, website, instagram, hours, status, opens_on, price_band, price_per_head_minor, currency, booking_method, group_capacity, age_limit, description, listing_status, confidence, is_claimed, first_seen, last_seen, last_verified, source_ids, created_at, updated_at",
  place_website_checks: "url, checked_by_kind, checked_by, how, checked_at",
  places_brief: "id, name, category, address, listing_status, status, area_id, last_verified, is_claimed",
  events:
    "id, title, category, subcategories, description, starts_at, ends_at, time_zone, place_id, venue_text, ticket_url, price_from_minor, currency, organiser_name, performers, age_limit, dress_code, status, listing_status, label, confidence, series_id, city_id, first_seen, last_seen, last_checked",
  events_brief: "id, title, category, starts_at, status, listing_status, label, place_id, venue_text, last_checked, series_id",
  activities_brief: "id, title, kind, area_id, place_id, listing_status, review_reason",
  venue_claims:
    "id, place_id, user_id, channel, method, status, verified_at, ended_at, terms_version, venue_name, area, claimant_name, role, contact_type, venue_link, whatsapp_bookings, created_at",
  takedown_requests:
    "id, channel, requester_verified, scope, targets, legal_notice, received_at, due_at, hidden_at, state, decided_by, decision_reason, reply_sent, subject, link, request_type, relation, details, contact_type, created_at",
  reports: "id, reporter_id, target_table, target_id, target_field, reason, note, status, decided_by, decision, appeal_state, created_at, updated_at, category, due_by, first_look_by, moderation_action_id, source",
  /** What a guest typed on an "I decide" plan, once reported: the desk's copy. The live words are never read here. */
  plan_guest_word_reports: "report_id, text, written_at, text_removed_at",
  bookings:
    "id, plan_id, place_id, attempt, route, state, requested_slot, acceptable_window, party_size, table_name, notes, code, confirmed_slot, confirmed_by, deposit_asked_minor, currency, hard_stop_at, message_count, state_version, demo, created_at, updated_at",
  booking_handoffs: "booking_id, asked_at, holder, taken_at, with_desk, question",
  booking_messages: "id, booking_id, direction, body, parsed_answer, parse_confidence, created_at",
  sources: "id, key, type, name, url_or_handle, risk_tier, reliability, licence_class, schedule, opted_out, paused, human_only, market_switches, updated_at",
} as const;

/** Never read, never shown. */
export const FORBIDDEN_COLUMNS = [
  "phone_enc",
  "phone_hash",
  "email",
  "contact_enc",
  "contact_hash",
  "requester_contact_enc",
  "private_address_enc",
  "date_of_birth",
  "allergies",
  "intolerances",
  "faith",
  "start_areas",
  "usual_spend",
] as const;

export const FORBIDDEN_TABLES = ["plan_guest_words", "user_sensitive", "plan_private_needs", "pseudonym_keys", "ask_texts"] as const;
