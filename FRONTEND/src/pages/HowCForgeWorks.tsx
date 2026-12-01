import { useApp } from '../state/store'
import { Card } from '../components/primitives'

/** In-app "How CForge works and its limits" (kept in sync with docs/HOW_CFORGE_WORKS.md). */
export function HowCForgeWorks() {
  const total = useApp((s) => s.content?.totalActivities ?? 0)
  return (
    <Card title="How CForge works and its limits" sub="What each part does, and what it does not do yet.">
      <ul className="list-disc space-y-1.5 pl-5 text-sm" data-testid="how-cforge-works">
        <li><b>Server.</b> Your account, progress and drafts are kept on the CForge server, and your answers are checked there. Your browser keeps only your sign-in and any work typed while the connection is down, until the server has it.</li>
        <li><b>Running your C code — a teaching subset.</b> When you run a program, CForge’s own interpreter runs it in your browser (functions, recursion, pointers, arrays, strings, structs, const, function pointers, malloc/calloc/realloc/free, printf, and scanf/getchar reading a test’s prepared input — there is no interactive keyboard). Memory addresses are chosen by CForge for teaching, not real machine addresses. It is not GCC: enum, union, goto, function-like macros, variable-length arrays and files are not supported, and undefined behaviour is reported as an error instead of running. Type errors are found while the program runs, so only executed paths are checked.</li>
        <li><b>Tutor — labelled by source.</b> Text marked “AI-generated” comes from a language model and can be wrong. Text marked “Rule-based” is written by rules from your code, the compiler messages and the execution steps. Voiceover uses the browser’s text-to-speech.</li>
        <li><b>Thresholds — provisional, the same for everyone.</b> The adaptive thresholds are fixed values that students cannot change, subject to research and instructor validation.</li>
        <li><b>Independent or guided.</b> A try is independent only without hints, tutor questions, narration (voice-over or read aloud) and concept references, as the project proposal defines it. On prediction tasks, opening the visualizer early also makes it guided; on writing and fixing tasks the visualizer is allowed.</li>
        <li><b>Verification.</b> Demonstrated Competency needs two activities you had not seen, at least one Hard, completed without any help within three submissions each, as the project proposal defines it. The numbers are provisional.</li>
        <li><b>Fading guidance and remediation limits.</b> After a success that needed a level 2 or 3 hint, the next activity allows one hint level fewer; after too much help, a playground experiment is suggested and only Level 1 hints are open. Reinforcement works in cycles: a short round of activities (hints are fine), then one check on an activity you have not seen, without help. After two failed checks, CForge suggests talking with your instructor and reopens your challenge. The round sizes are still to be confirmed by the team.</li>
        <li><b>Integrated challenges — still need instructor review.</b> Fifteen challenges (IC-1 to IC-5) combine skills from different modules. They open when the skills they need are at Applying Independently and never change a competency status.</li>
        <li><b>Evidence records — misconception rules provisional.</b> Response time is measured by the browser while the activity is visible. The misconception states (suspected, probable, supported, resolved) follow rules the team proposed, still to be confirmed; they never change a competency status.</li>
        <li><b>Content — needs instructor review.</b> The {total} activities and skill-check items were written for CForge; sub-skill tags are inferred by rules and per-activity hints are generated from each activity’s main sub-skill. None of it has been validated by instructors yet.</li>
      </ul>
    </Card>
  )
}
