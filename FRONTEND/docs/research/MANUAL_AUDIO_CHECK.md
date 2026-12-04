# Manual voice-over audio check (Functions, Pointers, Parameter Passing)

**Status: PENDING MANUAL VALIDATION.** The automated tests (e2e `voiceover.spec`, unit `speech`) use an instrumented
speech engine. They prove the order, the pausing and the step locking, but **not** that a real voice is heard or how
well it is timed. Simulated speech-engine tests are not reported as audio verification. This check is done by a person
listening on a real computer. Record the results in §5.

## 1. Setup
- **Computer:** Windows 10/11, with speakers or headphones and system volume up.
- **Browser:** Chrome or Edge, current version. Note the version (Settings → About).
- **App:** CForge started normally (`Start-CForge.ps1`, then `Start-Frontend.ps1`). Sign in with a test account, not a
  research participant's.
- **Voice:** the browser's built-in voice is used (FR-VO-04). Note the voice name shown in the app's voice-over
  settings, if any, or "default".
- **For the timing measure (§3):** screen recording with system audio. On Windows, the Xbox Game Bar does this
  (Win + Alt + R to start and stop; files go to Videos\Captures). You also need a video player that can step frame by
  frame, such as VLC (the E key).

## 2. Listening checks, per module
For each activity:
1. open it;
2. press **Run**: nothing should be spoken;
3. press **Play** in the visualizer and listen to at least five steps;
4. tick each row in §5.

| Module | Activity | What to listen and look for |
|---|---|---|
| Functions | 1.3-E1 "Jump In, Come Back" | The call and the return are explained (why control jumps and comes back), not just the code read aloud. The step advances only after the sentence ends. |
| Functions | 1.6-E1 "Factorial Frames" | Each recursive call and return is narrated in step with the frames appearing and disappearing. |
| Pointers | 3.1-E2 "Moving the Arrow" | The narration says what the pointer points to, as the arrow moves. |
| Pointers | 3.3-E1 "Heap Block Life Cycle" | malloc, use and free are explained as the heap block appears and is released. |
| Pointers | 3.5-E1 "Where Does It Crash?" | At the fault, the narration explains the error; the written explanation stays on screen. |
| Parameter Passing | 2.1-E2 "Same Names, Separate Copies" | The narration makes clear that the parameter is a copy. |
| Parameter Passing | 2.2-E3 "A Real Swap" | Writing through the pointer parameters is explained as the caller's variables change. |
| Parameter Passing | 2.1-M3 "Swap That Does Not Swap" (Medium) | Medium narration: one or two short sentences per step. |

**In every activity, also check:**
- **Pause and Play:** pause mid-sentence, then press Play. Speech resumes in the same step, either continuing the
  sentence or repeating it from its last word, and the visual does not move on early.
- **Stop or leaving the page:** speech stops at once, with nothing left speaking in the background.
- **One activity, failure handling:** mute the voice output device, or disconnect the headphones while playing, and
  note what happens.
  - The design says that a speech failure stops on the step, shows a notice, keeps the text, and lets Play retry.
  - Some browsers report no error when the device is only muted. Then nothing visible happens, which is acceptable.
    Note it.
- **Content:** note any sentence that only reads the code aloud instead of explaining it, any mispronunciation that
  changes the meaning (for example `*p`, `&x`, `->`), and any step left without narration.

## 3. Timing measure for NFR-PERF-05 (audio-visual synchronization)
- **Target:** NFR-PERF-05 asks for at least 95% of voice-over segments within 500 ms of their visual event, with no
  overlap. This is a provisional technical criterion; this check does not change it.
- **Procedure:**
  1. Start a screen recording with system audio.
  2. Play 20 consecutive steps of 1.6-E1 and 20 of 2.2-E3.
  3. Stop the recording.
  4. In the video player, step frame by frame. For each step, note the time the highlight or marker moves to the new
     line (visual event) and the time the voice starts that step's sentence (audio onset). At 30 frames per second,
     one frame is about 33 ms.
  5. For each step, compute `onset − visual`. Count the steps within 500 ms, and any step where two sentences overlap.
- **Result:** pass if at least 38 of the 40 steps are within 500 ms and no overlap occurs. Otherwise record the values;
  do not adjust the threshold.

## 4. What this check does not establish
- It does not show that the narration improves learning. That is a research question.
- One computer, browser and voice do not cover every student's device. Name what was tested.

## 5. Results (filled in by the tester)

| Item | Browser / version | Voice | Result | Notes |
|---|---|---|---|---|
| 1.3-E1 | | | pending manual validation | |
| 1.6-E1 | | | pending manual validation | |
| 3.1-E2 | | | pending manual validation | |
| 3.3-E1 | | | pending manual validation | |
| 3.5-E1 | | | pending manual validation | |
| 2.1-E2 | | | pending manual validation | |
| 2.2-E3 | | | pending manual validation | |
| 2.1-M3 (Medium) | | | pending manual validation | |
| Pause / resume | | | pending manual validation | |
| Failure handling | | | pending manual validation | |
| NFR-PERF-05 timing (n of 40 within 500 ms; overlaps) | | | pending manual validation | |
