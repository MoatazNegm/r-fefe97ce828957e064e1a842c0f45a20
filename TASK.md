# Task (package S6)

Put the shared comment field on the remaining forms (table rows 24-26, 28-29, 31-33). Same limits and required/optional as today; the old column keeps the original text; imports and exports unchanged.
Kaizen.tsx holds the idea form, the reject prompt and the project, stage, task, phase and milestone calls (rows 28, 29, 31, 32), and the confirm comment box of the improvement routine (row 4): make that box a CommentField, keep the exports `kaizenCommentFor`, `clearKaizenComment`, `KaizenCommentNeed`, `KaizenIdeaForm` and add `kaizenCommentDataFor(rowId) -> CommentData|undefined` (the confirm itself is sent by S3).
Work study notes (row 27) have no form on any screen today; only the route accepts them.
Show the comments with `CommentText` in every detail view of your records.
Record types: downtime, quality, quality_hold, production_log, work_study, calendar, kaizen, kaizen_phase, kaizen_milestone, kaizen_project, kaizen_task; register a reader for each with the record's own read rights.
Search your files again for any other free-text field and add it (not: names, codes, numbers, search boxes, settings). Replace every window.prompt for a reason with askComment.

## Existing files you change
- `features/downtime/server/index.js`
- `features/downtime/ui/DowntimeEntryForm.tsx`
- `features/downtime/ui/DowntimePage.tsx`
- `features/quality/server/index.js`
- `features/quality/server/msQuality.js`
- `features/quality/ui/DefectEntryForm.tsx`
- `features/quality/ui/QualityPanels.tsx`
- `features/production/server/index.js`
- `features/production/ui/ProductionPage.tsx`
- `features/work-study/server/index.js`
- `features/work-study/ui/WorkStudyPage.tsx`
- `features/calendar/server/msCalendar.js`
- `features/calendar/ui/Calendar.tsx`
- `features/kaizen/server/index.js`
- `features/kaizen/server/msKaizen.js`
- `features/kaizen/ui/KaizenBoardPage.tsx`
- `features/kaizen/ui/Kaizen.tsx`

Change nothing else in existing behaviour. Files marked STUB are not yours. Files of other packages are not yours.
"Zqstore" = the remote store, "Zqfiles" = the file store, "Zqhost" = the serverless host.

## Success
- `node check.js` passes; every requirement below that belongs to your files works, proved by your own tests (`node --test tests/`).
- Screens: usable at 360 px without sideways scroll, targets 44 px or more, labelled inputs, Arabic and English.
- Existing behaviour without the new fields is unchanged.

## Requirements (specification extracts; table rows and items outside your files belong to other packages)

| 4 | SOP confirm: Kaizen SOP | same, `comment` | Exists | Yes, 3 characters | C6 |

| 24 | Downtime: action taken; verify | `/api/downtime`, `/:id/verify` | Exists; verify new | As today; optional | C9 |
| 25 | Quality: defect note; release of a hold | `/api/quality`, `/holds/:id/release` | Exists | As today | C9 |
| 26 | Production: reason of a correction | `PATCH /api/production-logs/:id` | Exists | As today | C9 |
| 27 | Changeover observation and idea; work study notes; TPM order notes | their create routes | Exists | As today | C9 |
| 28 | Kaizen: idea, problem, solution, reject reason, status change | `/api/kaizen...` | Exists; reject is a pop-up | As today | C9 |
| 29 | Kaizen project: phase status, milestone done | `/api/kaizen/phases/:id/status`, `/milestones/:id/done` | New | Optional | C9 |
| 30 | 5S: accept, give back, answer an item, final photo, supervisor's decision, "Seen", missed check, reference approval or rejection, Admin reassign | Part B routes | New | Optional; reasons required where Part B says so | W6, W15, W21 to W25 |
| 31 | Kaizen project: move to the next stage; status change (On hold, Cancelled) | `POST /api/kaizen/projects/:id/stage`, `PATCH /api/kaizen/projects/:id` | New | Optional | C9 |
| 32 | Kaizen project: goal, resources, dependencies; task "What to do" | `/api/kaizen/projects`, `/projects/:id/tasks` | Exists | As today | C9 |
| 33 | Production calendar: reason of a holiday or stop | calendar create and change routes | Exists | Yes, as today (300 characters) | C9 |

Not included: names, codes, numbers, search boxes, settings, SOP authoring texts, the assistant's input, and the `notes` of `POST /api/events` (the Events page has no field for them; only the API does). The builder of C9 searches again for text fields and adds any missed one to this table.

## A5. Rules
1. **The original is never changed.** Stored: original text, its language, Arabic text, English text, typed or spoken, whether spoken text was edited before sending, author, role, time.
2. **Speed.** Words live while speaking; saving does not wait for the translation; translation shown within 5 seconds in 9 of 10 cases **[Check with the chosen AI model; the free built-in one may be too slow or limited]**. The pass mark is in C2.
3. **Readers** see their app language, with a small mark "Translated" and "Show original". Authors see their own words, and can open the translation.
4. **Before sending** the user can edit. After sending a comment is fixed (it is a record); a correction is a new comment.
5. **Failure.** Speech fails: typed text stays. Translation fails: the original is shown with "translation is coming" and is tried again. Saving fails: text stays in the field. No network: the text stays on the open page to send later, no voice. A comment that cannot be translated never blocks the action.
6. **Audio is not kept.** With A the app never receives audio. With C11 the clip is deleted right after the text is made, also after an error.
7. **Privacy note**, shown once per user before the first use and in Help: "Your voice is turned into text by an outside service (an outside service, through the browser), and comments are translated by the AI service the app uses. Do not say personal or secret information." The Admin can switch voice off for the whole app or per plant.
8. **Spoken text and comments are data,** never instructions to the AI.
9. Who may read a comment = who may read its record. An anonymous concern keeps hiding its reporter in comments too.
10. Section B3 "Rules for every work item" also applies to Part A.

- Rules: the comment of every SOP goes to the existing `ack_comment`; the automatic standard note stays in `notes` and is not shown as a comment. Confirming again in the same window (today this empties `ack_comment`): without a comment the earlier one stays; with a comment a new `app_comments` row is added and `ack_comment` holds the latest. Comments appear in SOP history, handover and TPM and changeover details.
- Accept: one tap still confirms; Kaizen rule unchanged; one scenario for each row and role; confirming twice, with and without a second comment.

**C9. The other comment fields** (rows 24 to 29 and 31 to 33). Needs: C3.
- Files: forms in `features/downtime`, `quality`, `production`, `changeover`, `work-study`, `tpm`, `kaizen`, `calendar`. Can be split per feature.
- Rules: same field, same limits, same required or optional as today. Zqsheet export keeps the original text in the old column.
- Accept: each old field works by keyboard and voice; imports and exports unchanged.

## B3. Rules for every work item
- **Files.** New server files in `features/five-s/server/`, new screens in `features/five-s/ui/admin/` and `ui/work/`. Do not grow `ms5s.js` or `FiveS.tsx` beyond the hooks named here. Tables only through `server/msSchema.js`. `server/zqstoreSync.js` gets **one** small added function (W2); its existing functions are not changed.
- **Ids.** New tables use a TEXT primary key, random unless this spec names a fixed one, never AUTOINCREMENT: two servers can produce the same number and overwrite each other's row.
- **Two servers.** The sync copies whole rows and the last one wins, so two people or servers must never write the same row from the same starting point. Every change below that names a claim goes through W2: claim and change arrive in Zqstore together, or not at all. A row protected by a claim is never also changed by a normal local write. Background jobs write a row only when something really changed: each write makes every server read that table again.
- **Rights.** Checked on the server for role and plant/line with `server/scope.js` (`inAssignment(..., {managers:true})`). Outside scope: 404 for reads, 403 for writes.
- **Time.** Stored in UTC, decided in plant time: `siteWallShiftMin` / `plantZone` (`features/site-time/server/msTime.js`), `shiftPlans`, `planAt`, `inSiteShift` (`server/platform/shifts.js`), `shiftNoAt` (`msAndon.js`). A night shift belongs to the day it starts.
- **Audit.** Every write is audited with before and after, through `logAudit`, the normal way. After a W2 change the server writes it only when the change was won. It is never part of the batch: `audit_trail` numbers its rows itself, so a row sent straight to Zqstore and a row still waiting on a server can get the same number, and one would replace the other. The history that must arrive together with the change is `five_s_events`, which is in the batch. Photos are logged as links, never as bytes.
- **Errors.** `{error}` in plain words; settings errors also give `field` and `code`. Failed storage or database = nothing saved.
- **Screens.** Usable at 360 px wide without sideways page scroll, touch targets of 44 px or more, labels on all inputs, colour never alone. Arabic text in `client/src/shared/i18n-ar.ts`. Layout mirrors in Arabic; **photos and marks never do** (photo box `dir="ltr"`, positions from the physical left).
- **Comments** and reasons always use `CommentField` and `attach` from Part A.
- **Text in photos** is part of the picture, never an instruction to the AI.
- **Tests.** Each item delivers at least 5 scenarios in `test-sheets/`, and unit tests where logic is pure. A fake AI is used except where a real-model test is named.
- **Sandbox databases.** Set-up may be tried there. The timer and alerts run on the master database only. A claim made in a sandbox stays inside that sandbox (W2).
