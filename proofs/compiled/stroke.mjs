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

function $held(_wide_0, _tall_0, _point_0) {
  const _x_0 = _point_0["x"];
  const _y_0 = _point_0["y"];
  const _at_0 = _point_0["at"];
  return {$: "Point", "x": (_x_0 < _wide_0 ? _x_0 : _wide_0), "y": (_y_0 < _tall_0 ? _y_0 : _tall_0), "at": _at_0};
}

function $on_page(_wide_0, _tall_0, _point_0) {
  const _x_0 = _point_0["x"];
  const _y_0 = _point_0["y"];
  return $Bool_and($$Nat_is_ge(_wide_0, _x_0), $$Nat_is_ge(_tall_0, _y_0));
}

function $gap(_a_0, _b_0) {
  const _x_0 = (_a_0 < _b_0 ? 0 : _a_0 - _b_0);
  const _x_1 = (_b_0 < _a_0 ? 0 : _b_0 - _a_0);
  return nat_chk(_x_0 + _x_1);
}

function $apart(_a_0, _b_0) {
  const _ax_0 = _a_0["x"];
  const _ay_0 = _a_0["y"];
  const _bx_0 = _b_0["x"];
  const _by_0 = _b_0["y"];
  const _x_0 = $$gap(_ax_0, _bx_0);
  const _x_1 = $$gap(_ay_0, _by_0);
  return nat_chk(_x_0 + _x_1);
}

function $same(_a_0, _b_0) {
  const _ax_0 = _a_0["x"];
  const _ay_0 = _a_0["y"];
  const _bx_0 = _b_0["x"];
  const _by_0 = _b_0["y"];
  return $Bool_and($$Nat_is_eq(_ax_0, _bx_0), $$Nat_is_eq(_ay_0, _by_0));
}

function $keep(_hit_0, _point_0, _tail_0) {
  if (_hit_0) {
    return {$: "Con", "head": _point_0, "tail": _tail_0};
  } else {
    return _tail_0;
  }
}

function $choose(_far_0, _point_0, _last_0) {
  if (_far_0) {
    return _point_0;
  } else {
    return _last_0;
  }
}

function $thin_from(_least_0, _rest_0, _last_0) {
  if (_rest_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _point_0 = _rest_0["head"];
    const _t_0 = _rest_0["tail"];
    if (_t_0.$ === "Nil") {
      return $keep($$Bool_not($$same(_last_0, _point_0)), _point_0, {$: "Nil"});
    } else {
      const _next_0 = _t_0["head"];
      const _more_0 = _t_0["tail"];
      const _far_0 = $$Nat_is_ge($$apart(_last_0, _point_0), _least_0);
      return $keep(_far_0, _point_0, $$thin_from(_least_0, {$: "Con", "head": _next_0, "tail": _more_0}, $$choose(_far_0, _point_0, _last_0)));
    }
  }
}

function $thin(_least_0, _points_0) {
  if (_points_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _point_0 = _points_0["head"];
    const _rest_0 = _points_0["tail"];
    return {$: "Con", "head": _point_0, "tail": $$thin_from(_least_0, _rest_0, _point_0)};
  }
}

function $thin_go($0, $1, $2, $3) {
  for (;;) {
    {
      const _least_0 = $0;
      const _rest_0 = $1;
      const _last_0 = $2;
      const _kept_0 = $3;
      if (_rest_0.$ === "Nil") {
        return _kept_0;
      } else {
        const _point_0 = _rest_0["head"];
        const _t_0 = _rest_0["tail"];
        if (_t_0.$ === "Nil") {
          return $keep($$Bool_not($$same(_last_0, _point_0)), _point_0, _kept_0);
        } else {
          const _next_0 = _t_0["head"];
          const _more_0 = _t_0["tail"];
          const _far_0 = $$Nat_is_ge($$apart(_last_0, _point_0), _least_0);
          $0 = _least_0;
          $1 = {$: "Con", "head": _next_0, "tail": _more_0};
          $2 = $$choose(_far_0, _point_0, _last_0);
          $3 = $$keep(_far_0, _point_0, _kept_0);
          continue;
        }
      }
    }
  }
}

function $thin_fast(_least_0, _points_0) {
  if (_points_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _point_0 = _points_0["head"];
    const _rest_0 = _points_0["tail"];
    return $List_reverse($$thin_go(_least_0, _rest_0, _point_0, {$: "Con", "head": _point_0, "tail": {$: "Nil"}}));
  }
}

function $equal(_a_0, _b_0) {
  const _ax_0 = _a_0["x"];
  const _ay_0 = _a_0["y"];
  const _aat_0 = _a_0["at"];
  const _bx_0 = _b_0["x"];
  const _by_0 = _b_0["y"];
  const _bat_0 = _b_0["at"];
  return $Bool_and($$Nat_is_eq(_ax_0, _bx_0), $$Bool_and($$Nat_is_eq(_ay_0, _by_0), $$Nat_is_eq(_aat_0, _bat_0)));
}

function $left_out(_whole_0, _part_0) {
  if (_whole_0.$ === "Nil") {
    if (_part_0.$ === "Nil") {
      return true;
    } else {
      return false;
    }
  } else {
    const _other_0 = _whole_0["head"];
    const _others_0 = _whole_0["tail"];
    if (_part_0.$ === "Nil") {
      return true;
    } else {
      const _point_1 = _part_0["head"];
      const _rest_1 = _part_0["tail"];
      const _x_0 = $$Bool_and($$equal(_point_1, _other_0), $$left_out(_others_0, _rest_1));
      const _x_1 = $$left_out(_others_0, {$: "Con", "head": _point_1, "tail": _rest_1});
      return (_x_0 || _x_1);
    }
  }
}

function $last($0, $1) {
  for (;;) {
    {
      const _rest_0 = $0;
      const _first_0 = $1;
      if (_rest_0.$ === "Nil") {
        return _first_0;
      } else {
        const _point_0 = _rest_0["head"];
        const _more_0 = _rest_0["tail"];
        $0 = _more_0;
        $1 = _point_0;
        continue;
      }
    }
  }
}

function $start(_points_0, _other_0) {
  if (_points_0.$ === "Nil") {
    return _other_0;
  } else {
    const _point_0 = _points_0["head"];
    return _point_0;
  }
}

function $end(_points_0, _other_0) {
  if (_points_0.$ === "Nil") {
    return _other_0;
  } else {
    const _point_0 = _points_0["head"];
    const _rest_0 = _points_0["tail"];
    return $last(_rest_0, _point_0);
  }
}

function $around(_point_0) {
  const _x_0 = _point_0["x"];
  const _y_0 = _point_0["y"];
  return {$: "Box", "left": _x_0, "top": _y_0, "right": _x_0, "bottom": _y_0};
}

function $widen(_box_0, _point_0) {
  const _left_0 = _box_0["left"];
  const _top_0 = _box_0["top"];
  const _right_0 = _box_0["right"];
  const _bottom_0 = _box_0["bottom"];
  const _x_0 = _point_0["x"];
  const _y_0 = _point_0["y"];
  return {$: "Box", "left": (_left_0 < _x_0 ? _left_0 : _x_0), "top": (_top_0 < _y_0 ? _top_0 : _y_0), "right": (_right_0 > _x_0 ? _right_0 : _x_0), "bottom": (_bottom_0 > _y_0 ? _bottom_0 : _y_0)};
}

function $box_from($0, $1) {
  for (;;) {
    {
      const _rest_0 = $0;
      const _box_0 = $1;
      if (_rest_0.$ === "Nil") {
        return _box_0;
      } else {
        const _point_0 = _rest_0["head"];
        const _more_0 = _rest_0["tail"];
        $0 = _more_0;
        $1 = $$widen(_box_0, _point_0);
        continue;
      }
    }
  }
}

function $box(_first_0, _rest_0) {
  return $box_from(_rest_0, $$around(_first_0));
}

function $holds(_box_0, _point_0) {
  const _left_0 = _box_0["left"];
  const _top_0 = _box_0["top"];
  const _right_0 = _box_0["right"];
  const _bottom_0 = _box_0["bottom"];
  const _x_0 = _point_0["x"];
  const _y_0 = _point_0["y"];
  return $Bool_and($$Bool_and($$Nat_is_ge(_x_0, _left_0), $$Nat_is_ge(_right_0, _x_0)), $$Bool_and($$Nat_is_ge(_y_0, _top_0), $$Nat_is_ge(_bottom_0, _y_0)));
}

function $holds_all(_box_0, _points_0) {
  if (_points_0.$ === "Nil") {
    return true;
  } else {
    const _point_0 = _points_0["head"];
    const _more_0 = _points_0["tail"];
    return $Bool_and($$holds(_box_0, _point_0), $$holds_all(_box_0, _more_0));
  }
}

function $Bool_and(_a_0, _b_0) {
  if (!_a_0) {
    return false;
  } else {
    return _b_0;
  }
}

function $Nat_is_ge(_a_0, _b_0) {
  return $Cmp_is_ge(cmp_new(_a_0, _b_0));
}

function $Nat_is_eq(_a_0, _b_0) {
  return $Cmp_is_eq(cmp_new(_a_0, _b_0));
}

function $Bool_not(_b_0) {
  if (!_b_0) {
    return true;
  } else {
    return false;
  }
}

function $List_reverse(_xs_0) {
  return $List_reverse_go(_xs_0, {$: "Nil"});
}

function $Cmp_is_ge(_c_0) {
  if (_c_0.$ === "LT") {
    return false;
  } else {
    return true;
  }
}

function $Cmp_is_eq(_c_0) {
  if (_c_0.$ === "EQ") {
    return true;
  } else {
    return false;
  }
}

function $List_reverse_go($0, $1) {
  for (;;) {
    {
      const _xs_0 = $0;
      const _acc_0 = $1;
      if (_xs_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _h_0 = _xs_0["head"];
        const _t_0 = _xs_0["tail"];
        $0 = _t_0;
        $1 = {$: "Con", "head": _h_0, "tail": _acc_0};
        continue;
      }
    }
  }
}

const $$Nat_is_ge = $Nat_is_ge;
const $$gap = $gap;
const $$Nat_is_eq = $Nat_is_eq;
const $$same = $same;
const $$Bool_not = $Bool_not;
const $$apart = $apart;
const $$choose = $choose;
const $$thin_from = $thin_from;
const $$keep = $keep;
const $$thin_go = $thin_go;
const $$Bool_and = $Bool_and;
const $$equal = $equal;
const $$left_out = $left_out;
const $$widen = $widen;
const $$around = $around;
const $$holds = $holds;
const $$holds_all = $holds_all;export default {
  "held": run_lib((a0,a1,a2) => run_loop($held(nat_in(a0),nat_in(a1),a2)), 3),
  "on_page": run_lib((a0,a1,a2) => run_loop($on_page(nat_in(a0),nat_in(a1),a2)), 3),
  "gap": run_lib((a0,a1) => run_loop($gap(nat_in(a0),nat_in(a1))), 2),
  "apart": run_lib((a0,a1) => run_loop($apart(a0,a1)), 2),
  "same": run_lib((a0,a1) => run_loop($same(a0,a1)), 2),
  "keep": run_lib((a0,a1,a2) => run_loop($keep(a0,a1,a2)), 3),
  "choose": run_lib((a0,a1,a2) => run_loop($choose(a0,a1,a2)), 3),
  "thin_from": run_lib((a0,a1,a2) => run_loop($thin_from(nat_in(a0),a1,a2)), 3),
  "thin": run_lib((a0,a1) => run_loop($thin(nat_in(a0),a1)), 2),
  "thin_go": run_lib((a0,a1,a2,a3) => run_loop($thin_go(nat_in(a0),a1,a2,a3)), 4),
  "thin_fast": run_lib((a0,a1) => run_loop($thin_fast(nat_in(a0),a1)), 2),
  "equal": run_lib((a0,a1) => run_loop($equal(a0,a1)), 2),
  "left_out": run_lib((a0,a1) => run_loop($left_out(a0,a1)), 2),
  "last": run_lib((a0,a1) => run_loop($last(a0,a1)), 2),
  "start": run_lib((a0,a1) => run_loop($start(a0,a1)), 2),
  "end": run_lib((a0,a1) => run_loop($end(a0,a1)), 2),
  "around": run_lib((a0) => run_loop($around(a0)), 1),
  "widen": run_lib((a0,a1) => run_loop($widen(a0,a1)), 2),
  "box_from": run_lib((a0,a1) => run_loop($box_from(a0,a1)), 2),
  "box": run_lib((a0,a1) => run_loop($box(a0,a1)), 2),
  "holds": run_lib((a0,a1) => run_loop($holds(a0,a1)), 2),
  "holds_all": run_lib((a0,a1) => run_loop($holds_all(a0,a1)), 2),
};
