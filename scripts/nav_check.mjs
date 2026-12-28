// Unit checks for the navigation catalogue (js/data/catalog.js): the five primary areas, the route to
// area map, every destination, Practise hub groups, breadcrumbs, area tabs and quick-jump search.
// Also reads js/app.js and js/utils.js from disk so the catalogue can never drift from the real routes
// or ask for an icon that does not exist.
// Run: node scripts/nav_check.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  AREAS, AREA_OF_ROUTE, PRACTICE_GROUPS, WORKS, PLAN_TABS,
  areaForRoute, areaById, workById, areaTabsHtml, crumbHtml, searchWorks
} from '../js/data/catalog.js';

let passed = 0;
function ok(name, cond) { assert.ok(cond, name); passed += 1; }

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const rootOf = (href) => String(href).replace(/^#\/?/, '').split('/').filter(Boolean)[0] || '';

// ---------- 1. primary areas ----------
ok('there are exactly five primary areas in order', AREAS.length === 5 && AREAS.map((a) => a.id).join(',') === 'home,cases,learn,practice,plan');
ok('area labels are Home, Cases, Learn, Practise, Plan', AREAS.map((a) => a.label).join(' · ') === 'Home · Cases · Learn · Practise · Plan');
ok('area ids and hrefs are unique and well formed', new Set(AREAS.map((a) => a.id)).size === 5 && new Set(AREAS.map((a) => a.href)).size === 5 && AREAS.every((a) => typeof a.label === 'string' && a.label && /^#\/[a-z]*$/.test(a.href)));
ok('each area href opens a route that belongs back to that area', AREAS.every((a) => areaForRoute(rootOf(a.href)) === a.id));
ok('areaById returns the matching area and falls back to Home', areaById('practice').label === 'Practise' && areaById('nope').id === 'home' && areaById(undefined).id === 'home');

// ---------- 2. route to area map matches the real router ----------
const appSrc = read('js/app.js');
const routesBlock = appSrc.match(/const ROUTES = \{([\s\S]*?)\n\};/);
ok('js/app.js declares its ROUTES map', Boolean(routesBlock));
const routeKeys = [...routesBlock[1].matchAll(/^ {2}([a-z]+):\s*\{/gm)].map((m) => m[1]);
ok('the router declares the expected 20 routes', routeKeys.length === 20 && routeKeys.includes('practice') && routeKeys.includes('dose'), routeKeys.join(','));
ok('every router route is mapped to an area', routeKeys.every((k) => Object.prototype.hasOwnProperty.call(AREA_OF_ROUTE, k)), routeKeys.filter((k) => !Object.prototype.hasOwnProperty.call(AREA_OF_ROUTE, k)).join(','));
ok('the area map lists no route the router does not have', Object.keys(AREA_OF_ROUTE).filter((k) => k !== '' && k !== 'home').every((k) => routeKeys.includes(k)));
ok('every mapped area is one of the five primary areas', Object.values(AREA_OF_ROUTE).every((a) => AREAS.some((x) => x.id === a)));
ok('empty and unknown routes go Home', areaForRoute('') === 'home' && areaForRoute(undefined) === 'home' && areaForRoute('not-a-route') === 'home');
ok('case flow lights up Cases', ['cases', 'case', 'room', 'score', 'learn'].every((r) => areaForRoute(r) === 'cases'));
ok('lounge, labs and heart light up Learn', ['lounge', 'labs', 'lab', 'heart'].every((r) => areaForRoute(r) === 'learn'));
ok('all seven practice modes light up Practise', ['practice', 'ward', 'shift', 'drill', 'dose', 'diagnostics', 'osce', 'exams'].every((r) => areaForRoute(r) === 'practice'));
ok('plan, map and progress light up Plan', ['plan', 'map', 'progress'].every((r) => areaForRoute(r) === 'plan'));
ok('the router sets the body route attribute and uses areaForRoute for the active tab', appSrc.includes('document.body.dataset.route') && appSrc.includes('const nav = areaForRoute(') && !/querySelector\(`?\[data-nav="\$\{/.test(appSrc));
ok('the router builds the nav from AREAS with data-nav ids', appSrc.includes('AREAS.map(') && appSrc.includes('data-nav="${esc(a.id)}"') && appSrc.includes('aria-label="Jump to a feature"'));
ok('there is a practice route with its page title', appSrc.includes('practice: { load:') && appSrc.includes("practice: 'Practise'"));

// ---------- 3. every destination ----------
const ids = WORKS.map((w) => w.id);
const hrefs = WORKS.map((w) => w.href);
ok('there are 14 destinations with unique ids and hrefs', WORKS.length === 14 && new Set(ids).size === 14 && new Set(hrefs).size === 14, `${WORKS.length} works`);
ok('every work has a title, tag, blurb, icon and area', WORKS.every((w) => typeof w.title === 'string' && w.title && typeof w.tag === 'string' && w.tag && typeof w.blurb === 'string' && w.blurb.length >= 30 && typeof w.icon === 'string' && w.icon));
ok('every work href is a hash route', WORKS.every((w) => /^#\/[a-z]+/.test(w.href)));
ok('every work href belongs to the area it is listed under', WORKS.every((w) => areaForRoute(rootOf(w.href)) === w.area), WORKS.filter((w) => areaForRoute(rootOf(w.href)) !== w.area).map((w) => w.id).join(','));
ok('every work href opens a declared route', WORKS.every((w) => routeKeys.includes(rootOf(w.href))));
ok('every work icon exists in the icon set', (() => {
  const utils = read('js/utils.js');
  const block = utils.match(/export function icon\([\s\S]*?const paths = \{([\s\S]*?)\n {2}\};/);
  const names = new Set([...block[1].matchAll(/^ {4}([a-z]+):/gm)].map((m) => m[1]));
  const used = [...AREAS.map((a) => a.icon), ...WORKS.map((w) => w.icon)];
  const missing = used.filter((n) => !names.has(n));
  assert.deepEqual(missing, [], `missing icons: ${missing.join(', ')}`);
  return used.length > 0;
})());
ok('every area except Home has at least one destination under it', AREAS.filter((a) => a.id !== 'home').every((a) => WORKS.some((w) => w.area === a.id)));
ok('workById finds a work and returns null for unknown ids', workById('shift').href === '#/shift' && workById('dose').title === 'Dose Doctor' && workById('nope') === null);
ok('the three advanced modes keep their entry blurbs', workById('shift').blurb.includes('Four patients, one clock') && workById('drill').blurb.includes('Tap the next step') && workById('dose').blurb.includes('Type the answer'));
ok('home keeps the strings its copy depends on in the catalogue', workById('heart').blurb.includes('ECG, the pressure wave') && workById('labs').blurb.includes('three more labs are shown as in development'.replace('three', 'Three')));

// ---------- 4. Practise hub groups ----------
ok('Practise has three groups: on call, skills, read and test', PRACTICE_GROUPS.length === 3 && PRACTICE_GROUPS.map((g) => g.id).join(',') === 'oncall,skills,test' && PRACTICE_GROUPS.every((g) => g.title && g.eyebrow));
const groupWorks = PRACTICE_GROUPS.flatMap((g) => g.works);
ok('on call holds Daily Ward Round and Night Shift', PRACTICE_GROUPS[0].works.join(',') === 'ward,shift');
ok('skills holds Skill Drill, Dose Doctor and OSCE Studio', PRACTICE_GROUPS[1].works.join(',') === 'drill,dose,osce');
ok('read and test holds Diagnostic Studio and Assessment Centre', PRACTICE_GROUPS[2].works.join(',') === 'diagnostics,exams');
ok('every group entry is a real work in the Practise area', groupWorks.every((id) => workById(id) && workById(id).area === 'practice'));
ok('the groups cover every Practise work exactly once', new Set(groupWorks).size === groupWorks.length && groupWorks.length === WORKS.filter((w) => w.area === 'practice').length);
ok('each work group field matches its group', WORKS.filter((w) => w.group).every((w) => PRACTICE_GROUPS.some((g) => g.id === w.group && g.works.includes(w.id))));

// ---------- 5. Plan tabs ----------
ok('Plan area tabs list Plan, Progress and Concept Map', PLAN_TABS.map((t) => t.id).join(',') === 'plan,progress,map' && PLAN_TABS.every((t) => areaForRoute(rootOf(t.href)) === 'plan'));
const tabsMap = areaTabsHtml('map');
ok('area tabs mark the active tab only', tabsMap.includes('class="area-tab active" href="#/map" aria-current="page"') && (tabsMap.match(/aria-current="page"/g) || []).length === 1 && (tabsMap.match(/class="area-tab[ "]/g) || []).length === 3);
ok('area tabs have a labelled nav landmark', tabsMap.includes('class="area-tabs" aria-label="Plan area"'));

// ---------- 6. breadcrumbs ----------
const crumb = crumbHtml([{ label: 'Home', href: '#/', back: true }, { label: 'Practise' }]);
ok('breadcrumbs render a labelled nav landmark with a link and the current page', crumb.includes('class="crumbs" aria-label="Breadcrumb"') && crumb.includes('class="crumb-link crumb-back" href="#/"') && crumb.includes('class="crumb-current" aria-current="page">Practise<'));
ok('the back crumb carries the back icon', crumb.includes('<svg'));
ok('middle crumbs are links without the back arrow', (() => {
  const h = crumbHtml([{ label: 'Plan', href: '#/plan' }, { label: 'Review' }]);
  return h.includes('class="crumb-link" href="#/plan"') && !h.includes('crumb-back') && h.includes('>Review<');
})());
ok('breadcrumb labels and hrefs are escaped', (() => {
  const h = crumbHtml([{ label: '<img src=x onerror=alert(1)>', href: '#/" onmouseover="x' }, { label: '<b>now</b>' }]);
  return !h.includes('<img') && !h.includes('<b>') && h.includes('&lt;img src=x onerror=alert(1)&gt;') && h.includes('&quot; onmouseover=&quot;x') && h.includes('&lt;b&gt;now&lt;/b&gt;');
})());
ok('empty or invalid crumb lists render nothing', crumbHtml([]) === '' && crumbHtml() === '' && crumbHtml([null, {}, { label: '' }]) === '');
ok('a single current crumb with no href is plain text', (() => {
  const h = crumbHtml([{ label: 'Practise' }]);
  return !h.includes('<a') && h.includes('crumb-current');
})());

// ---------- 7. quick-jump search ----------
ok('an empty query returns every work in catalogue order', searchWorks('').map((w) => w.id).join(',') === ids.join(',') && searchWorks('   ').length === WORKS.length && searchWorks().length === WORKS.length && searchWorks(null).length === WORKS.length);
ok('search is case-insensitive', searchWorks('NIGHT').map((w) => w.id).includes('shift') && searchWorks('nIgHt').map((w) => w.id).includes('shift'));
ok('"night" finds Night Shift first in the Practise area', searchWorks('night').some((w) => w.id === 'shift') && searchWorks('night').find((w) => w.id === 'shift').area === 'practice');
ok('"dose" finds Dose Doctor', searchWorks('dose').some((w) => w.id === 'dose'));
ok('a title match can narrow to one work', searchWorks('night shift').length === 1 && searchWorks('night shift')[0].id === 'shift');
ok('multi-term search requires every term to match', (() => {
  const hits = searchWorks('dose calculations');
  return hits.length === 1 && hits[0].id === 'dose';
})());
ok('search can match the area label, tag and blurb', searchWorks('labs').some((w) => w.id === 'labs') && searchWorks('procedure').some((w) => w.id === 'drill') && searchWorks('triage the sickest').some((w) => w.id === 'shift') && searchWorks('interpretation').some((w) => w.id === 'diagnostics'));
ok('nonsense and markup queries return nothing', searchWorks('zzzzqqq').length === 0 && searchWorks('<script>').length === 0 && searchWorks('!!').length === 0);

// ---------- 8. cache and lazy loading ----------
const sw = read('sw.js');
for (const f of ['js/data/catalog.js', 'js/ui/jump.js', 'js/views/practice.js']) {
  ok(`sw.js caches ${f}`, sw.includes(`'./${f}'`));
}
ok('catalog.js is a static import of the shell and home page', /^import .*catalog\.js/m.test(appSrc) && read('js/views/home.js').includes("from '../data/catalog.js'"));
ok('the jump palette and Practise hub stay lazy', appSrc.includes("import('./ui/jump.js')") && appSrc.includes("import('./views/practice.js')"));
ok('the jump palette keeps the dialog and combobox roles', (() => {
  const j = read('js/ui/jump.js');
  return j.includes('role="dialog"') && j.includes('aria-modal="true"') && j.includes('role="combobox"') && j.includes('role="listbox"') && j.includes('aria-activedescendant') && j.includes('trapFocus(panel, close)');
})());

console.log(`nav_check OK: ${passed} checks passed`);
