// Progress, settings, backup and reported questions.
import { confirmDialog, h } from "../dom.js";
import { cityMark } from "../mark.js";
import { SUBJECT_NAMES } from "../../config.js";
import { BackupError, UNREADABLE, backupFileName, makeBackup, readBackup, restoreErrorText } from "../../lib/backup.js";
import { STATUS_LABELS, masteryPercent, statusCounts } from "../../lib/mastery.js";
import { validatePoints } from "../../lib/mocks.js";
import { reportsToText } from "../../lib/reports.js";
import { clearReports, setSettings, statusesFrom } from "../../lib/state.js";
import { mockSummaries } from "./mock.js";

const MINUTES = [10, 20, 40];

// What the screen remembers between redraws. `goal`: unsaved texts of the goal form.
const fresh = () => ({ goal: null, goalError: null, backupError: null, showReports: false });
let ui = fresh();

export function leave() {
  ui = fresh();
}

function subjectCard(ctx, subject, statuses) {
  const topics = ctx.catalog.index.topics.filter((t) => t.subject === subject);
  const { paperOnly, ...counts } = statusCounts(topics, statuses);
  return h("section", { class: "card", "aria-labelledby": `progress-${subject}` },
    h("h2", { id: `progress-${subject}` },
      `${SUBJECT_NAMES[subject]} `, h("span", { class: "percent" }, `${masteryPercent(topics, statuses)} %`)),
    h("ul", { class: "chips", role: "list" },
      Object.entries(counts).map(([status, n]) => h("li", { class: `chip chip-${status}` }, cityMark(status), `${STATUS_LABELS[status]}: ${n}`)),
      paperOnly > 0 && h("li", { class: "chip chip-paper" }, cityMark("paper"), `Jen na papíře: ${paperOnly}`)));
}

// Settings

function minutesField(ctx) {
  const state = ctx.getState();
  return h("fieldset", { class: "fieldset" },
    h("legend", null, "Kolik minut denně?"),
    h("div", { class: "radios" }, MINUTES.map((minutes) => h("label", { class: "radio" },
      h("input", {
        type: "radio", name: "minutes", id: `minutes-${minutes}`, value: minutes, checked: state.settings.minutes === minutes,
        onchange: () => ctx.setState((state) => setSettings(state, { minutes })),
      }),
      `${minutes} minut`))),
    state.today?.date === ctx.today() && h("p", { class: "muted" }, "Dnešní plán zůstane, nová délka platí od zítřka."));
}

function goalForm(ctx) {
  const { targetSchool, targetPoints } = ctx.getState().settings;
  const goal = ui.goal ?? { school: targetSchool, points: targetPoints === null ? "" : String(targetPoints) };
  const remember = () => (ui.goal = { school: school.value, points: points.value });
  const school = h("input", {
    type: "text", id: "goal-school", class: "input", maxlength: 60, autocomplete: "off", value: goal.school, oninput: remember,
  });
  const points = h("input", {
    type: "text", id: "goal-points", class: "input short", inputmode: "numeric", autocomplete: "off", value: goal.points,
    "aria-invalid": ui.goalError ? "true" : null, "aria-describedby": ui.goalError ? "goal-error" : null, oninput: remember,
  });
  const onsubmit = (event) => {
    event.preventDefault();
    const value = points.value.trim() === "" ? null : validatePoints(points.value, 100);
    if (value === null && points.value.trim() !== "") {
      remember();
      ui.goalError = "Zadej celé číslo od 0 do 100.";
      ctx.redraw();
      document.getElementById("goal-points").focus();
      return;
    }
    const patch = { targetSchool: school.value, targetPoints: value };
    ui.goal = null;
    ui.goalError = null;
    if (ctx.setState((state) => setSettings(state, patch))) ctx.toast("Uloženo.");
  };
  return h("form", { class: "form", novalidate: true, onsubmit },
    h("label", { class: "field" }, "Cílová škola", school),
    h("label", { class: "field" }, "Kolik bodů tam loni stačilo?", points),
    ui.goalError && h("p", { id: "goal-error", class: "error", role: "alert" }, ui.goalError),
    h("div", { class: "actions" }, h("button", { type: "submit", id: "goal-save", class: "btn" }, "Uložit cíl")));
}

// Backup

function saveBackup(ctx) {
  const url = URL.createObjectURL(new Blob([makeBackup(ctx.getState())], { type: "application/json" }));
  h("a", { href: url, download: backupFileName(ctx.today()) }).click();
  // the browser may read the file only after the click is handled
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function restoreBackup(ctx, file) {
  const sure = await confirmDialog({
    title: "Obnovit ze zálohy", text: "Obnovit zálohu? Současný pokrok se nahradí tím ze zálohy.", yes: "Obnovit", no: "Zrušit",
  });
  if (!sure) return;
  const here = ui;
  let error;
  try {
    const text = await file.text().catch(() => {
      throw new BackupError(UNREADABLE);
    });
    const state = readBackup(text);
    // reset first: restoring draws the screen, and the form must show the restored values, not what was typed before
    const typed = { ...here };
    Object.assign(here, fresh());
    if (ctx.restore(state)) return ctx.toast("Záloha je obnovená.");
    Object.assign(here, typed);
    error = "Zálohu se nepodařilo uložit. Pokrok zůstal, jak byl.";
  } catch (err) {
    if (!(err instanceof BackupError)) console.error(err);
    error = restoreErrorText(err);
  }
  if (here !== ui) return ctx.toast(error);
  ui.backupError = error;
  ctx.redraw();
}

function backupCard(ctx) {
  const input = h("input", {
    type: "file", id: "backup-file", class: "visually-hidden", accept: ".json,application/json", tabindex: "-1", "aria-hidden": "true",
    onchange: () => {
      const file = input.files[0];
      input.value = "";
      if (!file) return;
      if (ui.backupError) {
        ui.backupError = null;
        ctx.redraw();
      }
      restoreBackup(ctx, file);
    },
  });
  return h("section", { class: "card", "aria-labelledby": "progress-backup" },
    h("h2", { id: "progress-backup" }, "Záloha"),
    h("div", { class: "actions" },
      h("button", { type: "button", id: "backup-save", class: "btn", onclick: () => saveBackup(ctx) }, "Uložit zálohu"),
      h("button", { type: "button", id: "backup-restore", class: "btn", onclick: () => input.click() }, "Obnovit ze zálohy")),
    input,
    ui.backupError && h("p", { id: "backup-error", class: "error", role: "alert" }, ui.backupError));
}

// Reports

async function copyReports(ctx, text) {
  const here = ui;
  try {
    await navigator.clipboard.writeText(text);
    ctx.toast("Zkopírováno.");
  } catch {
    if (here !== ui) return;
    ui.showReports = true;
    ctx.redraw();
    const area = document.getElementById("reports-text");
    area.focus();
    area.select();
    ctx.toast("Označil jsem text, zkopíruj ho.");
  }
}

async function deleteReports(ctx) {
  const sure = await confirmDialog({
    title: "Smazat seznam", text: "Opravdu smazat všechny nahlášené úlohy?", yes: "Smazat", no: "Zrušit",
  });
  if (!sure) return;
  ui.showReports = false;
  ctx.setState(clearReports);
}

function reportsCard(ctx) {
  const { reports } = ctx.getState();
  const text = reportsToText(reports, ctx.catalog.index.byId);
  return h("section", { class: "card", "aria-labelledby": "progress-reports" },
    h("h2", { id: "progress-reports" }, `Nahlášené úlohy (${reports.length})`),
    reports.length === 0 ? h("p", null, text) : h("div", { class: "actions" },
      h("button", { type: "button", id: "reports-copy", class: "btn", onclick: () => copyReports(ctx, text) }, "Zkopírovat"),
      h("button", { type: "button", id: "reports-delete", class: "btn", onclick: () => deleteReports(ctx) }, "Smazat seznam")),
    ui.showReports && reports.length > 0 && h("textarea", {
      id: "reports-text", class: "input reports-text", readonly: true, rows: 8, "aria-label": "Text nahlášených úloh",
    }, text));
}

export function render(ctx) {
  const { topics } = ctx.catalog.index;
  const state = ctx.getState();
  const statuses = statusesFrom(state, topics);
  return h("div", { class: "view" },
    h("h1", null, "Pokrok"),
    subjectCard(ctx, "ma", statuses),
    subjectCard(ctx, "cj", statuses),
    h("section", { class: "card", "aria-labelledby": "progress-mocks" },
      h("h2", { id: "progress-mocks" }, "Zkoušky nanečisto"),
      mockSummaries(state.mocks)),
    h("section", { class: "card settings", "aria-labelledby": "progress-settings" },
      h("h2", { id: "progress-settings" }, "Nastavení"),
      minutesField(ctx),
      goalForm(ctx)),
    backupCard(ctx),
    reportsCard(ctx));
}
