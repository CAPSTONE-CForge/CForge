# Phase 6: research readiness

This document keeps two questions apart:
1. **Technical readiness:** does the software do what the SRS asks, in a way that can be shown?
2. **Research readiness:** can the formal study start and produce data that answers the research questions?

Phase 6 can speak to the first and only partly to the second. **No claim is made that CForge improves students'
programming skills.** That is what the formal study will evaluate.

## 1. Technical readiness: summary

**Ready, with evidence:** every automated suite passes (PHASE6_TEST_RESULTS.md). The runtime behaviour was checked on an
isolated database with synthetic accounts:
- authentication;
- learning and adaptation;
- AI assistance and its fallback;
- formal assessment;
- engagement records;
- extraction and recomputation.

Twenty defects were found and fixed (B6-01 to B6-20, PHASE6_BUG_FIXES.md). Versions after Phase 6: engine-2026.12.7,
content 2026.12.4, release `initial-207-hard-selected-1-substituted-1` (unchanged: 207 activities, 161 practice / 46 ICV,
15 integrated challenges, 3 modules / 23 submodules / 48 sub-skills, 16 indicators, CAR 70%).

**Not yet ready:**

| Item | Why it matters | What closes it |
|---|---|---|
| Supabase test project not created | Every runtime result so far is from a local PostgreSQL 17 stack | The owner creates it and re-runs the drivers (TEST_DATABASE.md §6); **blocker** |
| `formal_assessment.sql` not on the designated database | Formal pre/post cannot be recorded there yet | Separate approval, a controlled extraction first (CONTROLLED_EXTRACTION.md), then the migration; operation is documented (FORMAL_RESEARCHER_GUIDE.md) |
| Real email delivery and the cross-device phone test | Students cannot verify or reset without delivery; the phone must not be signed in | The owner's manual test (`BACKEND/CROSS-DEVICE-LAN-TEST.md`); **pending manual validation** |
| Real speech audio not heard; NFR-PERF-05 timing not measured | Voice-over is tested with instrumented speech | MANUAL_AUDIO_CHECK.md; **pending manual validation** |
| HTTPS (FR-SEC-02) | Depends on the deployment | Check on the deployed host (no deployment was authorized) |
| Visualizer traces against an independent oracle (second part of NFR-REL-08) | Traces are checked against the authors' expectations only | An independent trace check; the interpreter part is met (PHASE6_GCC_COMPARISON.md: 578 of 582 identical, every defined-behaviour reference program agrees) |
| Performance targets (NFR-PERF-01, 03, 04, 07; NFR-REL-09) | No targets are defined in the SRS | Adviser sets targets, then measure; measurements are reported without thresholds (none were invented) |

## 2. The 16 research indicators

All 16 are implemented with the definitions in RECOMPUTATION.md. **None was added, removed or redefined in Phase 6.**
Phase 6 recomputed them from a raw extraction twice, and both runs gave identical results:
- the research run, with synthetic accounts excluded: 0 students;
- a test-only run including the synthetic accounts: 32 students, 1,985 rows.

The hand-calculation tests still pass.

| Indicator | Implemented | Recomputed in Phase 6 | Depends on the Phase 6 engine change | Note |
|---|---|---|---|---|
| SCR (primary) | yes | yes | no | |
| CAR (primary; research scope 18 objectives, operational 23) | yes | yes | no | CAR 70% gate unchanged; 1.4-E5's criterion level and skills unchanged |
| HLCR (primary) | yes | yes | no | |
| ARC (primary) | yes | yes | no | |
| RTA (primary) | yes | yes; 3 eligible (100), 3 exhausted (Not available) | indirectly: a cycle starts from a diagnosis | see §3 |
| Independent completion rate | yes | yes | no | |
| Guided vs. independent performance | yes | yes | no | |
| Hint dependency | yes | yes | no | B6-09 makes the Hard Task 1 hint available when the AI limit is reached; its recording is unchanged |
| Conceptual understanding | yes | yes | no | |
| Execution tracing accuracy | yes | yes | no | |
| Error correction ability | yes | yes | no | |
| Performance consistency | yes | yes | no | |
| Misconception recurrence | yes | yes | **yes**: misconceptions come from the diagnosis | see §3 |
| Skill integration performance | yes | yes | no | |
| Knowledge transfer | yes | yes | no | |
| Abandonment rate | yes | yes | no | |

## 3. Methodology points for the researcher (not resolved by the implementer)

These are recorded, not decided. Each one needs the researcher's or the instructor's decision.

1. **Engine version within the study.** engine-2026.12.6 and then engine-2026.12.7 change which sub-skill is named for
   some submissions, and when nothing should be named (B6-01 to B6-07, B6-14, B6-15). Misconception recurrence, and the
   start of reinforcement cycles (and so RTA), depend on the diagnosis. `RELEASE_ID` was **not** changed, because it
   identifies the activity release, which is unchanged. Content 2026.12.4 retagged one criterion (B6-16).
   - Every event carries its engine and content stamps, and the recomputation log lists the stamps it found.
   - **Decision needed:** analyse only events stamped engine-2026.12.7 or later, or bump the release identifier before
     the study. The recomputation does not filter by engine version; it only reports the mix.
2. **The all-tests-failed tag rule (L1): decided by the owner (B6-14).** When every test fails, the test tag is named
   only if a failed diagnostic criterion or the trace agrees. This reduces over-attribution: no unrelated slip is now
   attributed to the partially supported sub-skills in the probe. Recorded for the researcher, because it changes what
   misconception recurrence counts compared with engine-2026.12.6.
3. **Five sub-skills only partially supported by the diagnosis** (was seven; PHASE6_DIAGNOSTIC_COVERAGE.md §6):
   1.1.declaration-parts, 1.3.nested-calls, 3.5.read-fault, 2.1.return-new-value and 2.2.pointer-and-return. They are
   practised and reassessed, but rarely named automatically. Interpret misconception data for them with care.
4. **Provisional thresholds** (`thresholds-2026.12-provisional-2`) and the provisional diagnostic duration (30–40 min).
   They are unchanged; confirmation is needed.
5. **Formal forms A and B.** Only fixture forms exist. The real tasks, their equivalence and their scoring need
   instructor and researcher validation before the pre-test.
6. **AI Level 2 wording (handled, review still needed).** Live answers that said where to put the fix ("a function
   prototype at the top of your file") are now refused (B6-18) and replaced by the curated fallback; live run 2 refused
   2 of 18. The filter is a pattern list and cannot prove that no answer leaks a fix. Instructor review of sample answers
   is still needed.
7. **Rubric criteria and sub-skill alignment** (RUBRIC_COVERAGE.md, SUBSKILL_ALIGNMENT.md) are technically validated
   only. Instructor validation has not taken place. The 1.4-E5 substitution and the 1.8-E2/E3/H1 content review are
   listed for review.
8. **Instructor flag (R12).** After the reinforcement-cycle limit, the student now reads "You may benefit from
   discussing this programming concept with your instructor." This is a student-facing recommendation only: no
   instructor dashboard, email or notification exists, and none was added. Whether instructors should see such cases
   is a decision for the researchers.
9. **AI transcript (FR-AI-12).** The text is shown and labelled in the session but not stored, by decision D28
   (metadata only). Confirm that this meets the transcript requirement.

## 4. Data separation (checked in Phase 6)
- **Synthetic accounts** use only `@cforge-synthetic.test` and are excluded by the extraction's query 7, which the
  recomputation applies. Test-only inclusion needs an explicit empty list, and the log records its hash.
- **Formal records** are append-only, separate from learning events, survive a progress reset, and are never read by the
  adaptive engine (formal #48–#57).
- **AI interaction records** are metadata only and append-only.
- **Engagement and lab records** are not competency evidence (engagement #16).
- **No participant data was used, and nothing was written to the designated research database.**

## 5. Verdict
- **Technical completion: done** for everything that can be done without the owner's accounts and devices. Every
  automated suite passes and every runtime driver passes on the isolated stack.
- **Runtime validation: on an isolated local stack only.** The hosted test-project run is blocked (the owner's
  Supabase account).
- **Pending manual validation:** real email with the cross-device phone test, and real audio.
- **Deployment readiness: not assessed.** There is no deployment, so HTTPS was not checked.
- **Academic alignment and instrument validation: not yet.** No instructor or researcher validation has taken place;
  forms A and B do not exist.
- **Research readiness: not yet.** It needs the decisions in §3, validated formal forms, confirmed thresholds, the
  ethics and consent procedures (outside CForge by design), and the items in §1.
