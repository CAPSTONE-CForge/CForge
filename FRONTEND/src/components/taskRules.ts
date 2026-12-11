// The rules the server repeats in every activity of a kind (content/dsl.ts, content/catalog.ts). The task panel puts them in
// its collapsed "Rules" section. Matched by their exact text: a line that is not listed here stays visible.
export const GENERAL_RULES: ReadonlySet<string> = new Set([
  'Do not write main() — the tests call your function from their own main().',
  'Run your code with the sample test before submitting.',
  'Some test cases are hidden. Your function must work for any valid input, not only the sample.',
  'Keep the given code that is marked “given”.',
  'The program reads its values from standard input; it must work for every input, not only the sample.',
  'The program’s output must match the expected output exactly.',
  'Read the program without running it.',
  'Type the exact output you expect, line by line.',
  'Then run the visualizer to check your prediction.',
  'Type the value of each box just before main returns.',
  'The visualizer opens after you check, so you can confirm your prediction.',
  'Arrange the pieces in order; some pieces are not needed.',
  'No code is run — the construction itself is checked.',
  'A Level 1 hint only (it makes the try guided); no voiceover, tutor questions or concept references while you work.',
  'Some tests are hidden: only their result and the sub-skill they check are shown.',
])

/** `printf("%d\n", area(6, 3));` is shown as `area(6, 3)`: the sample line says what it prints. Other calls stay whole. */
export const shortCall = (call: string) => /^printf\("[^"]*",\s*(\w+\(.*\))\);$/.exec(call.trim())?.[1] ?? call.trim()
