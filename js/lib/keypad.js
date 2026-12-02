// The number keypad shown on touch screens: its keys and what they do to the text.
const digit = (d) => ({ text: d, label: d });

export const ERASE = "⌫";

export const KEYS = [
  digit("1"), digit("2"), digit("3"), { text: "/", label: "lomeno" },
  digit("4"), digit("5"), digit("6"), { text: "−", label: "minus" },
  digit("7"), digit("8"), digit("9"), { text: ",", label: "čárka" },
  digit("0"), { text: ERASE, label: "Smazat" },
];

export function insertText(value, start, end, text) {
  return { value: value.slice(0, start) + text + value.slice(end), caret: start + text.length };
}

export function eraseText(value, start, end) {
  const from = start === end ? Math.max(0, start - 1) : start;
  return { value: value.slice(0, from) + value.slice(end), caret: from };
}
