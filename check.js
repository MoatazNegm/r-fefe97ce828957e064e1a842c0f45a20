// Syntax and import check of this package. node check.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const all = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === 'node_modules' ? [] : e.isDirectory() ? all(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = all(__dirname); let bad = 0;
for (const f of files.filter(f => f.endsWith('.js'))) { try { cp.execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); } catch (e) { bad++; console.error(String(e.stderr)); } }
for (const f of ['server/db.js', 'server/scope.js', 'server/platform/audit.js', 'server/platform/shifts.js', 'features/site-time/server/msTime.js', 'features/calendar/server/msCalendar.js', 'features/andon/server/msAndon.js', 'server/msOps.js'].map(p => path.join(__dirname, p)).filter(fs.existsSync)) { try { require(f); } catch (e) { bad++; console.error('load', f, e.message.split('\n')[0]); } }
const ui = files.filter(f => /\.tsx?$/.test(f) && !f.endsWith('.excerpt.tsx') && !f.endsWith('.d.ts'));
const at = p => path.join(__dirname, p);
(async () => {
  const esbuild = require('esbuild');
  for (const f of ui) {
    try { await esbuild.build({ entryPoints: [f], bundle: true, write: false, jsx: 'automatic', logLevel: 'silent', define: { __APP_VERSION__: '"0"', 'import.meta.env.BASE_URL': '"/"' }, loader: { '.css': 'empty' }, external: ['react', 'react-dom', 'react/*', 'react-dom/*', 'lucide-react'], alias: { '@app': at('client/src/app'), '@shared': at('client/src/shared'), '@features': at('features') } }); }
    catch (e) { bad++; console.error(f, (e.errors || [e]).slice(0, 3).map(x => x.text || x.message).join('; ')); }
  }
  const ex = files.filter(f => f.endsWith('.excerpt.tsx'));
  for (const f of ex) { try { await esbuild.transform('function host(){\n' + fs.readFileSync(f, 'utf8') + '\n}', { loader: 'tsx' }); } catch (e) { bad++; console.error(f, e.message); } }
  console.log(bad ? 'FAILED ' + bad : 'OK ' + files.length + ' files'); process.exit(bad ? 1 : 0);
})();
