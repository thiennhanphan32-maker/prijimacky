const REF = /^(g|b):([a-z0-9-]+)\/([A-Za-z0-9-]+)$/;

export const makeRef = (source, topicId, key) => `${source}:${topicId}/${key}`;

export function parseRef(ref) {
  const m = typeof ref === "string" ? REF.exec(ref) : null;
  return m ? { source: m[1], topicId: m[2], key: m[3] } : null;
}
