// Small DOM helpers. Data only ever becomes text nodes or attributes, never HTML.

// props: style is an object (also --variables), onX is a function, true/false are boolean attributes.
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith("on") && typeof value === "function") el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === "style") for (const [name, v] of Object.entries(value)) el.style.setProperty(name, v);
    else el.setAttribute(key, value === true ? "" : value);
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

const SVG = "http://www.w3.org/2000/svg";

// The shapes are the <symbol id="i-…"> elements in index.html.
export function icon(name) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(SVG, "use");
  use.setAttribute("href", `#i-${name}`);
  svg.append(use);
  return svg;
}

// The live region is in index.html, so it is already there when the first message comes.
export function toast(message, ms = 4500) {
  const el = h("p", { class: "toast" }, message);
  document.getElementById("toasts").append(el);
  setTimeout(() => el.remove(), ms);
}

// Says a message to screen readers. The live region is in index.html and survives every redraw.
export function announce(message) {
  document.getElementById("live").textContent = message;
}

let dialogs = 0;

// Shows a modal dialog; build(finish) makes its content. Escape or leaving the screen resolves with `cancelled`.
function openDialog(title, cancelled, build) {
  return new Promise((resolve) => {
    const titleId = `dialog-title-${++dialogs}`;
    let result = cancelled;
    const dialog = h("dialog", { class: "dialog", "aria-labelledby": titleId });
    const finish = (value) => {
      result = value;
      dialog.close();
    };
    dialog.append(h("h2", { id: titleId }, title), ...build(finish));
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(result);
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}

// The app calls this when the screen changes, before it draws and focuses the new one.
export function closeDialogs() {
  for (const dialog of document.querySelectorAll("dialog[open]")) dialog.close();
}

export function confirmDialog({ title, text, yes, no }) {
  return openDialog(title, false, (finish) => [
    h("p", null, text),
    h("div", { class: "dialog-buttons" },
      h("button", { type: "button", class: "btn btn-primary", onclick: () => finish(true) }, yes),
      h("button", { type: "button", class: "btn", autofocus: true, onclick: () => finish(false) }, no)),
  ]);
}

export function promptDialog({ title, label, maxLength }) {
  return openDialog(title, null, (finish) => {
    const input = h("input", { type: "text", class: "input", maxlength: maxLength, autocomplete: "off", autofocus: true });
    const onsubmit = (event) => {
      event.preventDefault();
      finish(input.value.trim());
    };
    return [
      h("form", { onsubmit },
        h("label", { class: "field" }, label, input),
        h("div", { class: "dialog-buttons" },
          h("button", { type: "submit", class: "btn btn-primary" }, "Uložit"),
          h("button", { type: "button", class: "btn", onclick: () => finish(null) }, "Zrušit"))),
    ];
  });
}
