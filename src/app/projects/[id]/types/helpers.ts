export function getErrorMessage(data: any, fallback: string) {
  return data?.error || data?.message || fallback;
}
export function getCollectionsFromResponse(data: any) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.collections)) return data.collections;
  if (Array.isArray(data?.data)) return data.data;
  return [];
}
export function getDocumentsFromResponse(data: any) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.documents)) return data.documents;
  if (Array.isArray(data?.data)) return data.data;
  return [];
}
export function formatValue(value: unknown) {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
