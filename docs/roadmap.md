# Roadmap and recommendations

Phase 5. Three flags, all off by default (switch them on at `/admin/features`):

| Flag                    | Key                        | Depends on                          | What it turns on                              |
| ----------------------- | -------------------------- | ----------------------------------- | --------------------------------------------- |
| Roadmaps                | `learning.roadmap`         | Resume analyzer                     | `/s/roadmap` and `/api/v1/student/roadmap`    |
| Recommendations         | `learning.recommendations` | Roadmaps                            | The "Next best actions" card on `/s`          |
| AI roadmap notes        | `learning.ai_plan`         | Roadmaps, Gemini advice             | A short AI summary and a tip for each week    |

The plan is built by ordinary code (`apps/api/.../roadmap/Planner.java`). It needs no model: the same
input always gives the same plan. Gemini is optional and only writes notes on top of a finished plan.

## What goes in

All of it is existing data, read when the plan is built or re-planned:

- **Target roles:** the student's saved career interests; with none saved, every role in the latest analysis.
- **The latest resume analysis** (with the student's own skill edits): for each role, every core,
  important and bonus skill that is missing, only partly shown, or only listed.
- **Mock test results** (when Mock tests is on): accuracy per topic over completed attempts.
- **Coding practice** (when Coding practice is on): problems solved and attempted per topic, and which
  published problems are still unsolved.
- **Unattempted published tests** for the student's department (when Mock tests is on).
- **Up to two high-priority resume suggestions** from the analysis.
- **Hours per week** (2 to 40) and an optional **target date** (7 days to 26 weeks ahead) from the
  setup form. With no date the plan covers 8 weeks.

## Priority of a gap

```
priority = importance weight x gap size x weakness
```

| Part        | Values                                                                                                        |
| ----------- | ------------------------------------------------------------------------------------------------------------- |
| Importance  | core 3, important 2, bonus 1 (the role catalogue's own weights)                                               |
| Gap size    | missing 1.0; partly shown or only listed 0.5; applied 0 (never scheduled)                                     |
| Weakness    | 1.0 by default. Rises towards 2.0 as accuracy in a related test topic falls below 60%: `1 + (0.6 - accuracy) / 0.6`. A weak coding topic (nothing solved, or under 60% of attempts solved) gives 1.5. The highest applicable value is used |

A skill named by several roles is counted once, at the strongest claim any role makes on it. The label
shown is **high** at 3.0 or more, **medium** at 1.5 or more, otherwise **low**.

"Related" comes from two small maps in `skill_guide.json`: test topic to skills, and coding topic to
skills. They were written by hand and can be wrong for a skill they do not mention.

## What the tasks are

| Kind          | When                                                                                       | Length                                              |
| ------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| Learn         | The skill is missing. Long skills are split into parts of at most 5 hours (or the week's hours)   | From the skill's hours in the guide                 |
| Project       | The skill is only listed: a small project that uses it shows it applied                    | 6 hours, or the week's hours if fewer               |
| Practice      | Up to 2 unsolved problems that go with a skill, and up to 2 each for the 3 weakest coding topics that no skill task already covers | 30, 45 or 60 minutes for easy, medium, hard |
| Mock test     | Every second week, a published test the student has not taken that fits in half a week, preferring weak topics | The test's duration                  |
| Revision      | Every second week with no test to take                                                     | A quarter of the week, at least 30 minutes          |
| Resume fix    | Up to two high-priority suggestions from the analysis                                      | 30 minutes                                          |

Hours per skill come from `skill_guide.json`: a default per category, with overrides for common skills.
They are estimates for a beginner, not measurements.

## Order and weeks

1. Things are sorted by priority, highest first (core skills come before important ones).
2. **Prerequisites** come before the skills that need them (a small map in the guide, two levels deep).
   A prerequisite the resume shows nothing of is added with the same importance and a score just below
   the skill's, and its reason says why it is there. One already held is left out.
3. Tasks are placed week by week, in that order. A week never holds more minutes than the hours the
   student gave. The first week is reduced by what was already done that week. A task that does not fit
   before the last week is counted as **unscheduled** and the page says so.
4. Weeks are Monday-based. Week 1 is the week of setup.

Every task carries a reason in plain words (for example "Database Design is a core skill for Backend
Developer and is missing from your resume"), and links: free learning resources for learn and project
tasks (`docs/roadmap-resources.md`), the problem or test for practice tasks.

## Progress

A task is ticked for the student when their own activity shows it is done, and they can also tick tasks
by hand. Activity is checked each time the roadmap is read:

- **Practice:** an accepted submission for that problem.
- **Mock test:** a completed attempt at that test, scored 60% or more, with no short answers waiting for marking.
- **Learn:** a newer analysis than the plan's shows the skill (its strength above zero).
- **Project:** a newer analysis shows the skill as applied.
- **Resume fix:** a newer analysis no longer has that suggestion.

A task ticked from activity cannot be unticked (the API answers 409). A manual tick can be undone.
Revision tasks are ticked by hand only.

## Re-planning

"Re-plan" and the automatic weekly re-plan (done the first time the roadmap is read in a new week) do
the same thing: finished tasks are kept, everything not done is removed, and the planner runs again from
the student's data as it is now, starting at the current week. A task that was planned for an earlier week
and not done is planned again with "Moved from week N". A new analysis makes the page say the plan is
out of date until the student re-plans; it is never replaced silently.

## Recommendations

"Next best actions" on `/s` are the first five undone tasks in the current or next week, overdue ones
first, then by score. Each shows the task's own reason and links to where it is done.

## AI notes

With the flag on and the analyzer's model configured, "Write notes" asks Gemini for a summary of at most
two sentences and one tip per week.

- **What is sent:** task ids, weeks, kinds, titles and catalogue skill ids of the tasks still to do, and
  the weekly hours. Never the resume, a name or an email address. Tested: the request holds none.
- **What is checked in code** (`apps/ai-service/app/llm/roadmap_notes.py`): every id it cites exists and
  belongs to that week; a tip may name a catalogue skill only if that week has a task for it (the summary:
  only if the plan has); no links; no exclamation marks; a length limit. Anything that fails is dropped
  and counted, and the page shows how many pieces were removed.
- **Limits:** the same daily allowance as the career advice (`app.llm.daily-limit`, 20 per student per
  24 hours), counted only when the model answered. The notes are saved with the plan and cleared when
  the plan is rebuilt. Without a key, over quota or with the analyzer down, the roadmap is unchanged
  and the card says notes are unavailable.
- **What the check cannot do:** it cannot tell whether a tip is good advice, only that it names nothing
  outside the plan. It matches skill names and aliases as whole words, so a skill the model refers to
  in other words is not caught.

## For mentoring

`GET /api/v1/faculty/roadmaps/{studentId}` returns the stored plan, read only, for a student assigned to
the calling teacher (404 otherwise). The screen for it is built in the mentoring phase.

## Limits

- Only what is in the analysis, the tests and the practice data can create a task. A skill the analyzer
  does not know cannot be planned.
- Hours per skill are rough, and a strong student will finish sooner.
- A resume that already shows every skill applied gets a plan with no learn tasks.
- The plan never schedules more than the student said they have, so a long list of gaps runs past the
  target date and is reported as unscheduled rather than squeezed in.
