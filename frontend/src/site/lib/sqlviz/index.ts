/** Public API of the SQL structure analyzer (docs/sqlviz-audit/B_STAGE2_NOTES.md). Import this lazily: it pulls the parser on first use. */
export * from "./types";
export { analyzeSql, analyzeLoaded, peekAnalysis, preloadParser, toLineCol, statementInfo } from "./analyze";
export { SYNTAX_REGISTRY, fallbackMessage, featureLevel } from "./registry";
export { loadPgParser, parserLoadError, setPgParserLoaderForTests } from "./backend";
export { scopeAt, statementAt } from "./scope";
