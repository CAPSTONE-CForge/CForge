// Types and AST for the CForge C-subset interpreter.
// This is an educational interpreter, not a full C compiler. See README "Supported C subset".

export type Prim = 'int' | 'char' | 'double' | 'float' | 'long' | 'void' | 'bool'
export type CType =
  | { k: Prim; c?: boolean }
  | { k: 'ptr'; to: CType; c?: boolean }
  | { k: 'arr'; of: CType; n: number; c?: boolean }
  | { k: 'struct'; name: string; c?: boolean }
  | { k: 'fn'; ret: CType; params: CType[]; c?: boolean }

export type Expr = { line: number } & (
  | { k: 'num'; v: number; f: boolean }
  | { k: 'chr'; v: number }
  | { k: 'str'; v: string }
  | { k: 'id'; name: string }
  | { k: 'null' }
  | { k: 'bin'; op: string; l: Expr; r: Expr }
  | { k: 'assign'; op: string; l: Expr; r: Expr }
  | { k: 'un'; op: string; e: Expr }
  | { k: 'tern'; c: Expr; a: Expr; b: Expr }
  | { k: 'call'; f: Expr; args: Expr[] }
  | { k: 'idx'; a: Expr; i: Expr }
  | { k: 'mem'; e: Expr; name: string; arrow: boolean }
  | { k: 'cast'; t: CType; e: Expr }
  | { k: 'sizeofT'; t: CType }
  | { k: 'sizeofE'; e: Expr }
  | { k: 'comma'; l: Expr; r: Expr }
  | { k: 'init'; items: { field?: string; e: Expr }[] }
)

export type DeclItem = { name: string; t: CType; init?: Expr; line: number; isStatic: boolean }

export type Stmt = { line: number } & (
  | { k: 'block'; body: Stmt[]; endLine: number }
  | { k: 'decl'; items: DeclItem[] }
  | { k: 'expr'; e: Expr }
  | { k: 'if'; c: Expr; a: Stmt; b?: Stmt }
  | { k: 'while'; c: Expr; body: Stmt }
  | { k: 'dowhile'; c: Expr; body: Stmt }
  | { k: 'for'; init?: Stmt; c?: Expr; step?: Expr; body: Stmt }
  | { k: 'ret'; e?: Expr }
  | { k: 'break' }
  | { k: 'cont' }
  | { k: 'switch'; e: Expr; body: Stmt }
  | { k: 'case'; v: Expr }
  | { k: 'default' }
  | { k: 'empty' }
)

export type Param = { name?: string; t: CType }
export type FuncDecl = {
  name: string
  ret: CType
  params: Param[]
  body?: Stmt & { k: 'block' }
  line: number
  firstPos: number // token index of first declaration (prototype or definition)
}

export type Diag = {
  code: string
  msg: string
  line: number
  severity: 'error' | 'warning' | 'runtime'
}

export const T = {
  int: { k: 'int' } as CType,
  char: { k: 'char' } as CType,
  double: { k: 'double' } as CType,
  long: { k: 'long' } as CType,
  void: { k: 'void' } as CType,
  bool: { k: 'bool' } as CType,
}

export function isArith(t: CType) {
  return t.k === 'int' || t.k === 'char' || t.k === 'double' || t.k === 'float' || t.k === 'long' || t.k === 'bool'
}
export function isFloatT(t: CType) {
  return t.k === 'double' || t.k === 'float'
}
export function isPtrLike(t: CType) {
  return t.k === 'ptr' || t.k === 'arr'
}

export function typeStr(t: CType, inner = ''): string {
  const cq = t.c ? 'const ' : ''
  switch (t.k) {
    case 'ptr':
      if (t.to.k === 'fn') {
        return `${typeStr(t.to.ret)} (*${inner})(${t.to.params.map((p) => typeStr(p)).join(', ') || 'void'})`
      }
      return typeStr(t.to, `*${t.c ? ' const' : ''}${inner ? ' ' + inner : ''}`)
    case 'arr':
      return typeStr(t.of, `${inner}[${t.n < 0 ? '' : t.n}]`)
    case 'struct':
      return `${cq}struct ${t.name}${inner ? ' ' + inner : ''}`
    case 'fn':
      return `${typeStr(t.ret)} ${inner}(${t.params.map((p) => typeStr(p)).join(', ')})`
    default:
      return `${cq}${t.k === 'bool' ? 'bool' : t.k}${inner ? (inner.startsWith('*') || inner.startsWith('[') ? ' ' : ' ') + inner : ''}`
  }
}
