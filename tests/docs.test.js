// A dokumentáció és a kiadási fájlok összhangjának tesztje (Node, függőség nélkül).
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let failed = 0;
const check = (name, ok, extra) => { console.log((ok ? '✓ ' : '✗ ') + name + (!ok && extra ? '\n   ' + extra : '')); if (!ok) failed++; };

// --- ADR-ek ---
const adrDir = path.join(root, 'docs', 'adr'), adrs = fs.readdirSync(adrDir).filter((f) => /^\d{4}-.+\.md$/.test(f)).sort();
const readme = read('docs/adr/README.md');
const missingRow = adrs.filter((f) => !readme.includes(`(${f})`));
check('minden ADR-nek van sora a docs/adr/README.md táblázatában', missingRow.length === 0, missingRow.join(', '));
const rows = [...readme.matchAll(/\]\((\d{4}-[^)]+\.md)\)/g)].map((m) => m[1]);
check('a README minden ADR-sora létező fájlra mutat', rows.every((f) => fs.existsSync(path.join(adrDir, f))), rows.filter((f) => !fs.existsSync(path.join(adrDir, f))).join(', '));
const nums = adrs.map((f) => +f.slice(0, 4));
check('az ADR-sorszámok egyediek és hézagmentesek (1-től)', nums.every((n, i) => n === i + 1) || new Set(nums).size === nums.length && nums.every((n, i) => i === 0 || n > nums[i - 1]), nums.join(','));
const newAdrs = adrs.filter((f) => +f.slice(0, 4) >= 36);   // a régebbi ADR-ek formátuma eltér
check('minden ADR-ben (0036-tól) van Állapot és Dátum', newAdrs.every((f) => /Állapot:/.test(read('docs/adr/' + f)) && /Dátum:/.test(read('docs/adr/' + f))), newAdrs.filter((f) => !/Állapot:/.test(read('docs/adr/' + f)) || !/Dátum:/.test(read('docs/adr/' + f))).join(', '));
check('a README-sorok szövege nem tartalmaz hibás "\\n" maradványt', !/\\n/.test(readme));

// --- CHANGELOG ---
const cl = read('CHANGELOG.md'), vers = [...cl.matchAll(/^## (\d+)\.(\d+)\.(\d+) – (\d{4}-\d{2}-\d{2})/gm)].map((m) => ({ v: [+m[1], +m[2], +m[3]], d: m[4] }));
const cmp = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
check('a CHANGELOG verziói csökkenő sorrendben, ismétlődés nélkül állnak', vers.length > 5 && vers.every((x, i) => i === 0 || cmp(vers[i - 1].v, x.v) > 0));
check('a CHANGELOG dátumai nem csökkennek visszafelé olvasva (a régebbi verzió dátuma ≤ az újabbé)', vers.every((x, i) => i === 0 || x.d <= vers[i - 1].d));
const gv = /GAME_VERSION = '([\d.]+)', GAME_DATE = '([\d-]+)'/.exec(read('help.js'));
check('a súgó verziója és dátuma (help.js) a CHANGELOG legfelső kiadása; a deploy.yml a kiadás napjára írja', !!gv && gv[1] === vers[0].v.join('.') && gv[2] === vers[0].d && read('.github/workflows/deploy.yml').includes("GAME_DATE = '[0-9-]*'"), gv && gv[1]);
const newestAdr = Math.max(...nums), clText = cl;
check('a legújabb ADR sorszáma szerepel a CHANGELOG-ban („ADR-00NN”)', new RegExp(`ADR-0*${newestAdr}\\b`).test(clText), 'ADR-' + newestAdr);

// --- kiadási fájlok: minden kliens-script egy listában mindenhol ---
const html = read('index.html'), scripts = [...html.matchAll(/<script[^>]*\ssrc="([^"?]+)/g)].map((m) => m[1]);
check('az index.html legalább a world.js, traffic.js, game.js scriptet tölti', ['world.js', 'traffic.js', 'game.js'].every((s) => scripts.includes(s)), scripts.join(','));
const server = read('server.js'), docker = read('Dockerfile'), wf = read('.github/workflows/deploy.yml');
for (const s of scripts) {
  check(`a(z) ${s} szerepel a server.js FILES-ában, a Dockerfile COPY-jában és a deploy.yml cp/?v= lépéseiben`, server.includes(`'/${s}': '${s}'`) && /COPY[^\n]*/.test(docker) && docker.split('\n').some((l) => l.startsWith('COPY') && l.includes(s)) && wf.includes(`cp index.html`) && wf.includes(`src=\\"${s}\\"`) && wf.includes(`${s}?v=`));
}
check('az index.html script-sorrendje: world.js < traffic.js < game.js (a game.js az utolsó)', (() => { const o = scripts.map((x) => x); const i = (f) => o.indexOf(f); return i('world.js') >= 0 && i('world.js') < i('traffic.js') && i('traffic.js') < i('game.js') && i('game.js') === o.length - 1; })());
for (const f of ['icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest']) check(`az ikonfájl (${f}) megvan, az index.html vagy a manifest hivatkozik rá, és minden kiadásba bekerül`, fs.existsSync(path.join(root, f)) && (read('index.html') + read('manifest.webmanifest')).includes(f) && server.includes(`'/${f}': '${f}'`) && docker.split('\n').some((l) => l.startsWith('COPY') && l.includes(f)) && wf.split('\n').some((l) => l.includes('cp ') && l.includes('_site/') && l.includes(` ${f} `)), '');
check('a deploy.yml futtatja az összes tests/*.test.js-t', fs.readdirSync(path.join(root, 'tests')).filter((f) => f.endsWith('.test.js')).every((f) => wf.includes('tests/' + f)), '');

{ const P = [...wf.matchAll(/WORLD_PART=(\d)\/(\d) node tests\/world\.test\.js/g)].map((m) => [+m[1], +m[2]]), n = P.length ? P[0][1] : 0;
  check('a deploy.yml a világ-teszt minden részét futtatja (WORLD_PART 1/n … n/n), és a publikálás a tesztekre vár', n >= 2 && P.length === n && P.every((p) => p[1] === n) && new Set(P.map((p) => p[0])).size === n && P.every((p) => p[0] >= 1 && p[0] <= n) && /\n  deploy:\n    needs: test\n/.test(wf)); }

// --- CLAUDE.md: a felsorolt fájlok léteznek ---
const md = read('CLAUDE.md'), listed = [...md.matchAll(/^\| `([^`|]+)`/gm)].flatMap((m) => m[1].split(/`, `/)).filter((f) => /\.(js|html|md|yml)$|^Dockerfile$/.test(f));
const gone = listed.filter((f) => !fs.existsSync(path.join(root, f)) && !fs.existsSync(path.join(root, f.replace(/^\.github\/workflows\//, '.github/workflows/'))));
check('a CLAUDE.md fájltáblázatában felsorolt fájlok léteznek', gone.length === 0, gone.join(', '));

console.log(failed ? `\n${failed} teszt elbukott` : '\nMinden dokumentáció-teszt rendben');
process.exit(failed ? 1 : 0);
