/** Straight-line (great-circle) distance in km. This is NOT road distance; the UI labels it as such. */
export function straightKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371, r = (x: number) => (x * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
export const validCoord = (lat: any, lng: any) => { const a = Number(lat), b = Number(lng); return lat != null && lng != null && lat !== "" && lng !== "" && Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180 && !(a === 0 && b === 0); };
export const mapLink = (lat: number, lng: number) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`;
