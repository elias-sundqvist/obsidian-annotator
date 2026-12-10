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

function $ink_key(_ink_0) {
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

function $ink_parse(_text_0) {
  return $Bool_pick($$String_eq(_text_0, "orange"), {$: "Orange"}, $$Bool_pick($$String_eq(_text_0, "pink"), {$: "Pink"}, $$Bool_pick($$String_eq(_text_0, "purple"), {$: "Purple"}, $$Bool_pick($$String_eq(_text_0, "blue"), {$: "Blue"}, $$Bool_pick($$String_eq(_text_0, "green"), {$: "Green"}, {$: "Yellow"})))));
}

function $ink_index(_ink_0) {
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

function $ink_at(_n_0) {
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

function $ink_same(_a_0, _b_0) {
  return $Nat_is_eq($$ink_index(_a_0), $$ink_index(_b_0));
}

function $ink_is_color(_pair_0) {
  const _name_0 = _pair_0["key"];
  return $String_eq(_name_0, "color");
}

function $ink_color_pair(_ink_0) {
  return {$: "JsonPair", "key": "color", "value": {$: "JString", "value": $$ink_key(_ink_0)}};
}

function $ink_value_ink(_value_0) {
  if (_value_0.$ === "JString") {
    const _text_0 = _value_0["value"];
    return $ink_parse(_text_0);
  } else {
    return {$: "Yellow"};
  }
}

function $ink_pair_ink(_pair_0) {
  const _value_0 = _pair_0["value"];
  return $ink_value_ink(_value_0);
}

function $ink_choose(_hit_0, _pair_0, _later_0) {
  if (_hit_0) {
    return $ink_pair_ink(_pair_0);
  } else {
    return _later_0;
  }
}

function $ink_get(_members_0) {
  if (_members_0.$ === "Nil") {
    return {$: "Yellow"};
  } else {
    const _pair_0 = _members_0["head"];
    const _rest_0 = _members_0["tail"];
    return $ink_choose($$ink_is_color(_pair_0), _pair_0, $$ink_get(_rest_0));
  }
}

function $ink_place(_hit_0, _pair_0, _ink_0, _rest_0, _updated_0) {
  if (_hit_0) {
    return {$: "Con", "head": $$ink_color_pair(_ink_0), "tail": _rest_0};
  } else {
    return {$: "Con", "head": _pair_0, "tail": _updated_0};
  }
}

function $ink_set(_members_0, _ink_0) {
  if (_members_0.$ === "Nil") {
    return {$: "Con", "head": $$ink_color_pair(_ink_0), "tail": {$: "Nil"}};
  } else {
    const _pair_0 = _members_0["head"];
    const _rest_0 = _members_0["tail"];
    return $ink_place($$ink_is_color(_pair_0), _pair_0, _ink_0, _rest_0, $$ink_set(_rest_0, _ink_0));
  }
}

function $ink_keep(_hit_0, _pair_0, _tail_0) {
  if (_hit_0) {
    return _tail_0;
  } else {
    return {$: "Con", "head": _pair_0, "tail": _tail_0};
  }
}

function $ink_others(_members_0) {
  if (_members_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _pair_0 = _members_0["head"];
    const _rest_0 = _members_0["tail"];
    return $ink_keep($$ink_is_color(_pair_0), _pair_0, $$ink_others(_rest_0));
  }
}

function $ink_normal(_text_0) {
  return $ink_key($$ink_parse(_text_0));
}

function $ink_stored(_members_0) {
  return $ink_key($$ink_get(_members_0));
}

function $ink_recolor(_members_0, _text_0) {
  return $ink_set(_members_0, $$ink_parse(_text_0));
}

function $ink_shortcut_key(_found_0) {
  if (_found_0.$ === "None") {
    return "";
  } else {
    const _ink_0 = _found_0["value"];
    return $ink_key(_ink_0);
  }
}

function $ink_shortcut(_n_0) {
  return $ink_shortcut_key($$ink_at(_n_0));
}

function $length(_entries_0) {
  if (_entries_0.$ === "Nil") {
    return 0;
  } else {
    const _rest_0 = _entries_0["tail"];
    return nat_chk($$length(_rest_0) + 1);
  }
}

function $annotations($0) {
  for (;;) {
    {
      const _entries_0 = $0;
      if (_entries_0.$ === "Nil") {
        return {$: "Nil"};
      } else {
        const _t_0 = _entries_0["head"];
        const _id_0 = _t_0["id"];
        const _section_0 = _t_0["section"];
        const _ink_0 = _t_0["ink"];
        const _t_1 = _t_0["quoted"];
        if (_t_1) {
          const _rest_0 = _entries_0["tail"];
          return {$: "Con", "head": {$: "Entry", "id": _id_0, "section": _section_0, "ink": _ink_0, "quoted": true}, "tail": $$annotations(_rest_0)};
        } else {
          const _rest_1 = _entries_0["tail"];
          $0 = _rest_1;
          continue;
        }
      }
    }
  }
}

function $notes($0) {
  for (;;) {
    {
      const _entries_0 = $0;
      if (_entries_0.$ === "Nil") {
        return {$: "Nil"};
      } else {
        const _t_0 = _entries_0["head"];
        const _id_0 = _t_0["id"];
        const _section_0 = _t_0["section"];
        const _ink_0 = _t_0["ink"];
        const _t_1 = _t_0["quoted"];
        if (_t_1) {
          const _rest_0 = _entries_0["tail"];
          $0 = _rest_0;
          continue;
        } else {
          const _rest_1 = _entries_0["tail"];
          return {$: "Con", "head": {$: "Entry", "id": _id_0, "section": _section_0, "ink": _ink_0, "quoted": false}, "tail": $$notes(_rest_1)};
        }
      }
    }
  }
}

function $has(_filter_0, _ink_0) {
  if (_filter_0.$ === "Nil") {
    return false;
  } else {
    const _head_0 = _filter_0["head"];
    const _rest_0 = _filter_0["tail"];
    const _x_0 = $$ink_same(_head_0, _ink_0);
    const _x_1 = $$has(_rest_0, _ink_0);
    return (_x_0 || _x_1);
  }
}

function $ink_of(_entry_0) {
  const _ink_0 = _entry_0["ink"];
  return _ink_0;
}

function $keep(_hit_0, _entry_0, _tail_0) {
  if (_hit_0) {
    return {$: "Con", "head": _entry_0, "tail": _tail_0};
  } else {
    return _tail_0;
  }
}

function $only(_filter_0, _entries_0) {
  if (_entries_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _entry_0 = _entries_0["head"];
    const _rest_0 = _entries_0["tail"];
    return $keep($$has(_filter_0, $$ink_of(_entry_0)), _entry_0, $$only(_filter_0, _rest_0));
  }
}

function $visible(_filter_0, _entries_0) {
  if (_filter_0.$ === "Nil") {
    return _entries_0;
  } else {
    const _head_0 = _filter_0["head"];
    const _rest_0 = _filter_0["tail"];
    return $only({$: "Con", "head": _head_0, "tail": _rest_0}, _entries_0);
  }
}

function $all_have(_filter_0, _entries_0) {
  if (_entries_0.$ === "Nil") {
    return true;
  } else {
    const _entry_0 = _entries_0["head"];
    const _rest_0 = _entries_0["tail"];
    return $Bool_and($$has(_filter_0, $$ink_of(_entry_0)), $$all_have(_filter_0, _rest_0));
  }
}

function $lead(_changed_0, _section_0, _card_0, _tail_0) {
  if (_changed_0) {
    return {$: "Con", "head": {$: "Header", "section": _section_0}, "tail": {$: "Con", "head": _card_0, "tail": _tail_0}};
  } else {
    return {$: "Con", "head": _card_0, "tail": _tail_0};
  }
}

function $rows_from(_entries_0, _previous_0, _first_0) {
  if (_entries_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _entries_0["head"];
    const _id_0 = _t_0["id"];
    const _section_0 = _t_0["section"];
    const _rest_0 = _entries_0["tail"];
    const _x_0 = $$Bool_not($$String_eq(_section_0, _previous_0));
    return $lead((_first_0 || _x_0), _section_0, {$: "Card", "id": _id_0}, $$rows_from(_rest_0, _section_0, false));
  }
}

function $rows(_entries_0) {
  return $rows_from(_entries_0, "", true);
}

function $cards($0) {
  for (;;) {
    {
      const _rows_0 = $0;
      if (_rows_0.$ === "Nil") {
        return {$: "Nil"};
      } else {
        const _t_0 = _rows_0["head"];
        if (_t_0.$ === "Header") {
          const _rest_0 = _rows_0["tail"];
          $0 = _rest_0;
          continue;
        } else {
          const _id_0 = _t_0["id"];
          const _rest_1 = _rows_0["tail"];
          return {$: "Con", "head": _id_0, "tail": $$cards(_rest_1)};
        }
      }
    }
  }
}

function $ids(_entries_0) {
  if (_entries_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _entries_0["head"];
    const _id_0 = _t_0["id"];
    const _rest_0 = _entries_0["tail"];
    return {$: "Con", "head": _id_0, "tail": $$ids(_rest_0)};
  }
}

function $opens_with_header(_rows_0) {
  if (_rows_0.$ === "Con") {
    const _t_0 = _rows_0["head"];
    if (_t_0.$ === "Header") {
      return true;
    } else {
      return false;
    }
  } else {
    return false;
  }
}

function $entry(_id_0, _section_0, _color_0, _quoted_0) {
  return {$: "Entry", "id": _id_0, "section": _section_0, "ink": $$ink_parse(_color_0), "quoted": _quoted_0};
}

function $filter(_colors_0) {
  if (_colors_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _color_0 = _colors_0["head"];
    const _rest_0 = _colors_0["tail"];
    return {$: "Con", "head": $$ink_parse(_color_0), "tail": $$filter(_rest_0)};
  }
}

function $flat(_entries_0) {
  if (_entries_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _entries_0["head"];
    const _id_0 = _t_0["id"];
    const _rest_0 = _entries_0["tail"];
    return {$: "Con", "head": {$: "Card", "id": _id_0}, "tail": $$flat(_rest_0)};
  }
}

function $listing(_colors_0, _entries_0, _grouped_0) {
  if (_grouped_0) {
    return $rows($$visible($$filter(_colors_0), _entries_0));
  } else {
    return $flat($$visible($$filter(_colors_0), _entries_0));
  }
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

function $Bool_and(_a_0, _b_0) {
  if (!_a_0) {
    return false;
  } else {
    return _b_0;
  }
}

function $Bool_not(_b_0) {
  if (!_b_0) {
    return true;
  } else {
    return false;
  }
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
const $$ink_index = $ink_index;
const $$ink_key = $ink_key;
const $$ink_is_color = $ink_is_color;
const $$ink_get = $ink_get;
const $$ink_color_pair = $ink_color_pair;
const $$ink_set = $ink_set;
const $$ink_others = $ink_others;
const $$ink_parse = $ink_parse;
const $$ink_at = $ink_at;
const $$length = $length;
const $$annotations = $annotations;
const $$notes = $notes;
const $$ink_same = $ink_same;
const $$has = $has;
const $$ink_of = $ink_of;
const $$only = $only;
const $$all_have = $all_have;
const $$Bool_not = $Bool_not;
const $$rows_from = $rows_from;
const $$cards = $cards;
const $$ids = $ids;
const $$filter = $filter;
const $$flat = $flat;
const $$visible = $visible;
const $$String_order = $String_order;export default {
  "ink:key": run_lib((a0) => str_out(run_loop($ink_key(a0))), 1),
  "ink:parse": run_lib((a0) => run_loop($ink_parse(str_in(a0))), 1),
  "ink:index": run_lib((a0) => run_loop($ink_index(a0)), 1),
  "ink:at": run_lib((a0) => run_loop($ink_at(nat_in(a0))), 1),
  "ink:same": run_lib((a0,a1) => run_loop($ink_same(a0,a1)), 2),
  "ink:is_color": run_lib((a0) => run_loop($ink_is_color(a0)), 1),
  "ink:color_pair": run_lib((a0) => run_loop($ink_color_pair(a0)), 1),
  "ink:value_ink": run_lib((a0) => run_loop($ink_value_ink(a0)), 1),
  "ink:pair_ink": run_lib((a0) => run_loop($ink_pair_ink(a0)), 1),
  "ink:choose": run_lib((a0,a1,a2) => run_loop($ink_choose(a0,a1,a2)), 3),
  "ink:get": run_lib((a0) => run_loop($ink_get(a0)), 1),
  "ink:place": run_lib((a0,a1,a2,a3,a4) => run_loop($ink_place(a0,a1,a2,a3,a4)), 5),
  "ink:set": run_lib((a0,a1) => run_loop($ink_set(a0,a1)), 2),
  "ink:keep": run_lib((a0,a1,a2) => run_loop($ink_keep(a0,a1,a2)), 3),
  "ink:others": run_lib((a0) => run_loop($ink_others(a0)), 1),
  "ink:normal": run_lib((a0) => str_out(run_loop($ink_normal(str_in(a0)))), 1),
  "ink:stored": run_lib((a0) => str_out(run_loop($ink_stored(a0))), 1),
  "ink:recolor": run_lib((a0,a1) => run_loop($ink_recolor(a0,str_in(a1))), 2),
  "ink:shortcut_key": run_lib((a0) => str_out(run_loop($ink_shortcut_key(a0))), 1),
  "ink:shortcut": run_lib((a0) => str_out(run_loop($ink_shortcut(nat_in(a0)))), 1),
  "length": run_lib((a0) => run_loop($length(a0)), 1),
  "annotations": run_lib((a0) => run_loop($annotations(a0)), 1),
  "notes": run_lib((a0) => run_loop($notes(a0)), 1),
  "has": run_lib((a0,a1) => run_loop($has(a0,a1)), 2),
  "ink_of": run_lib((a0) => run_loop($ink_of(a0)), 1),
  "keep": run_lib((a0,a1,a2) => run_loop($keep(a0,a1,a2)), 3),
  "only": run_lib((a0,a1) => run_loop($only(a0,a1)), 2),
  "visible": run_lib((a0,a1) => run_loop($visible(a0,a1)), 2),
  "all_have": run_lib((a0,a1) => run_loop($all_have(a0,a1)), 2),
  "lead": run_lib((a0,a1,a2,a3) => run_loop($lead(a0,str_in(a1),a2,a3)), 4),
  "rows_from": run_lib((a0,a1,a2) => run_loop($rows_from(a0,str_in(a1),a2)), 3),
  "rows": run_lib((a0) => run_loop($rows(a0)), 1),
  "cards": run_lib((a0) => run_loop($cards(a0)), 1),
  "ids": run_lib((a0) => run_loop($ids(a0)), 1),
  "opens_with_header": run_lib((a0) => run_loop($opens_with_header(a0)), 1),
  "entry": run_lib((a0,a1,a2,a3) => run_loop($entry(str_in(a0),str_in(a1),str_in(a2),a3)), 4),
  "filter": run_lib((a0) => run_loop($filter(a0)), 1),
  "flat": run_lib((a0) => run_loop($flat(a0)), 1),
  "listing": run_lib((a0,a1,a2) => run_loop($listing(a0,a1,a2)), 3),
};
