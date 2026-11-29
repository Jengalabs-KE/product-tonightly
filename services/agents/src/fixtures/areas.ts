/**
 * Nairobi areas used by the fixtures and the mock maps tool.
 * Centroids are rough neighbourhood centres (public geography, no personal data).
 */
export interface Area {
  name: string;
  lat: number;
  lng: number;
  neighbours: string[];
}

export const NAIROBI_AREAS: Area[] = [
  { name: 'Westlands', lat: -1.2676, lng: 36.8108, neighbours: ['Parklands', 'Lavington', 'Gigiri', 'Kileleshwa'] },
  { name: 'Parklands', lat: -1.2615, lng: 36.8237, neighbours: ['Westlands', 'CBD', 'Gigiri'] },
  { name: 'Kilimani', lat: -1.2921, lng: 36.7856, neighbours: ['Lavington', 'Kileleshwa', 'Upper Hill', 'Ngong Road'] },
  { name: 'Kileleshwa', lat: -1.2806, lng: 36.7838, neighbours: ['Kilimani', 'Lavington', 'Westlands'] },
  { name: 'Lavington', lat: -1.2777, lng: 36.7684, neighbours: ['Kilimani', 'Kileleshwa', 'Westlands'] },
  { name: 'Karen', lat: -1.3197, lng: 36.7073, neighbours: ['Langata', 'Ngong Road'] },
  { name: 'Langata', lat: -1.3389, lng: 36.7617, neighbours: ['Karen', 'South B'] },
  { name: 'CBD', lat: -1.2864, lng: 36.8172, neighbours: ['Upper Hill', 'Parklands'] },
  { name: 'Upper Hill', lat: -1.2995, lng: 36.8155, neighbours: ['CBD', 'Kilimani'] },
  { name: 'Ngong Road', lat: -1.3, lng: 36.77, neighbours: ['Kilimani', 'Karen'] },
  { name: 'Gigiri', lat: -1.2335, lng: 36.8028, neighbours: ['Westlands', 'Parklands'] },
  { name: 'South B', lat: -1.3105, lng: 36.835, neighbours: ['Langata', 'CBD'] },
  { name: 'Thika Road', lat: -1.2195, lng: 36.888, neighbours: ['Parklands'] },
  { name: 'Naivasha', lat: -0.7172, lng: 36.431, neighbours: [] },
];

export function areaByName(name: string): Area | undefined {
  const n = name.toLowerCase();
  return NAIROBI_AREAS.find((a) => a.name.toLowerCase() === n);
}

/** The area and its neighbours, for "near X" searches. */
export function areaWithNeighbours(name: string): string[] {
  const a = areaByName(name);
  return a ? [a.name, ...a.neighbours] : [name];
}
