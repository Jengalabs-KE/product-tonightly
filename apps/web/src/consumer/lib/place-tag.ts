/** The cache tag on the public place page's reads. A venue's save drops it (app/api/places/[placeId]/refresh). */
export const placeTag = (placeId: string) => `place:${placeId}`;
