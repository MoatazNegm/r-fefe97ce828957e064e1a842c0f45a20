# Shared interfaces (same file in every work package)
Each entry says who PROVIDES it (slot). If you do not provide it, use the stub / this signature and do not implement it.
Slots: S1 comment server, S2 comment fields + voice, S3 routine answers, S4 calls, S5 concerns/handover/orders/changeover,
S6 other forms, S7 data layer, S8 set-up API, S9 set-up screens, S10 checks engine, S11 cases, S12 worker/team screens.

## Comments (server, features/comments/server/comments.js, S1)
- `fromBody(body, legacyKey?) -> data|null`: `body.comment_data` wins; else `{text: body[legacyKey], source:'typed'}` if non-empty; else null.
- `attach(req, record, stage, data, opts?) -> row|null`. record = `{type, id, cycle=0, site='', line=''}`; data = `{text, lang, source:'typed'|'voice'|'old', edited, client_id, engine?}` or a plain string.
  Writes through the request's db, INSIDE the caller's transaction, after the caller's own checks; audits it. Empty text -> null, nothing written.
  Text over 1000 chars (or `opts.max`) throws `Error` with `.status = 400`. `opts.returnRow:true` writes nothing and returns the full row object (for claims batches).
  `opts.author`, `opts.role` override `req.user.username/role` (anonymous reporter). id is derived from (client_id, type, id, stage): a repeat is one row, never overwritten.
- `list(type, id, req) -> rows` ordered `created_at, id`; never contains `client_id`.
- `registerReader(type, fn(req, id) -> record|null)`: the slot owning a record type calls this inside its `register`. `GET /api/comments?type=&id=` answers 404 without a reader or when it returns null.
- `queueTranslation(rowId)` is internal; pages call `POST /api/comments/:id/translate`.
- Types: sop, tpm, changeover, changeover_task, changeover_activity, andon, concern, handover_pack, handover_item, downtime, quality, quality_hold,
  production_log, observation, work_study, kaizen, kaizen_phase, kaizen_milestone, kaizen_project, kaizen_task, calendar,
  five_s_case, five_s_check, five_s_version, five_s_alert.
- Every route that takes a comment accepts `comment_data` AND keeps accepting its old plain field; the old column is filled as before.
- HTTP: `GET /api/comments?type=&id=` -> `{comments:[{id,stage,cycle,body,lang,text_ar,text_en,tr_state,source,edited,author,author_role,created_at}]}`;
  `POST /api/comments/translate-draft {text}` -> `{lang,text_ar,text_en,tr_state}`; `POST /api/comments/:id/translate` -> same;
  `GET/PUT /api/comments/voice-config` -> `{enabled, plants:{<plant>:bool}, ar:'ar-EG', en:'en-US', engine:'browser'|'ai'}` (PUT: Admin);
  `POST /api/comments/transcribe {audio:dataUrl, lang?}` -> `{text, lang}`; `GET/POST /api/admin/comments/backfill` -> `{done,left,running}`.

## Comments (screens, features/comments/ui/, S2)
- `CommentField.tsx` default export: props `{value: CommentData, onChange(v: CommentData), required?, minLength?, maxLength?=1000, label?, collapsed?, plant?, disabled?}`.
- `comment.ts` (S2): `type CommentData = {text:string, lang:'ar'|'en'|'mixed', source:'typed'|'voice', edited:boolean, client_id:string}`; `emptyComment()`; `withText(data, text, source?)` (new client_id when the text changes); `payload(data) -> {comment_data}|{}` (empty text -> {}).
- `CommentText.tsx` default export: `{type, id, stage?}` (loads) or `{comment}` (one row).
- `CommentDialog.tsx` export `askComment({title, required?, minLength?, maxLength?}) -> Promise<CommentData|null>` (mounts itself; replaces window.prompt).
- Store handlers (S3, in useAppStore): `handleAcknowledgeTpm(id, comment?: CommentData)`, `handleVerifyTpm(id, comment?)`, `handleAcknowledgeChangeover(id, comment?)`.
- Kaizen.tsx (S6): `kaizenCommentFor(rowId)`, `clearKaizenComment(rowId)`, `kaizenCommentDataFor(rowId) -> CommentData|undefined` (S3's confirm sends it).
- New screens get `authFetch`, `currentUser` from `useApp()` ('@app/AppContext') and `API_BASE` from '@shared/api'.
- Each screen package puts its new Arabic texts in its own file `client/src/shared/i18n-ar.<slot>.ts`: `export default {"English text":"Arabic"} as Record<string,string>`. S2 merges them.

## Data layer (S7)
- `features/five-s/server/schema5s.js`: `module.exports = db => {...}` creates every `five_s_*` table/column of schema5s.sql (S1's msSchema.js calls it). Until then use schema5s.sql.
- `features/five-s/server/claims.js`: `run(req|db, {keys:[string], guards:[{sql,params}], writes:[{sql,params}], last:[{sql,params}], tables:[name]}) -> Promise<{result:'won'|'lost'|'unavailable', id}>`.
  A guard is a SELECT that returns a row only when the record is still as read; all must hold to take the keys. In `writes` and `last` the literal `{{mine}}` stands for "the claims are mine" (a boolean SQL expression without parameters);
  every statement contains it. `tables` = tables whose sync revision is bumped. Helpers: `insertIfMine(table, row) -> {sql,params}`, `updateIfMine(table, set, where) -> {sql,params}`.
  Ids: `newId() -> string`, `newNumId() -> integer < 2^53`.
- `server/photoStore.js`: existing `init/save/read` plus `remove(ref) -> Promise<boolean>`.
- `routes5s.js`: `register(app, ctx)` calls `register(app, ctx)` of areas, refs, schedule, duty, chain, readiness, settest, tick, alerts, due, checks, reading, cases, escalate, privacy, history (skips a missing module).
- `ctx` = `{db, masterDb, requireAuth, requireRole, forbidSystemAdmin, logAudit(table,id,action,user,before,after)}` (`db` follows the request's sandbox).

## Existing server helpers (real files in your tree; use them, do not rewrite)
- `server/scope.js`: `inAssignment(user, {site,line,product}, {managers:true})`, `assignmentOf(user, {managers:true})`, `scopedDb(req,res,opts)`.
- `server/msOps.js`: `covers(user, site, line)`, `userRow(name)`, `shiftOf(site, ms)`.
- `features/site-time/server/msTime.js`: `siteWallShiftMin(site, ms)`, `plantZone`; `server/platform/shifts.js`: `shiftPlans()`, `planAt(ms, plans)`, `inSiteShift(ms, plan, site)`, `inScheduledShift`.
- `features/andon/server/msAndon.js`: `shiftNoAt(ms)` (reads ctx from server/msContext: planAt, shiftPlans, inScheduledShift); `features/calendar/server/msCalendar.js`: `checker()` (holidays, shutdowns, planned stops).

## Set-up (S8)
- areas.js: `getArea(db, id) -> {id, place_id, name, site, line, products:[], mode, area_kind, settings_rev, active}|null`; `mayView(user, area)`, `maySetUp(user, area)`; `openWork(db, areaId) -> {cases:[],due:[],items:[]}`.
- refs.js: `activeVersion(db, areaId, product) -> {id, version_no, main_photo_id, photos:[], components:[], zones:[]}|null`.
- schedule.js: `dueTimes(rules, fromMs, toMs, {shifts:[{no,start:'HH:MM',hours}], workdays:[0-6], offsetMin, isOff(ms)->bool}) -> [{rule_id, shift_no, opens_at, due_at, grace_until}]` (UTC ms; pure); `validateRules(rules, shifts) -> [{field,code,error}]`.
- duty.js: `whoIsOnDuty(areaData, moment) -> {level:'named'|'role'|'supervisor'|'plant_manager'|'admin', users:[names]}`, pure; areaData = `{rules, users:[{username,role,active,covers:bool,shifts:[no|0]}], shiftNo, day, minute}`.
- chain.js: `defaultChain() -> [{step_no,after_min,condition,role,username,action}]` (10 min remind, 30 Supervisor, 60 Plant Manager); `validateChain(steps, {users, personRole}) -> [{field,code,error}]`; `chainFor(db, areaId, shiftNo) -> {steps, decision_limit_min}`.
- readiness.js: `check(db, areaId, nowMs) -> {errors:[{code,message}], warnings:[...]}` codes R1..R12; `refresh(db, areaId, nowMs) -> {changed, errors}` stores on change (S10's timer raises the Admin alert).
- HTTP under /api/5s: areas, areas/:id, areas/:id/{links,active,copy-settings,versions,schedule,schedule/preview,duty,duty/preview,chain,readiness,mode}, chain-default, versions/:id[/photos|components|zones|submit|approve|reject|test], ref-photos/:id[/photo], ai-test. Errors `{error, field?, code?}`. Request and response JSON: API.md.

## Run engine (S10)
- tick.js: `addJob(name, async fn(ctx, nowMs), order)`, `runTick(ctx, nowMs) -> {ran:[names], failed:[names]}`; `GET|POST /api/5s/tick` with `Authorization: Bearer <CRON_SECRET or ZQAPP_TICK_KEY>`.
- alerts.js: `raise(db, {usernames:[], dedupe_key, kind, level, case_id?, item_id?, due_id?, place_id}) -> Promise<number created>`; `GET /api/5s/alerts`, `POST /api/5s/alerts/:id/seen`.
- due.js: `onChangeoverEnd(req, {site, line, to_product})` (called by S5's changeover end); `GET /api/5s/due`.
- rules.js (pure): `evaluate({components, readings:[{comp_key, state:'present'|'absent'|'different'|'cannot_see', count?}][] (one list per reading), extras:[{near, readings:int}], checkType, openItems:[], knownMissing:[], media}) -> {findings:[{comp_key, kind:'ok'|'missing'|'misplaced'|'extra'|'quantity'|'in_use'|'unsure'}], result:'ok'|'problems'|'unsure', score:0..100}`.
- checks.js: `placeCheck(req, {area, sop, logId, user, photo}) -> Promise<{check_id}>` (finished check for a routine confirm; throws -> routine not saved); `relinkCheck(req, checkId, logId)`. HTTP `checks/start`, `checks/:id/{frames,finish,read}`, `GET checks/:id`.
- ms5s.js (S7) keeps exporting `mayAuthor, AUTHORS, required, validatePhotos, saveFiles, store, photoProblem, attachOwned, typeInfo`; `store` and `attachOwned` may now be async (S3 awaits them).

## Cases (S11)
- cases.js: `onReading(ctx, checkId, evaluation)` (S10 calls after a result); `queueItems(user) -> [{type:'five_s_case', id, title, level, since}]` (S1's msFeatures adds them); HTTP cases, cases/:id[/accept|give-back|items|items/:item/answer|final|take-over|reassign|admin-assign|admin-decider], items/:id/decide, checks/:id/reviewed, reviews, areas/:id/known-missing, cases/orphans (shapes: API.md).
- history.js: `areaHistory(db, areaId, user)`, `report(db, user, from, to)`; `GET /api/5s/areas/:id/history`; `packLines(db, site, line) -> [string]` (S5's handover pack adds them).
- Case states / item states are defined by S11 only; screens show `state` as returned.

## Screen exports used across packages
- S9 `features/five-s/ui/admin/AreasAdmin.tsx` default export `AreasAdmin({user})`; S12's FiveSPage shows it to the CI lead. S9 owns SettingsPage.
- S12 `features/five-s/ui/work/*`; `FiveSAlerts.tsx` default export `FiveSAlerts()` mounted in App.tsx (S12).
- S12 `features/five-s/ui/work/FlowLink.tsx` default export `FlowLink({user})`, shown by S3's FlowPage.
