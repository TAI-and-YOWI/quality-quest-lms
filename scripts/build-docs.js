// Writes docs/VIDEO_SCRIPTS.md from content/game.json, so the scripts and the app never differ.
import { writeFileSync } from 'node:fs';
import { loadContent } from '../server/node.js';
const { course, game } = loadContent(), c = (t) => String(t).replace(/\|/g, '\\|');
const one = (h, v) => `## ${h}: ${v.title} (${v.duration})\n\n| Time | Picture | Quinn says | On screen |\n|---|---|---|---|\n${v.scenes.map((s) => `| ${s.t} | ${c(s.v)} | ${c(s.n)} | ${c(s.os)} |`).join('\n')}\n${v.stop ? `\n**Pop-up question after ${v.scenes[v.stop.after].t}:** ${v.stop.q} ${v.stop.options.map((o, i) => (i === v.stop.a ? `**${o}**` : o)).join(' / ')}\n` : ''}`;
writeFileSync('docs/VIDEO_SCRIPTS.md', `# Video scripts\n\nMade from \`content/game.json\`. Edit that file, then run \`npm run docs\`.\n\n${game.guide.desc}\n\n${one('Trailer', game.trailer)}\n${course.modules.map((m) => one('Level ' + m.num, game.modules[m.id].video)).join('\n')}`);
