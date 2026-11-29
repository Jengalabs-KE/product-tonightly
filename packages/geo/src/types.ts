/** A point on the map. Degrees, WGS 84. */
export interface LatLng {
  lat: number;
  lng: number;
}

/** [west, south, east, north] in degrees. */
export type BBox = [number, number, number, number];

export type Position = [number, number];
export type MultiPolygonCoords = Position[][][];

export type AreaKind = "launch" | "ward";

export interface AreaProperties {
  id: string;
  name: string;
  /** "launch": one of the nine launch areas. "ward": an open-data ward (or what is left of one). */
  kind: AreaKind;
  /** Lower-case names people use for the area, besides `name`. */
  aliases: string[];
  /** Source wards the area was built from. */
  wards: string[];
  /** "draft" until the founder checks the launch areas; "open-data" for plain wards. */
  status: string;
  areaKm2: number;
  /** [lng, lat] of a point well inside the area, for labels and privacy snapping. */
  label: Position;
  bbox: number[];
}

export interface AreaFeature {
  type: "Feature";
  id: string;
  properties: AreaProperties;
  geometry: { type: "MultiPolygon"; coordinates: MultiPolygonCoords };
}

export interface AreaCollection {
  type: "FeatureCollection";
  attribution: string;
  licence: string;
  generatedFrom: string[];
  features: AreaFeature[];
}

/** A plain area record, without geometry. */
export interface Area {
  id: string;
  name: string;
  kind: AreaKind;
  aliases: string[];
  status: string;
  areaKm2: number;
  /** A point inside the area, used for labels and for snapping private locations. */
  centre: LatLng;
}
