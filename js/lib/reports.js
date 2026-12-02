// The list of reported questions as plain text, to paste into a chat.
export function reportsToText(reports, topicsById) {
  if (reports.length === 0) return "Žádné nahlášené úlohy.";
  const entries = reports.map((r, i) => [
    `${i + 1}. ${topicsById.get(r.topicId)?.name ?? r.topicId} — ${r.ref}`,
    `Zadání: ${r.prompt}`,
    `Moje odpověď: ${r.given}`,
    `Správně podle webu: ${r.expected}`,
    `Poznámka: ${r.note || "—"}`,
    `Den: ${r.day}`,
  ].join("\n"));
  return [`Nahlášené úlohy (${reports.length})`, ...entries].join("\n\n");
}
