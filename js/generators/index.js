import * as zlomky from "./zlomky.js";
import * as procenta from "./procenta.js";
import * as rovnice from "./rovnice.js";
import * as vyrazy from "./vyrazy.js";
import * as delitelnost from "./delitelnost.js";

// topicId -> { generate(seed) -> QuestionBody }. Filled in by the generator modules.
export const GENERATORS = {
  "ma-zlomky": zlomky,
  "ma-procenta": procenta,
  "ma-rovnice": rovnice,
  "ma-vyrazy": vyrazy,
  "ma-delitelnost": delitelnost,
};
