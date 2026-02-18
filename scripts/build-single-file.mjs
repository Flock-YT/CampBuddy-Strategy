import { readFileSync, writeFileSync } from 'node:fs';

const SOURCE_HTML = process.argv[2] || 'index.html';
const OUTPUT_HTML = process.argv[3] || 'CampBuddy_Interactive_Guide_single.html';
const SOURCE_CSS = process.argv[4] || 'styles/main.css';
const SOURCE_DATA = process.argv[5] || 'data/guides.json';
const SOURCE_APP = process.argv[6] || 'scripts/app.js';

const html = readFileSync(SOURCE_HTML, 'utf8');
const css = readFileSync(SOURCE_CSS, 'utf8').trim();
const guidesJson = readFileSync(SOURCE_DATA, 'utf8').trim();
const appJs = readFileSync(SOURCE_APP, 'utf8').trim();

const cssTag = `<style>\n${css}\n</style>`;
const scriptsTag = `<script>\nwindow.CAMPBUDDY_GUIDES = ${guidesJson};\n</script>\n<script>\n${appJs}\n</script>`;

const withInlineCss = html.replace(
  /<link rel="stylesheet" href="styles\/main\.css"\s*\/>/,
  cssTag,
);

const withInlineScripts = withInlineCss.replace(
  /\s*<script src="data\/guides\.js"><\/script>\s*<script src="scripts\/app\.js"><\/script>\s*/m,
  `\n    ${scriptsTag}\n`,
);

if (withInlineScripts === html) {
  throw new Error('Failed to inline assets. Check source HTML markers.');
}

writeFileSync(OUTPUT_HTML, withInlineScripts, 'utf8');
console.log(`Generated ${OUTPUT_HTML}`);
