const SUBJECTS = ["ma", "cj"];
const ATTEMPTS = ["1. řádný termín", "2. řádný termín", "1. náhradní termín", "2. náhradní termín"];
const HOST = "https://prijimacky.cermat.gov.cz";

export function validateTopics(data) {
  const errors = [];
  const areaIds = new Map();
  for (const a of data?.areas ?? []) {
    if (!SUBJECTS.includes(a.subject)) errors.push(`area ${a.id}: unknown subject ${a.subject}`);
    if (areaIds.has(a.id)) errors.push(`duplicate area id ${a.id}`);
    areaIds.set(a.id, a);
  }
  const seen = new Set();
  for (const t of data?.topics ?? []) {
    if (seen.has(t.id)) errors.push(`duplicate topic id ${t.id}`);
    seen.add(t.id);
    const area = areaIds.get(t.area);
    if (!area) errors.push(`topic ${t.id}: unknown area ${t.area}`);
    else if (!t.id.startsWith(area.subject + "-")) errors.push(`topic ${t.id}: id must start with ${area.subject}-`);
    if (typeof t.name !== "string" || !t.name || t.name.length > 40) errors.push(`topic ${t.id}: name must be 1-40 characters`);
    if (typeof t.about !== "string" || !t.about || t.about.length > 220) errors.push(`topic ${t.id}: about must be 1-220 characters`);
  }
  return errors;
}

export function indexTopics(data) {
  const subjectOf = new Map(data.areas.map((a) => [a.id, a.subject]));
  const topics = data.topics.map((t) => ({ ...t, subject: subjectOf.get(t.area) }));
  return { areas: data.areas, topics, byId: new Map(topics.map((t) => [t.id, t])) };
}

export function validateTests(data) {
  const errors = [];
  for (const s of SUBJECTS) {
    const u = data?.listing?.[s];
    if (typeof u !== "string" || !u.startsWith(`${HOST}/menu/`)) errors.push(`listing ${s}: bad url`);
  }
  for (const p of data?.practiceApps ?? []) {
    if (!p.name || typeof p.url !== "string" || !p.url.startsWith("https://")) errors.push(`practiceApp ${p.name}: bad url`);
  }
  const seen = new Set();
  for (const t of data?.tests ?? []) {
    if (seen.has(t.id)) errors.push(`duplicate test id ${t.id}`);
    seen.add(t.id);
    if (!SUBJECTS.includes(t.subject)) errors.push(`test ${t.id}: unknown subject`);
    if (!Number.isInteger(t.year)) errors.push(`test ${t.id}: bad year`);
    if (!ATTEMPTS.includes(t.attempt)) errors.push(`test ${t.id}: bad attempt`);
    for (const k of ["test", "key"]) {
      const u = t[k];
      if (typeof u !== "string" || !u.startsWith(`${HOST}/files/files/`) || !u.endsWith(".pdf")) errors.push(`test ${t.id}: bad ${k} url`);
    }
  }
  return errors;
}
