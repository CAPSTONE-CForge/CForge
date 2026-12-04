// Phase 6 completion §9 (NFR-REL-08, PHASE6_BUG_FIXES.md B6-19): printf conversions the interpreter already accepted, pinned
// to the output of GCC 13.2.0 (MSYS2 UCRT64) for the same program (scripts/gcc-programs/04_printf_formats.c).
import { describe, expect, it } from 'vitest'
import { cExp, cGeneral, runC } from '../src/engine/c/interpreter'

const out = (body: string) => {
  const r = runC(`#include <stdio.h>\nint main(void) {\n${body}\n    return 0;\n}\n`, { record: false })
  expect(r.compileErrors).toEqual([])
  expect(r.runtimeError).toBeFalsy()
  return r.output
}

describe('B6-19 printf agrees with GCC', () => {
  it('the + and space flags, and zero padding after the sign', () => {
    expect(out('printf("[%5d][%-5d][%05d][%+d][% d]\\n", 42, 42, 42, 42, 42);')).toBe('[   42][42   ][00042][+42][ 42]\n')
    expect(out('printf("[%05d][%+d][%5d]\\n", -42, -42, -42);')).toBe('[-0042][-42][  -42]\n')
    expect(out('printf("[%+.1f][%08.2f]\\n", 2.25, -3.5);')).toBe('[+2.3][-0003.50]\n')
  })
  it('%e has a two-digit exponent', () => {
    expect(out('printf("[%e][%.2e][%e]\\n", 12345.678, 0.000123, -5.0);')).toBe('[1.234568e+04][1.23e-04][-5.000000e+00]\n')
  })
  it('%g switches to exponent form outside its precision and drops trailing zeros', () => {
    expect(out('printf("[%g][%g][%g][%g]\\n", 100000.0, 1000000.0, 0.0001, 0.00001);')).toBe('[100000][1e+06][0.0001][1e-05]\n')
    expect(out('printf("[%g][%g][%.3g]\\n", 3.5, 1234567.0, 3.14159);')).toBe('[3.5][1.23457e+06][3.14]\n')
    expect([cGeneral(0, 6), cGeneral(2.5, 0), cGeneral(-0.000012345, 3), cExp(1e100, 1)]).toEqual(['0', '3', '-1.23e-05', '1.0e+100'])
  })
  it('%u shows the unsigned value of a negative 32-bit int', () => {
    expect(out('unsigned int u = 3000000000u;\n    printf("%u %u %d\\n", u, (unsigned)-1, -1);')).toBe('3000000000 4294967295 -1\n')
  })
  it('conversions that already agreed are unchanged', () => {
    expect(out('printf("[%8.3f][%-8.2f][%x][%X][%.3s][%c]\\n", 3.14159, 2.5, 255, 255, "hello", 65);')).toBe('[   3.142][2.50    ][ff][FF][hel][A]\n')
  })
})
