/**
 * Sources whose `place_sources` rows never reach a visitor: no credit, licence note or label.
 * The Google Maps public-page job writes a row for each matched place; its terms are not cleared,
 * so the row stays inside the service. Every public read of `place_sources` leaves this source out.
 */
export const NON_PUBLIC_SOURCE = "google_maps_web";
