function word_to_u32(w) {
  let x = 0;
  for (let i = 0; w.$ === "WCon"; i++) {
    x |= Number(w.head) << i;
    w = w.tail;
  }
  return x >>> 0;
}

function u32_to_word(x) {
  let w = {$: "WNil"};
  for (let i = 31; i >= 0; i--) {
    w = {$: "WCon", head: ((x >>> i) & 1) === 1, tail: w};
  }
  return w;
}

function cmp_new(a, b) {
  return {$: a < b ? "LT" : a === b ? "EQ" : "GT"};
}

function tup_new(a, b) {
  return {$: "Tuple", fst: a, snd: b};
}

function nat_divmod(a, b) {
  return tup_new(b && Math.trunc(a / b), b ? a % b : a);
}

function nat_chk(n) {
  if (n > 281474976710655) {
    throw "bend: a Nat past the largest immediate 2^48-1";
  }
  return n;
}

function nat_in(n) {
  if (!Number.isInteger(n) || n < 0 || n > 2 ** 53) {
    throw "bend: expected a Nat host number: an integer from 0 to 2^53";
  }
  return n;
}

function f32_show(x) {
  let s = "nan";
  for (let p = 1; x === x && p <= 9 && f32_round(s) !== x; p += 1) {
    s = String(Number(x.toExponential(p - 1)));
  }
  return (Object.is(x, -0) ? "-0" : s).replace("Infinity", "inf");
}

function f32_bits(x) {
  return new Uint32Array(new Float32Array([x]).buffer)[0];
}

function f32_from_bits(u) {
  return new Float32Array(new Uint32Array([u]).buffer)[0];
}

function f32_read(s) {
  const re = /^[\t\n\v\f\r ]*[+-]?((\d+(?:\.\d*)?|\.\d+)(e[+-]?\d+)?|inf(inity)?|nan)$/i;
  return re.test(s) ? {$: "Some", value: f32_round(
    s.replace(/inf\w*/i, "Infinity"))} : {$: "None"};
}

const f32_round = function f32_round(s) {
  const d = Number(s);
  const a = Math.abs(d);
  const f = Math.fround(a);
  const g = 2 * a - Math.min(f, 2 ** 128);
  if (g === f || Math.fround(g) !== g || g === Infinity) {
    return Math.sign(d) * f;
  }
  let k = 0;
  while (a * 2 ** k % 1 !== 0) {
    k += 1;
  }
  const [, i, r, e] = /(\d*)\.?(\d*)(?:e([+-]?\d+))?$/i.exec(s);
  const n = Number(e ?? 0) - r.length;
  const x = BigInt(i + r) * 2n ** BigInt(k) * 10n ** BigInt(Math.max(n, 0));
  const y = BigInt(a * 2 ** k) * 10n ** BigInt(Math.max(-n, 0));
  return Math.sign(d) * (x === y || x > y !== g > f ? f : g);
};

const char_new = function char_new(c) {
  return c < 55296 || c >= 57344 && c <= 1114111 ? String.fromCodePoint(c) : String.fromCharCode(56320, c >>> 22, c >>> 11 & 2047, c & 2047);
};

function char_len(s, at = 0) {
  return s[at] === "\uDC00" ? 4 : s.codePointAt(at) > 0xFFFF ? 2 : 1;
}

function char_code(s) {
  return s.length < 4 ? s.codePointAt(0)
    : (s.charCodeAt(1) << 22 | s.charCodeAt(2) << 11 | s.charCodeAt(3)) >>> 0;
}

function string_contains(s, p) {
  // A match starts at a Char, not inside a packed U32 code.
  for (let at = 0; at <= s.length; at += char_len(s, at)) {
    if (s.startsWith(p, at)) {
      return true;
    }
  }
  return false;
}

function str_out(s) {
  return s.replace(/\uDC00[^]{3}/gu, "\uFFFD");
}

function str_in(s) {
  return s.replace(/\p{Cs}/gu, "\uFFFD");
}

// Array
// =====

function array_new(d, v, lgs) {
  if (d > 31 - lgs) {
    throw "bend: an array past the deepest block class 31 (depth + log2 words per cell)";
  }
  return Array(2 ** d).fill(v);
}

function array_node(a, b) {
  if (a.length !== b.length) {
    throw "bend: runtime fail-stop";
  }
  return a.concat(b);
}

function array_rmw(a, i, f) {
  const old = a[i %= a.length];
  a[i] = f(old);
  return tup_new(a, old);
}

// Run
// ===

function run_tail(f, x) {
  return {$: "$JMP", f: f.j?.f === f ? f.j : f, x};
}

function run_clo(j) {
  const f = (x) => run_loop(j(x));
  f.j = j;
  j.f = f;
  return f;
}

function run_loop(r) {
  while (r !== null && typeof r === "object" && r.$ === "$JMP") {
    r = r.f(r.x);
  }
  return r;
}

function run_lib(f, n) {
  return (...a) => a.length < n ? run_lib((...b) => f(...a, ...b), n - a.length)
    : run_loop(f(...a));
}

// Effect
// ======

const $0eff = Object.create(null);
const io_file_append = new Set();

function io_eff(k, run) {
  if (arguments.length > 2) {
    throw new Error("bend: " + k + " takes no need: an effect that waits parks itself");
  }
  if (k in $0eff) {
    throw new Error("bend: two effects register " + k);
  }
  $0eff[k] = run;
}
// Program
// =======

function $space(_state_0) {
  if (_state_0.$ === "TextLine") {
    return {$: "TextLine"};
  } else {
    return {$: "SpaceLine"};
  }
}

function $newline(_state_0) {
  if (_state_0.$ === "TextLine") {
    return {$: "AfterText"};
  } else {
    return {$: "AfterBlank"};
  }
}

function $classify(_char_0) {
  const _x_0 = $$Char_is_eq(_char_0, "\t");
  const _x_1 = $$Char_is_eq(_char_0, "\r");
  const _x_2 = $$Char_is_eq(_char_0, " ");
  const _x_3 = (_x_0 || _x_1);
  return {$: "Tuple", "fst": $$Char_is_eq(_char_0, "\n"), "snd": (_x_2 || _x_3)};
}

function $step_kind(_state_0, _kind_0) {
  const _t_0 = _kind_0["fst"];
  if (_t_0) {
    return $newline(_state_0);
  } else {
    const _t_1 = _kind_0["snd"];
    if (_t_1) {
      return $space(_state_0);
    } else {
      return {$: "TextLine"};
    }
  }
}

function $step(_state_0, _char_0) {
  return $step_kind(_state_0, $$classify(_char_0));
}

function $run($0, $1) {
  for (;;) {
    {
      const _source_0 = $0;
      const _state_0 = $1;
      if (_source_0 === "") {
        return _state_0;
      } else {
        const _char_0 = _source_0.slice(0, char_len(_source_0));
        const _rest_0 = _source_0.slice(char_len(_source_0));
        $0 = _rest_0;
        $1 = $$step(_state_0, _char_0);
        continue;
      }
    }
  }
}

function $suffix(_state_0) {
  if (_state_0.$ === "EmptySource") {
    return "";
  } else if (_state_0.$ === "AfterBlank") {
    return "";
  } else if (_state_0.$ === "TextLine") {
    return "\n\n";
  } else {
    return "\n";
  }
}

function $normalize(_source_0) {
  const _x_0 = $$suffix($$run(_source_0, {$: "EmptySource"}));
  return (_source_0 + _x_0);
}

function $Char_is_eq(_a_0, _b_0) {
  const _x_0 = char_code(_a_0);
  const _y_0 = char_code(_b_0);
  return (_x_0 === _y_0);
}

const $$Char_is_eq = $Char_is_eq;
const $$classify = $classify;
const $$step = $step;
const $$run = $run;
const $$suffix = $suffix;export default {
  "space": run_lib((a0) => run_loop($space(a0)), 1),
  "newline": run_lib((a0) => run_loop($newline(a0)), 1),
  "classify": run_lib((a0) => run_loop($classify(str_in(a0))), 1),
  "step_kind": run_lib((a0,a1) => run_loop($step_kind(a0,a1)), 2),
  "step": run_lib((a0,a1) => run_loop($step(a0,str_in(a1))), 2),
  "run": run_lib((a0,a1) => run_loop($run(str_in(a0),a1)), 2),
  "suffix": run_lib((a0) => str_out(run_loop($suffix(a0))), 1),
  "normalize": run_lib((a0) => str_out(run_loop($normalize(str_in(a0)))), 1),
};
