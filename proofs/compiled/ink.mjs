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

function $key(_ink_0) {
  if (_ink_0.$ === "Yellow") {
    return "yellow";
  } else if (_ink_0.$ === "Orange") {
    return "orange";
  } else if (_ink_0.$ === "Pink") {
    return "pink";
  } else if (_ink_0.$ === "Purple") {
    return "purple";
  } else if (_ink_0.$ === "Blue") {
    return "blue";
  } else {
    return "green";
  }
}

function $parse(_text_0) {
  return $Bool_pick($$String_eq(_text_0, "orange"), {$: "Orange"}, $$Bool_pick($$String_eq(_text_0, "pink"), {$: "Pink"}, $$Bool_pick($$String_eq(_text_0, "purple"), {$: "Purple"}, $$Bool_pick($$String_eq(_text_0, "blue"), {$: "Blue"}, $$Bool_pick($$String_eq(_text_0, "green"), {$: "Green"}, {$: "Yellow"})))));
}

function $index(_ink_0) {
  if (_ink_0.$ === "Yellow") {
    return 1;
  } else if (_ink_0.$ === "Orange") {
    return 2;
  } else if (_ink_0.$ === "Pink") {
    return 3;
  } else if (_ink_0.$ === "Purple") {
    return 4;
  } else if (_ink_0.$ === "Blue") {
    return 5;
  } else {
    return 6;
  }
}

function $at(_n_0) {
  if (_n_0 == 0) {
    return {$: "None"};
  } else if (_n_0 == 1) {
    return {$: "Some", "value": {$: "Yellow"}};
  } else if (_n_0 == 2) {
    return {$: "Some", "value": {$: "Orange"}};
  } else if (_n_0 == 3) {
    return {$: "Some", "value": {$: "Pink"}};
  } else if (_n_0 == 4) {
    return {$: "Some", "value": {$: "Purple"}};
  } else if (_n_0 == 5) {
    return {$: "Some", "value": {$: "Blue"}};
  } else if (_n_0 == 6) {
    return {$: "Some", "value": {$: "Green"}};
  } else {
    return {$: "None"};
  }
}

function $same(_a_0, _b_0) {
  return $Nat_is_eq($$index(_a_0), $$index(_b_0));
}

function $is_color(_pair_0) {
  const _name_0 = _pair_0["key"];
  return $String_eq(_name_0, "color");
}

function $color_pair(_ink_0) {
  return {$: "JsonPair", "key": "color", "value": {$: "JString", "value": $$key(_ink_0)}};
}

function $value_ink(_value_0) {
  if (_value_0.$ === "JString") {
    const _text_0 = _value_0["value"];
    return $parse(_text_0);
  } else {
    return {$: "Yellow"};
  }
}

function $pair_ink(_pair_0) {
  const _value_0 = _pair_0["value"];
  return $value_ink(_value_0);
}

function $choose(_hit_0, _pair_0, _later_0) {
  if (_hit_0) {
    return $pair_ink(_pair_0);
  } else {
    return _later_0;
  }
}

function $get(_members_0) {
  if (_members_0.$ === "Nil") {
    return {$: "Yellow"};
  } else {
    const _pair_0 = _members_0["head"];
    const _rest_0 = _members_0["tail"];
    return $choose($$is_color(_pair_0), _pair_0, $$get(_rest_0));
  }
}

function $place(_hit_0, _pair_0, _ink_0, _rest_0, _updated_0) {
  if (_hit_0) {
    return {$: "Con", "head": $$color_pair(_ink_0), "tail": _rest_0};
  } else {
    return {$: "Con", "head": _pair_0, "tail": _updated_0};
  }
}

function $set(_members_0, _ink_0) {
  if (_members_0.$ === "Nil") {
    return {$: "Con", "head": $$color_pair(_ink_0), "tail": {$: "Nil"}};
  } else {
    const _pair_0 = _members_0["head"];
    const _rest_0 = _members_0["tail"];
    return $place($$is_color(_pair_0), _pair_0, _ink_0, _rest_0, $$set(_rest_0, _ink_0));
  }
}

function $keep(_hit_0, _pair_0, _tail_0) {
  if (_hit_0) {
    return _tail_0;
  } else {
    return {$: "Con", "head": _pair_0, "tail": _tail_0};
  }
}

function $others(_members_0) {
  if (_members_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _pair_0 = _members_0["head"];
    const _rest_0 = _members_0["tail"];
    return $keep($$is_color(_pair_0), _pair_0, $$others(_rest_0));
  }
}

function $normal(_text_0) {
  return $key($$parse(_text_0));
}

function $stored(_members_0) {
  return $key($$get(_members_0));
}

function $recolor(_members_0, _text_0) {
  return $set(_members_0, $$parse(_text_0));
}

function $shortcut_key(_found_0) {
  if (_found_0.$ === "None") {
    return "";
  } else {
    const _ink_0 = _found_0["value"];
    return $key(_ink_0);
  }
}

function $shortcut(_n_0) {
  return $shortcut_key($$at(_n_0));
}

function $Bool_pick(_c_0, _a_0, _b_0) {
  if (!_c_0) {
    return _b_0;
  } else {
    return _a_0;
  }
}

function $String_eq(_a_0, _b_0) {
  return $Cmp_is_eq($$String_order(_a_0, _b_0));
}

function $Nat_is_eq(_a_0, _b_0) {
  return $Cmp_is_eq(cmp_new(_a_0, _b_0));
}

function $Cmp_is_eq(_c_0) {
  if (_c_0.$ === "EQ") {
    return true;
  } else {
    return false;
  }
}

function $String_order(_a_0, _b_0) {
  return $String_order_go(_a_0, _b_0, {$: "EQ"});
}

function $String_order_go($0, $1, $2) {
  for (;;) {
    {
      const _a_0 = $0;
      const _b_0 = $1;
      const _c_0 = $2;
      if (_a_0 === "") {
        if (_b_0 !== "") {
          if (_c_0.$ === "EQ") {
            return {$: "LT"};
          } else {
            return _c_0;
          }
        } else {
          return _c_0;
        }
      } else {
        const _t_1 = _a_0.slice(0, char_len(_a_0));
        const _x_0 = char_code(_t_1);
        const _t_2 = _a_0.slice(char_len(_a_0));
        if (_b_0 === "") {
          if (_c_0.$ === "EQ") {
            return {$: "GT"};
          } else {
            return _c_0;
          }
        } else {
          const _t_3 = _b_0.slice(0, char_len(_b_0));
          const _y_0 = char_code(_t_3);
          const _t2_0 = _b_0.slice(char_len(_b_0));
          if (_c_0.$ === "EQ") {
            $0 = _t_2;
            $1 = _t2_0;
            $2 = cmp_new(_x_0, _y_0);
            continue;
          } else {
            return _c_0;
          }
        }
      }
    }
  }
}

const $$String_eq = $String_eq;
const $$Bool_pick = $Bool_pick;
const $$index = $index;
const $$key = $key;
const $$is_color = $is_color;
const $$get = $get;
const $$color_pair = $color_pair;
const $$set = $set;
const $$others = $others;
const $$parse = $parse;
const $$at = $at;
const $$String_order = $String_order;export default {
  "key": run_lib((a0) => str_out(run_loop($key(a0))), 1),
  "parse": run_lib((a0) => run_loop($parse(str_in(a0))), 1),
  "index": run_lib((a0) => run_loop($index(a0)), 1),
  "at": run_lib((a0) => run_loop($at(nat_in(a0))), 1),
  "same": run_lib((a0,a1) => run_loop($same(a0,a1)), 2),
  "is_color": run_lib((a0) => run_loop($is_color(a0)), 1),
  "color_pair": run_lib((a0) => run_loop($color_pair(a0)), 1),
  "value_ink": run_lib((a0) => run_loop($value_ink(a0)), 1),
  "pair_ink": run_lib((a0) => run_loop($pair_ink(a0)), 1),
  "choose": run_lib((a0,a1,a2) => run_loop($choose(a0,a1,a2)), 3),
  "get": run_lib((a0) => run_loop($get(a0)), 1),
  "place": run_lib((a0,a1,a2,a3,a4) => run_loop($place(a0,a1,a2,a3,a4)), 5),
  "set": run_lib((a0,a1) => run_loop($set(a0,a1)), 2),
  "keep": run_lib((a0,a1,a2) => run_loop($keep(a0,a1,a2)), 3),
  "others": run_lib((a0) => run_loop($others(a0)), 1),
  "normal": run_lib((a0) => str_out(run_loop($normal(str_in(a0)))), 1),
  "stored": run_lib((a0) => str_out(run_loop($stored(a0))), 1),
  "recolor": run_lib((a0,a1) => run_loop($recolor(a0,str_in(a1))), 2),
  "shortcut_key": run_lib((a0) => str_out(run_loop($shortcut_key(a0))), 1),
  "shortcut": run_lib((a0) => str_out(run_loop($shortcut(nat_in(a0)))), 1),
};
