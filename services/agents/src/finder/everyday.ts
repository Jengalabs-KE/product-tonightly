/**
 * Tilly offers no everyday place (shops, offices, clinics). A catalog that knows says so on the
 * record, and the finder never offers such a place, however it reached it (a web find matched by
 * name, say). The record can still be read: events held there are listed, and a web find of it is not
 * taken for a new place.
 */
import type { Place } from '../types.js';

export type CatalogPlace = Place & { everyday?: boolean };

export const isEveryday = (p: Place): boolean => (p as CatalogPlace).everyday === true;
