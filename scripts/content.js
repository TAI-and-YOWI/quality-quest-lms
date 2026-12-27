// npm run content:key     makes a new CONTENT_KEY
// npm run content:lock    content/private/*.json -> content/private.enc   (needs CONTENT_KEY)
// npm run content:unlock  content/private.enc -> content/private/*.json   (needs CONTENT_KEY)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { open, seal } from '../server/private-content.js';
const K = process.env.CONTENT_KEY, P = 'content/private', R = (f) => JSON.parse(readFileSync(`${P}/${f}.json`, 'utf8')), act = process.argv[2];
if (act === 'key') console.log(randomBytes(32).toString('base64'));
else if (act === 'lock') { writeFileSync('content/private.enc', seal({ course: R('course'), bank: R('question-bank') }, K).replace(/.{120}/g, '$&\n') + '\n'); console.log('content/private.enc written'); }
else if (act === 'unlock') { const d = open(readFileSync('content/private.enc', 'utf8').replace(/\s/g, ''), K); if (existsSync(P) && process.argv[3] !== '--force') throw new Error('content/private/ already exists. Add --force to replace it.'); mkdirSync(P, { recursive: true }); writeFileSync(P + '/course.json', JSON.stringify(d.course, null, 1)); writeFileSync(P + '/question-bank.json', JSON.stringify(d.bank, null, 1)); console.log('content/private/ written'); }
else { console.error('Use key, lock or unlock'); process.exit(1); }
