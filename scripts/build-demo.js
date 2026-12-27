// Builds demo-dist/: a static, shareable demo with sample people. Contains the answer keys, so do not give it to learners.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { loadContent } from '../server/node.js';
const o = 'demo-dist'; rmSync(o, { recursive: true, force: true }); mkdirSync(o + '/server', { recursive: true });
cpSync('public', o, { recursive: true }); rmSync(o + '/js/boot.js'); mkdirSync(o + '/content'); const c = loadContent(); for (const [f, k] of [['course', 'course'], ['game', 'game'], ['question-bank', 'bank'], ['tracks', 'tracks']]) writeFileSync(`${o}/content/${f}.json`, JSON.stringify(c[k])); cpSync('demo/boot.js', o + '/boot.js');
for (const f of ['core', 'permissions', 'store-memory']) writeFileSync(`${o}/server/${f}.js`, readFileSync(`server/${f}.js`, 'utf8').replace('../public/js/rules.js', '../js/rules.js'));
writeFileSync(o + '/index.html', readFileSync('public/index.html', 'utf8').replace('js/boot.js', 'boot.js').replace('<title>Quality Quest</title>', '<title>Quality Quest LMS demo</title>\n<meta name="claude:search" content="A working demo of Quality Quest, a gamified learning site for quality management and ISO 9001:2026 awareness. Switch between sample learners, a team lead, a training admin, an auditor and a system admin to try the quest map, videos, games, Boss Level, invitations and reports.">'));
console.log('demo-dist ready');
