'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const html = read('dist/fanuc-roboguide.html');
assert.equal(html, read('fanuc-roboguide.html'));
assert(!/<script[^>]+src\s*=\s*["']https?:/i.test(html));
const script = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
assert(script.length >= 2);
script.forEach(source => new vm.Script(source));

// Use the built HTML's actual LS parser and register-export module.
const core = script.at(-1);
const parseSource = core.slice(core.indexOf('const LSParser ='), core.indexOf('/* ==================== v10-robot.js'));
const markerModule = read('src/v10/v10-register-export.js');
assert(core.includes(markerModule));
const x = vm.runInNewContext(parseSource + '\n' + markerModule + '\n({RegisterExport,LSParser})', {
  RobotCtrl: { stamp: () => '2026/12/17 00:00:00' }
});
const E = x.RegisterExport;
const host = value => JSON.parse(JSON.stringify(value));
const date = new Date('2026-12-17T03:55:04.000Z');
const source = {
  regs: { 0: { c: 'reserved', v: 9 }, 1: { c: '기록; /END', v: -0.125 }, 2: { c: '', v: 0 }, 3: { c: '', v: 77 }, 200: { c: 'limit', v: 2147483647 } },
  pregs: {
    1: { c: '절대 좌표', init: true, rep: 'C', x: -382.2, y: 0, z: 421.002, w: 180, p: 0, r: -101.016, cfg: 'F D B, -1, 0, 1' },
    2: { c: '관절', init: true, rep: 'J', j: [1.25, -2, 83.116, 0, -90, -185.1] },
    3: { c: '미기록', init: false, rep: 'C', x: 123 }
  },
  sregs: { 1: { c: '원문', v: '장비! ;\t/END\n 문자열' }, 2: { c: '', v: '' } },
  programs: { RG_DATA: {} }, state: { uframe: 2, utool: 3 }
};
let snapshot = E.capture(source, { id: 'LRMATE_200ID_7L', name: 'LR Mate 200iD/7L' }, date);
const fields = { R: '200, 2, 1-2', PR: '2, 1' };
const frames = { uf: '5', ut: '7' };
assert.deepEqual(host(E.indices(' 1, 2–4, 3, 100 ', 100)), [1, 2, 3, 4, 100]);
for (const invalid of ['0', '201', '6-3', '2.1', '*', '1,', '1, /END', '1e2', '1,\n0']) {
  assert.throws(() => E.indices(invalid, 200));
}
assert.throws(() => E.ls(snapshot, {}, 'RG_FILE'), /한 개 이상/);
assert.throws(() => E.ls(snapshot, fields, 'RG_DATA', frames), /이미 있습니다/);
assert.throws(() => E.ls(snapshot, fields, 'PNS0001', frames), /RG_/);
assert.throws(() => E.ls(snapshot, fields, 'RG_OK\n/END', frames), /RG_/);
assert.throws(() => E.ls(snapshot, fields, 'RG_FILE'), /UF 번호/);
assert.throws(() => E.ls(snapshot, fields, 'RG_FILE', { uf: '1', ut: '0' }), /UT 번호/);
assert.throws(() => E.ls(snapshot, { ...fields, SR: '1' }, 'RG_FILE', frames), /SR이 선택/);
assert.throws(() => E.ls(snapshot, { ...fields, PR: '3' }, 'RG_FILE', frames), /미기록/);
assert.throws(() => E.ls(snapshot, { R: '77' }, 'RG_FILE'), /데이터가 없습니다/);

const result = E.ls(snapshot, fields, 'RG_FILE', frames);
assert.equal(result.name, 'RG_FILE.LS');
assert.match(result.content, /^\/PROG  RG_FILE\r\n/);
assert(!/[^\x20-\x7e\r\n]/.test(result.content));
assert(!/(^|[^\r])\n/.test(result.content));
assert.match(result.content, /LINE_COUNT\s+= 5;/);
assert.match(result.content, /DEFAULT_GROUP = 1,\*,\*,\*,\*;/);
assert.match(E.ls(snapshot, { R: '1' }, 'RG_FILE').content, /DEFAULT_GROUP = \*,\*,\*,\*,\*;/);
const instructions = result.content.split('/MN\r\n')[1].split('/POS\r\n')[0].trim().split('\r\n').map(line => line.replace(/^\s*\d+:\s+/, '').replace(/\s+;$/, ''));
assert.deepEqual(instructions, ['R[1]=-0.125', 'R[2]=0', 'R[200]=2147483647', 'PR[1]=P[1]', 'PR[2]=P[2]']);
assert(!result.content.includes('기록') && !result.content.includes('R[3]') && !result.content.includes('R[0]'));
const parsed = host(x.LSParser.parse(result.content));
assert.equal(parsed.ok, true);
assert.equal(parsed.prog.lines.length, 5);
assert(parsed.prog.lines.every(line => line.t === 'ASSIGN'));
assert.deepEqual(parsed.prog.points[1], { c: '', uf: 5, ut: 7, rep: 'C', x: -382.2, y: 0, z: 421.002, w: 180, p: 0, r: -101.016, cfg: 'F D B, -1, 0, 1' });
assert.deepEqual(parsed.prog.points[2], { c: '', uf: 5, ut: 7, rep: 'J', j: source.pregs[2].j });

source.regs[1].v = 99;
source.pregs[2].j[3] = 88;
assert.equal(E.ls(snapshot, fields, 'RG_FILE', frames).content, result.content);
const saved = JSON.parse(E.json(snapshot, { R: '1', PR: '2,3', SR: '1,2' }).content);
assert.equal(saved.source.activeUF, 2);
assert.equal(saved.positionRegisterFrames, 'active-at-use');
assert.deepEqual(saved.registers.R, [{ index: 1, value: -0.125, comment: '기록; /END' }]);
assert.deepEqual(saved.registers.PR[0].joints, [1.25, -2, 83.116, 0, -90, -185.1]);
assert.deepEqual(saved.registers.PR[1], { index: 3, initialized: false, comment: '미기록' });
assert.equal(saved.registers.SR[0].value, source.sregs[1].v);
assert.equal(saved.registers.SR[1].value, '');

source.regs[2].v = Infinity;
source.pregs[1].cfg = 'N U T, 0, 0, 0\',\n/END';
source.pregs[2].j.push(9); // a seventh axis must not be dropped
snapshot = E.capture(source, { id: 'TEST', name: 'TEST' }, date);
assert.throws(() => E.ls(snapshot, { R: '1,2' }, 'RG_FILE'), /R\[2\]/);
assert.throws(() => E.json(snapshot, { R: '2' }), /R\[2\]/);
assert.throws(() => E.ls(snapshot, { PR: '1' }, 'RG_FILE', frames), /CONFIG/);
assert.throws(() => E.ls(snapshot, { PR: '2' }, 'RG_FILE', frames), /6축/);
source.regs[2].v = 0.1234567;
snapshot = E.capture(source, { id: 'TEST', name: 'TEST' }, date);
assert.throws(() => E.ls(snapshot, { R: '2' }, 'RG_FILE'), /소수 6자리/);
assert.equal(JSON.parse(E.json(snapshot, { R: '2' }).content).registers.R[0].value, 0.1234567);

console.log('PASS register export: offline build, selective R/PR LS parser round trip, exact JSON, no partial hardware exports.');
