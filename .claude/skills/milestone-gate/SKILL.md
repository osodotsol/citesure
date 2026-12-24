---
name: milestone-gate
description: Close a CiteSure milestone (M0–M6): run every check, tick internal/ROADMAP.md, log decisions, run the plan-reviewer (and from M4 the security-reviewer) subagent, then write the 10-point check-in report for Samuel.
disable-model-invocation: true
---

# Milestone gate

Run when Samuel types `/milestone-gate` at the end of a milestone. Do the steps in order and report honestly: a failed step is reported as failed, with its output.

## 1. Run all checks

Run each and keep the last lines of output for the report:

- `npm run lint`
- `npm run typecheck`
- `npm test`
- `npm run test:e2e` (if Playwright is set up)
- `npm run check:repo`
- `npm run verify` (must end with VERIFY OK)

If any fails, fix it if it is in scope for this milestone; otherwise record it under "What remains incomplete".

## 2. Compare against the gate

Read only the current milestone's section in `internal/PLAN.md` → Milestones and schedule (the `### Mn:` heading and the gate row in the schedule table). For each checklist item decide: done (with evidence), partly done, not done.

## 3. Update the docs

- Tick finished items in `internal/ROADMAP.md`; leave unfinished ones unticked with a short note. Move the "Current" marker only if the gate passed.
- Add a dated entry to `docs/DECISIONS.md` for every choice made during the milestone (format in that file). Proposed changes to PLAN.md go there too, marked "Proposed change to PLAN.md".

- Update `evidence/`: copy in any new results file unchanged, update `evidence/README.md` (command, date, commit, model, what it does not show), then run `npm run evidence:sums`, `npm run verify` and `npm run stats`. Numbers in README.md come only from `npm run stats`; edit `README.template.md`, never `README.md`.
- Before any final benchmark run, `evidence/PROTOCOL-<name>.txt` with the pass rules must already be committed. Check that its commit is older than the run (`git log --format=%cI -- evidence/PROTOCOL-<name>.txt` against `generatedAt`). If it is not, report the run as a working run, not a final one.
- Check that README, JUDGES.md, AI_USAGE.md and SECURITY.md still describe what is built.

## 4. Independent review

- Run the `plan-reviewer` subagent on the milestone's diff (`git diff` since the previous milestone's last commit).
- From M4 onward, also run the `security-reviewer` subagent.
- Fix "fail" items that are in scope; list the rest in the report. Don't argue findings away.

## 5. Skeptical review

Answer the milestone's "Skeptical focus" question from PLAN.md in two or three sentences, with evidence.

## 6. Commit

Commit the doc updates (`git add` the changed files, `git commit -m "Mn gate: ..."`). Never push.

## 7. Check-in report

Produce this report for Samuel to paste back to the planning chat (from PLAN.md → Working with Claude Code → Check-in report, verbatim):

1. What was planned.
2. What was actually completed.
3. What was tested.
4. Test results and evidence (command output, screenshots).
5. What remains incomplete.
6. New discoveries.
7. Changes needed in this doc.
8. Whether the next milestone still makes sense.
9. Overall readiness (one line).
10. The next precise task.

Keep it under one screen. Under item 4 paste real command output (pass/fail counts), never a summary of what "should" pass. Include the plan-reviewer and security-reviewer verdicts under item 3.

Under item 2, every report must state: "evidence/ and docs updated: yes/no", with the last line of `npm run verify`, and for each final benchmark run the commit of its PROTOCOL file. If something was not updated, say what.
