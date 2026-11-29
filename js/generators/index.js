import * as zlomky from "./zlomky.js";
import * as procenta from "./procenta.js";

// topicId -> { generate(seed) -> QuestionBody }. Filled in by the generator modules.
export const GENERATORS = {
  "ma-zlomky": zlomky,
  "ma-procenta": procenta,
};
