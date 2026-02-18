import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';

const SOURCE_PDF = process.argv[2] || 'campbuddy_5_routes_cute_style_collection_bookmarked.pdf';
const OUTPUT_JSON = process.argv[3] || path.join('data', 'guides.json');
const OUTPUT_JS = process.argv[4] || path.join('data', 'guides.js');
const CHECKPOINT_DAYS = [8, 15, 22, 30];

const routeHeaders = {
  'Camp Buddy - Natsumi Perfect Ending Guide': {
    id: 'natsumi',
    name: 'Natsumi Hamasaki',
    variantMode: 'single',
    summary: '放松系小天使路线',
  },
  'Camp Buddy - Hiro Akiba Perfect Ending Guide': {
    id: 'hiro',
    name: 'Hiro Akiba',
    variantMode: 'single',
    summary: '元气可靠路线',
  },
  'Camp Buddy - Hunter Springfield Perfect Ending Guide': {
    id: 'hunter',
    name: 'Hunter Springfield',
    variantMode: 'single',
    summary: '冷静守护路线',
  },
  'Camp Buddy - Yoichi Yukimura Perfect Ending Guide': {
    id: 'yoichi',
    name: 'Yoichi Yukimura',
    variantMode: 'single',
    summary: '成熟反差路线',
  },
  'Camp Buddy - Taiga Akatora Perfect Ending Guide': {
    id: 'taiga',
    name: 'Taiga Akatora',
    variantMode: 'branch',
    summary: '双分支路线（Top / Bottom）',
  },
};

const routesById = Object.fromEntries(
  Object.values(routeHeaders).map((route) => {
    const base = {
      id: route.id,
      name: route.name,
      variantMode: route.variantMode,
      summary: route.summary,
      checkpoints: CHECKPOINT_DAYS,
      recoveryTips: [],
      sources: [],
    };

    if (route.variantMode === 'single') {
      base.days = [];
    } else {
      base.sharedDays = [];
      base.branches = {
        top: { id: 'top', name: 'Top', days: [] },
        bottom: { id: 'bottom', name: 'Bottom', days: [] },
      };
    }

    return [route.id, base];
  }),
);

const rawText = execFileSync('pdftotext', [SOURCE_PDF, '-'], { encoding: 'utf8' });
const lines = rawText.split(/\r?\n/).map((line) => line.replace(/\f/g, '').trim());

let currentRoute = null;
let currentDay = null;
let taigaMode = 'shared';
let captureMode = 'days';

function ensureDay(targetList, dayNumber) {
  let day = targetList.find((item) => item.dayNumber === dayNumber);
  if (!day) {
    day = {
      dayNumber,
      choices: [],
      isCheckpoint: CHECKPOINT_DAYS.includes(dayNumber),
    };
    targetList.push(day);
    targetList.sort((a, b) => a.dayNumber - b.dayNumber);
  }
  return day;
}

function shouldIgnoreLine(line) {
  if (!line) return true;

  return (
    /^Page\s+\d+/i.test(line) ||
    /^Section\s+\d+/i.test(line) ||
    /^分节页\s+\d+\/\d+/.test(line) ||
    /^风格：/.test(line) ||
    /^小建议：/.test(line) ||
    /^逐日选择清单/.test(line) ||
    /^以下选项按剧情出现顺序整理/.test(line)
  );
}

for (const line of lines) {
  if (shouldIgnoreLine(line)) {
    continue;
  }

  const matchedRoute = routeHeaders[line];
  if (matchedRoute) {
    const incomingRoute = routesById[matchedRoute.id];
    if (!currentRoute || currentRoute.id !== incomingRoute.id) {
      captureMode = 'days';
      currentDay = null;
      if (incomingRoute.id === 'taiga') {
        taigaMode = 'shared';
      }
    }
    currentRoute = incomingRoute;
    continue;
  }

  if (!currentRoute) {
    continue;
  }

  if (line.includes('共同路线（Top/Bottom 通用）')) {
    taigaMode = 'shared';
    captureMode = 'days';
    currentDay = null;
    continue;
  }

  if (line.includes('Taiga Top 专属分支（Day 9+）')) {
    taigaMode = 'top';
    captureMode = 'days';
    currentDay = null;
    continue;
  }

  if (line.includes('Taiga Bottom 专属分支（Day 9+）')) {
    taigaMode = 'bottom';
    captureMode = 'days';
    currentDay = null;
    continue;
  }

  if (line.startsWith('结局确认')) {
    captureMode = 'tips';
    currentDay = null;
    continue;
  }

  if (line.startsWith('Sources:')) {
    captureMode = 'sources';
    currentDay = null;
    continue;
  }

  if (/^Compiled:/.test(line)) {
    captureMode = 'days';
    currentDay = null;
    continue;
  }

  if (captureMode === 'tips') {
    if (line.startsWith('- ')) {
      currentRoute.recoveryTips.push(line.slice(2).trim());
    }
    continue;
  }

  if (captureMode === 'sources') {
    const sourceMatch = line.match(/^\d+\)\s*(.+)$/);
    if (sourceMatch) {
      currentRoute.sources.push(sourceMatch[1].trim());
    }
    continue;
  }

  const dayMatch = line.match(/^Day\s+(\d+)$/i);
  if (dayMatch) {
    currentDay = Number(dayMatch[1]);
    if (currentRoute.variantMode === 'single') {
      ensureDay(currentRoute.days, currentDay);
    } else if (taigaMode === 'shared') {
      ensureDay(currentRoute.sharedDays, currentDay);
    } else {
      ensureDay(currentRoute.branches[taigaMode].days, currentDay);
    }
    continue;
  }

  if (line.startsWith('- ') && currentDay !== null) {
    const choice = line.slice(2).trim();
    if (!choice) {
      continue;
    }

    if (currentRoute.variantMode === 'single') {
      ensureDay(currentRoute.days, currentDay).choices.push(choice);
    } else if (taigaMode === 'shared') {
      ensureDay(currentRoute.sharedDays, currentDay).choices.push(choice);
    } else {
      ensureDay(currentRoute.branches[taigaMode].days, currentDay).choices.push(choice);
    }
  }
}

const orderedRouteIds = ['natsumi', 'hiro', 'hunter', 'yoichi', 'taiga'];
const output = {
  meta: {
    title: 'Camp Buddy Perfect Ending Interactive Guide',
    generatedAt: new Date().toISOString(),
    sourceFile: SOURCE_PDF,
    note: 'Data extracted from the text-layer PDF. Visual style references the image-heavy guide.',
  },
  routes: orderedRouteIds.map((id) => routesById[id]),
};

writeFileSync(OUTPUT_JSON, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
writeFileSync(
  OUTPUT_JS,
  `window.CAMPBUDDY_GUIDES = ${JSON.stringify(output, null, 2)};\n`,
  'utf8',
);

console.log(`Generated ${OUTPUT_JSON}`);
console.log(`Generated ${OUTPUT_JS}`);
