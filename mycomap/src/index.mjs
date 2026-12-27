// index.mjs — Public library exports for mycomap.
export { CATEGORIES, CATEGORY_MAP, SYNONYM_GROUPS, expandSynonyms } from "./taxonomy.mjs";
export { parseFile, detectLanguage } from "./parser.mjs";
export { classifyFile } from "./classifier.mjs";
export { buildGraph } from "./graph.mjs";
export { discoverPlanes, compareTargets } from "./planes.mjs";
export { indexProject, loadIndex, checkStale, renderGraphMarkdown } from "./indexer.mjs";
export { searchIndex } from "./search.mjs";
export { secretSkipReason, encodeToken } from "./security.mjs";
