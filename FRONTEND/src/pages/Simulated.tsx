import { useApp } from '../state/store'
import { Card } from '../components/primitives'

/** In-app "What is simulated" disclosure (kept in sync with docs/SIMULATED_FEATURES.md). */
export function SimulatedDisclosure() {
  const mode = useApp((s) => s.mode)
  const total = useApp((s) => s.content?.totalActivities ?? 0)
  return (
    <Card title="What is simulated" sub="CForge never claims a feature is complete because its screen exists.">
      <ul className="list-disc space-y-1.5 pl-5 text-sm" data-testid="simulated-disclosure">
        <li><b>C execution — real, teaching subset.</b> Programs are parsed and run by CForge’s own in-browser interpreter (functions, recursion, pointers, arrays, strings, structs, const, function pointers, malloc/calloc/realloc/free, printf, and scanf/getchar reading a test’s prepared input — there is no interactive keyboard). Memory addresses are simulated. It is not GCC: enum, union, goto, function-like macros, variable-length arrays and files are not supported, and undefined behaviour is reported as an error instead of running. Type errors are found while the program runs, so only executed paths are checked.</li>
        <li><b>AI tutor — {mode === 'mock' ? 'rule-based (demo mode)' : 'provided by the backend'}.</b> {mode === 'mock' ? 'Hints and answers are produced by rules from your code, the diagnostics and the execution steps. No generative AI model is connected.' : 'Text written by a language model is marked “AI-generated” and can be wrong.'} Voiceover uses the browser’s text-to-speech.</li>
        <li><b>Backend and database — {mode === 'mock' ? 'not connected yet' : 'connected'}.</b> {mode === 'mock' ? 'Accounts, progress, grading and the tutor run in this browser and are stored locally until the team’s Spring Boot API is connected. The demo login is not secure, and in demo mode the reference solutions are part of the downloaded app, so a determined student could find them. Where grading runs in API mode is still being agreed with the backend team.' : 'Where grading runs is decided by the backend team (see the API contract).'}</li>
        <li><b>Thresholds — provisional, the same for everyone.</b> The adaptive thresholds are fixed values that students cannot change, subject to research and instructor validation.</li>
        <li><b>Independent or guided.</b> A try is independent only without hints, tutor questions, narration (voice-over or read aloud) and concept references, as the project proposal defines it. On prediction tasks, opening the visualizer early also makes it guided; on writing and fixing tasks the visualizer is allowed.</li>
        <li><b>Verification.</b> Demonstrated Competency needs two activities you had not seen, at least one Hard, completed without any help within three submissions each, as the project proposal defines it. The numbers are provisional.</li>
        <li><b>Fading guidance and remediation limits.</b> After a success that needed a level 2 or 3 hint, the next activity allows one hint level fewer; after too much help, a playground experiment is suggested and only Level 1 hints are open. Reinforcement works in cycles: a short round of activities (hints are fine), then one check on an activity you have not seen, without help. After two failed checks, CForge suggests talking with your instructor and reopens your challenge. The round sizes are still to be confirmed by the team.</li>
        <li><b>Integrated challenges — written for this prototype.</b> Fifteen challenges (IC-1 to IC-5) combine skills from different modules. They open when the skills they need are at Applying Independently, never change a competency status, and still need instructor review.</li>
        <li><b>Evidence records — misconception rules provisional.</b> Response time is measured by the browser while the activity is visible. The misconception states (suspected, probable, supported, resolved) follow rules the team proposed, still to be confirmed; they never change a competency status.</li>
        <li><b>Content — needs instructor review.</b> The {total} activities and skill-check items were written for this prototype; sub-skill tags are inferred by rules and per-activity hints are generated from each activity’s main sub-skill. None of it has been validated by instructors yet.</li>
      </ul>
    </Card>
  )
}
