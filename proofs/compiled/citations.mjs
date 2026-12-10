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

function $member(_x_0, _xs_0) {
  if (_xs_0.$ === "Nil") {
    return false;
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    const _x_1 = $$Nat_is_eq(_h_0, _x_0);
    const _x_2 = $$member(_x_0, _t_0);
    return (_x_1 || _x_2);
  }
}

function $some(_n_0) {
  if (_n_0 == 0) {
    return false;
  } else {
    return true;
  }
}

function $all_in(_xs_0, _ys_0) {
  if (_xs_0.$ === "Nil") {
    return true;
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    return $Bool_and($$member(_h_0, _ys_0), $$all_in(_t_0, _ys_0));
  }
}

function $fits(_item_0, _key_0) {
  if (_item_0.$ === "ByLabel") {
    const _label_0 = _item_0["label"];
    const _own_0 = _key_0["label"];
    return $Bool_and($$some(_label_0), $$Nat_is_eq(_own_0, _label_0));
  } else if (_item_0.$ === "Bare") {
    const _label_1 = _item_0["label"];
    const _own_1 = _key_0["label"];
    return $Bool_and($$some(_label_1), $$Nat_is_eq(_own_1, _label_1));
  } else {
    const _name_0 = _item_0["first"];
    const _named_0 = _item_0["others"];
    const _year_0 = _item_0["year"];
    const _first_2 = _key_0["first"];
    const _others_2 = _key_0["others"];
    const _years_2 = _key_0["years"];
    return $Bool_and($$some(_name_0), $$Bool_and($$Nat_is_eq(_first_2, _name_0), $$Bool_and($$all_in(_named_0, {$: "Con", "head": _first_2, "tail": _others_2}), $$member(_year_0, _years_2))));
  }
}

function $key_of(_entry_0) {
  const _key_0 = _entry_0["key"];
  return _key_0;
}

function $id_of(_entry_0) {
  const _id_0 = _entry_0["id"];
  return _id_0;
}

function $keep(_hit_0, _entry_0, _tail_0) {
  if (_hit_0) {
    return {$: "Con", "head": _entry_0, "tail": _tail_0};
  } else {
    return _tail_0;
  }
}

function $fitting(_item_0, _entries_0) {
  if (_entries_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _entry_0 = _entries_0["head"];
    const _rest_0 = _entries_0["tail"];
    return $keep($$fits(_item_0, $$key_of(_entry_0)), _entry_0, $$fitting(_item_0, _rest_0));
  }
}

function $rejected(_item_0, _entries_0) {
  if (_entries_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _entry_0 = _entries_0["head"];
    const _rest_0 = _entries_0["tail"];
    return $keep($$Bool_not($$fits(_item_0, $$key_of(_entry_0))), _entry_0, $$rejected(_item_0, _rest_0));
  }
}

function $all_fit(_item_0, _entries_0) {
  if (_entries_0.$ === "Nil") {
    return true;
  } else {
    const _entry_0 = _entries_0["head"];
    const _rest_0 = _entries_0["tail"];
    return $Bool_and($$fits(_item_0, $$key_of(_entry_0)), $$all_fit(_item_0, _rest_0));
  }
}

function $none_fit(_item_0, _entries_0) {
  if (_entries_0.$ === "Nil") {
    return true;
  } else {
    const _entry_0 = _entries_0["head"];
    const _rest_0 = _entries_0["tail"];
    return $Bool_and($$Bool_not($$fits(_item_0, $$key_of(_entry_0))), $$none_fit(_item_0, _rest_0));
  }
}

function $count(_entries_0) {
  if (_entries_0.$ === "Nil") {
    return 0;
  } else {
    const _rest_0 = _entries_0["tail"];
    return nat_chk($$count(_rest_0) + 1);
  }
}

function $found(_hit_0, _entry_0, _later_0) {
  if (_hit_0) {
    return {$: "Some", "value": _entry_0};
  } else {
    return _later_0;
  }
}

function $find(_id_0, _entries_0) {
  if (_entries_0.$ === "Nil") {
    return {$: "None"};
  } else {
    const _entry_0 = _entries_0["head"];
    const _rest_0 = _entries_0["tail"];
    return $found($$Nat_is_eq($$id_of(_entry_0), _id_0), _entry_0, $$find(_id_0, _rest_0));
  }
}

function $one_linked(_same_0, _entry_0, _link_0) {
  if (_same_0) {
    return {$: "Named", "entry": _entry_0};
  } else {
    return {$: "Conflict", "text": _entry_0, "link": _link_0};
  }
}

function $one(_entry_0, _link_0) {
  if (_link_0.$ === "None") {
    return {$: "Named", "entry": _entry_0};
  } else {
    const _k_0 = _link_0["value"];
    return $one_linked($$Nat_is_eq($$id_of(_entry_0), _k_0), _entry_0, _k_0);
  }
}

function $several_found(_landed_0, _entries_0) {
  if (_landed_0.$ === "Some") {
    const _entry_0 = _landed_0["value"];
    return {$: "Named", "entry": _entry_0};
  } else {
    return {$: "Several", "entries": _entries_0};
  }
}

function $several(_entries_0, _link_0, _trusted_0) {
  if (_link_0.$ === "Some") {
    const _k_0 = _link_0["value"];
    if (_trusted_0) {
      return $several_found($$find(_k_0, _entries_0), _entries_0);
    } else {
      return {$: "Several", "entries": _entries_0};
    }
  } else {
    return {$: "Several", "entries": _entries_0};
  }
}

function $plain(_fit_0, _link_0, _trusted_0) {
  if (_fit_0.$ === "Nil") {
    return {$: "NotFound"};
  } else {
    const _entry_0 = _fit_0["head"];
    const _t_0 = _fit_0["tail"];
    if (_t_0.$ === "Nil") {
      return $one(_entry_0, _link_0);
    } else {
      const _next_0 = _t_0["head"];
      const _rest_0 = _t_0["tail"];
      return $several({$: "Con", "head": _entry_0, "tail": {$: "Con", "head": _next_0, "tail": _rest_0}}, _link_0, _trusted_0);
    }
  }
}

function $bare_linked(_same_0, _entry_0) {
  if (_same_0) {
    return {$: "Named", "entry": _entry_0};
  } else {
    return {$: "NotFound"};
  }
}

function $bare(_fit_0, _link_0) {
  if (_fit_0.$ === "Con") {
    const _entry_0 = _fit_0["head"];
    const _t_0 = _fit_0["tail"];
    if (_t_0.$ === "Nil") {
      if (_link_0.$ === "Some") {
        const _k_0 = _link_0["value"];
        return $bare_linked($$Nat_is_eq($$id_of(_entry_0), _k_0), _entry_0);
      } else {
        return {$: "NotFound"};
      }
    } else {
      return {$: "NotFound"};
    }
  } else {
    return {$: "NotFound"};
  }
}

function $is_bare(_item_0) {
  if (_item_0.$ === "Bare") {
    return true;
  } else if (_item_0.$ === "ByLabel") {
    return false;
  } else {
    return false;
  }
}

function $decide_from(_alone_0, _fit_0, _link_0, _trusted_0) {
  if (_alone_0) {
    return $bare(_fit_0, _link_0);
  } else {
    return $plain(_fit_0, _link_0, _trusted_0);
  }
}

function $decide(_item_0, _entries_0, _link_0, _trusted_0) {
  return $decide_from($$is_bare(_item_0), $$fitting(_item_0, _entries_0), _link_0, _trusted_0);
}

function $verdict_fits(_item_0, _verdict_0) {
  if (_verdict_0.$ === "Named") {
    const _entry_0 = _verdict_0["entry"];
    return $fits(_item_0, $$key_of(_entry_0));
  } else if (_verdict_0.$ === "Conflict") {
    const _entry_1 = _verdict_0["text"];
    return $fits(_item_0, $$key_of(_entry_1));
  } else if (_verdict_0.$ === "Several") {
    const _entries_0 = _verdict_0["entries"];
    return $all_fit(_item_0, _entries_0);
  } else {
    return true;
  }
}

function $named_at(_link_0, _verdict_0) {
  if (_verdict_0.$ === "Named") {
    const _entry_0 = _verdict_0["entry"];
    return $Nat_is_eq($$id_of(_entry_0), _link_0);
  } else if (_verdict_0.$ === "Conflict") {
    return true;
  } else if (_verdict_0.$ === "Several") {
    return true;
  } else {
    return true;
  }
}

function $trusted(_agree_0, _disagree_0) {
  if (_agree_0 == 0) {
    return false;
  } else if (_agree_0 == 1) {
    if (_disagree_0 == 0) {
      return false;
    } else {
      return false;
    }
  } else {
    if (_disagree_0 == 0) {
      return true;
    } else {
      return false;
    }
  }
}

function $choose(_passes_0, _after_0, _span_0, _later_0) {
  if (_passes_0) {
    return _later_0;
  } else {
    if (_after_0) {
      return {$: "Some", "value": _span_0};
    } else {
      return {$: "None"};
    }
  }
}

function $walk(_lists_0, _page_0, _before_0) {
  if (_lists_0.$ === "Nil") {
    return {$: "None"};
  } else {
    const _t_0 = _lists_0["head"];
    const _start_0 = _t_0["start"];
    const _end_0 = _t_0["end"];
    const _rest_0 = _lists_0["tail"];
    return $choose((_start_0 < _page_0), $$Nat_is_gt(_page_0, _before_0), {$: "Span", "start": _start_0, "end": _end_0}, $$walk(_rest_0, _page_0, _end_0));
  }
}

function $list_for(_page_0, _lists_0) {
  if (_lists_0.$ === "Nil") {
    return {$: "None"};
  } else {
    const _only_0 = _lists_0["head"];
    const _t_0 = _lists_0["tail"];
    if (_t_0.$ === "Nil") {
      return {$: "Some", "value": _only_0};
    } else {
      const _second_0 = _t_0["head"];
      const _rest_0 = _t_0["tail"];
      return $walk({$: "Con", "head": _only_0, "tail": {$: "Con", "head": _second_0, "tail": _rest_0}}, _page_0, 0);
    }
  }
}

function $begins_after(_page_0, _chosen_0) {
  if (_chosen_0.$ === "None") {
    return true;
  } else {
    const _t_0 = _chosen_0["value"];
    const _start_0 = _t_0["start"];
    return $Nat_is_ge(_start_0, _page_0);
  }
}

function $candidate(_after_0, _span_0) {
  if (_after_0) {
    return {$: "Some", "value": _span_0};
  } else {
    return {$: "None"};
  }
}

function $alone(_fit_0) {
  if (_fit_0.$ === "Nil") {
    return {$: "NotFound"};
  } else {
    const _entry_0 = _fit_0["head"];
    const _t_0 = _fit_0["tail"];
    if (_t_0.$ === "Nil") {
      return {$: "Named", "entry": _entry_0};
    } else {
      const _next_0 = _t_0["head"];
      const _rest_0 = _t_0["tail"];
      return {$: "Several", "entries": {$: "Con", "head": _entry_0, "tail": {$: "Con", "head": _next_0, "tail": _rest_0}}};
    }
  }
}

function $place(_start_0, _id_0, _later_0) {
  if (_start_0) {
    const _lead_0 = _later_0["lead"];
    const _entries_0 = _later_0["entries"];
    return {$: "Split", "lead": {$: "Nil"}, "entries": {$: "Con", "head": {$: "Con", "head": {$: "Line", "start": true, "id": _id_0}, "tail": _lead_0}, "tail": _entries_0}};
  } else {
    const _lead_1 = _later_0["lead"];
    const _entries_1 = _later_0["entries"];
    return {$: "Split", "lead": {$: "Con", "head": {$: "Line", "start": false, "id": _id_0}, "tail": _lead_1}, "entries": _entries_1};
  }
}

function $split(_lines_0) {
  if (_lines_0.$ === "Nil") {
    return {$: "Split", "lead": {$: "Nil"}, "entries": {$: "Nil"}};
  } else {
    const _t_0 = _lines_0["head"];
    const _start_0 = _t_0["start"];
    const _id_0 = _t_0["id"];
    const _rest_0 = _lines_0["tail"];
    return $place(_start_0, _id_0, $$split(_rest_0));
  }
}

function $lines_append(_xs_0, _ys_0) {
  if (_xs_0.$ === "Nil") {
    return _ys_0;
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    return {$: "Con", "head": _h_0, "tail": $$lines_append(_t_0, _ys_0)};
  }
}

function $lines_concat(_entries_0) {
  if (_entries_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _entry_0 = _entries_0["head"];
    const _rest_0 = _entries_0["tail"];
    return $lines_append(_entry_0, $$lines_concat(_rest_0));
  }
}

function $joined(_parts_0) {
  const _lead_0 = _parts_0["lead"];
  const _entries_0 = _parts_0["entries"];
  return $lines_append(_lead_0, $$lines_concat(_entries_0));
}

function $no_starts(_lines_0) {
  if (_lines_0.$ === "Nil") {
    return true;
  } else {
    const _t_0 = _lines_0["head"];
    const _start_0 = _t_0["start"];
    const _rest_0 = _lines_0["tail"];
    return $Bool_and($$Bool_not(_start_0), $$no_starts(_rest_0));
  }
}

function $entry_ok(_entry_0) {
  if (_entry_0.$ === "Nil") {
    return false;
  } else {
    const _t_0 = _entry_0["head"];
    const _start_0 = _t_0["start"];
    const _rest_0 = _entry_0["tail"];
    return $Bool_and(_start_0, $$no_starts(_rest_0));
  }
}

function $entries_ok(_entries_0) {
  if (_entries_0.$ === "Nil") {
    return true;
  } else {
    const _entry_0 = _entries_0["head"];
    const _rest_0 = _entries_0["tail"];
    return $Bool_and($$entry_ok(_entry_0), $$entries_ok(_rest_0));
  }
}

function $well_divided(_parts_0) {
  const _lead_0 = _parts_0["lead"];
  const _entries_0 = _parts_0["entries"];
  return $Bool_and($$no_starts(_lead_0), $$entries_ok(_entries_0));
}

function $append(_xs_0, _ys_0) {
  if (_xs_0.$ === "Nil") {
    return _ys_0;
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    return {$: "Con", "head": _h_0, "tail": $$append(_t_0, _ys_0)};
  }
}

function $added(_present_0, _source_0) {
  if (_present_0) {
    return {$: "Nil"};
  } else {
    return {$: "Con", "head": _source_0, "tail": {$: "Nil"}};
  }
}

function $add_checked(_present_0, _source_0, _list_0) {
  if (_present_0) {
    return _list_0;
  } else {
    return $append(_list_0, {$: "Con", "head": _source_0, "tail": {$: "Nil"}});
  }
}

function $add_source(_source_0, _list_0) {
  return $add_checked($$member(_source_0, _list_0), _source_0, _list_0);
}

function $both(_a_0, _b_0) {
  return $Bool_and($$some(_a_0), $$Nat_is_eq(_a_0, _b_0));
}

function $by_doi(_a_0, _b_0) {
  const _doi_0 = _a_0["doi"];
  const _cut_0 = _a_0["cut"];
  const _doi2_0 = _b_0["doi"];
  const _cut2_0 = _b_0["cut"];
  return $Bool_and($$Bool_not(_cut_0), $$Bool_and($$Bool_not(_cut2_0), $$both(_doi_0, _doi2_0)));
}

function $by_all(_a_0, _b_0) {
  const _title_0 = _a_0["title"];
  const _long_0 = _a_0["long"];
  const _year_0 = _a_0["year"];
  const _first_0 = _a_0["first"];
  const _title2_0 = _b_0["title"];
  const _long2_0 = _b_0["long"];
  const _year2_0 = _b_0["year"];
  const _first2_0 = _b_0["first"];
  return $Bool_and(_long_0, $$Bool_and(_long2_0, $$Bool_and($$both(_title_0, _title2_0), $$Bool_and($$both(_year_0, _year2_0), $$both(_first_0, _first2_0)))));
}

function $same_work(_a_0, _b_0) {
  const _x_0 = $$by_doi(_a_0, _b_0);
  const _x_1 = $$by_all(_a_0, _b_0);
  return (_x_0 || _x_1);
}

function $count_up(_n_0, _a_0) {
  if (_n_0 == 0) {
    return {$: "Nil"};
  } else {
    const _p_0 = (_n_0 - 1);
    return {$: "Con", "head": _a_0, "tail": $$count_up(_p_0, nat_chk(_a_0 + 1))};
  }
}

function $within(_ok_0, _numbers_0) {
  if (_ok_0) {
    return _numbers_0;
  } else {
    return {$: "Nil"};
  }
}

function $expand(_a_0, _b_0) {
  return $within($$Bool_and($$Nat_is_le(_a_0, _b_0), $$Nat_is_le((_b_0 < _a_0 ? 0 : _b_0 - _a_0), 50)), $$count_up(nat_chk((_b_0 < _a_0 ? 0 : _b_0 - _a_0) + 1), _a_0));
}

function $length(_xs_0) {
  if (_xs_0.$ === "Nil") {
    return 0;
  } else {
    const _t_0 = _xs_0["tail"];
    return nat_chk($$length(_t_0) + 1);
  }
}

function $ascending_from(_xs_0, _a_0) {
  if (_xs_0.$ === "Nil") {
    return true;
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    return $Bool_and($$Nat_is_eq(_h_0, _a_0), $$ascending_from(_t_0, nat_chk(_a_0 + 1)));
  }
}

function $starts($0) {
  for (;;) {
    {
      const _lines_0 = $0;
      if (_lines_0.$ === "Nil") {
        return 0;
      } else {
        const _t_0 = _lines_0["head"];
        const _t_1 = _t_0["start"];
        if (_t_1) {
          const _rest_0 = _lines_0["tail"];
          return nat_chk($$starts(_rest_0) + 1);
        } else {
          const _rest_1 = _lines_0["tail"];
          $0 = _rest_1;
          continue;
        }
      }
    }
  }
}

function $entry_count(_parts_0) {
  const _entries_0 = _parts_0["entries"];
  return $List_length(_entries_0);
}

function $add(_piece_0, _later_0) {
  if (_later_0.$ === "None") {
    return {$: "None"};
  } else {
    const _t_0 = _later_0["value"];
    const _first_0 = _t_0["first"];
    const _rest_0 = _t_0["rest"];
    return {$: "Some", "value": {$: "Parsed", "first": _piece_0, "rest": {$: "Con", "head": _first_0, "tail": _rest_0}}};
  }
}

function $go($0, $1) {
  for (;;) {
    {
      const _tokens_0 = $0;
      const _state_0 = $1;
      if (_tokens_0.$ === "Nil") {
        if (_state_0.$ === "Got") {
          const _piece_0 = _state_0["piece"];
          return {$: "Some", "value": {$: "Parsed", "first": _piece_0, "rest": {$: "Nil"}}};
        } else {
          return {$: "None"};
        }
      } else {
        const _t_0 = _tokens_0["head"];
        if (_t_0.$ === "Num") {
          const _n_0 = _t_0["n"];
          const _rest_0 = _tokens_0["tail"];
          if (_state_0.$ === "Want") {
            $0 = _rest_0;
            $1 = {$: "Got", "piece": {$: "One", "n": _n_0}};
            continue;
          } else if (_state_0.$ === "Open") {
            const _from_0 = _state_0["from"];
            $0 = _rest_0;
            $1 = {$: "Got", "piece": {$: "Range", "from": _from_0, "to": _n_0}};
            continue;
          } else {
            return {$: "None"};
          }
        } else if (_t_0.$ === "Lab") {
          const _n_1 = _t_0["n"];
          const _rest_1 = _tokens_0["tail"];
          if (_state_0.$ === "Want") {
            $0 = _rest_1;
            $1 = {$: "Got", "piece": {$: "Label", "n": _n_1}};
            continue;
          } else {
            return {$: "None"};
          }
        } else if (_t_0.$ === "Sep") {
          const _rest_2 = _tokens_0["tail"];
          if (_state_0.$ === "Got") {
            const _piece_1 = _state_0["piece"];
            return $add(_piece_1, $$go(_rest_2, {$: "Want"}));
          } else {
            return {$: "None"};
          }
        } else if (_t_0.$ === "Dash") {
          const _rest_3 = _tokens_0["tail"];
          if (_state_0.$ === "Got") {
            const _t_1 = _state_0["piece"];
            if (_t_1.$ === "One") {
              const _from_1 = _t_1["n"];
              $0 = _rest_3;
              $1 = {$: "Open", "from": _from_1};
              continue;
            } else {
              return {$: "None"};
            }
          } else {
            return {$: "None"};
          }
        } else {
          return {$: "None"};
        }
      }
    }
  }
}

function $parse(_tokens_0) {
  return $go(_tokens_0, {$: "Want"});
}

function $show_onto(_piece_0, _tail_0) {
  if (_piece_0.$ === "One") {
    const _n_0 = _piece_0["n"];
    return {$: "Con", "head": {$: "Num", "n": _n_0}, "tail": _tail_0};
  } else if (_piece_0.$ === "Label") {
    const _n_1 = _piece_0["n"];
    return {$: "Con", "head": {$: "Lab", "n": _n_1}, "tail": _tail_0};
  } else {
    const _from_0 = _piece_0["from"];
    const _to_0 = _piece_0["to"];
    return {$: "Con", "head": {$: "Num", "n": _from_0}, "tail": {$: "Con", "head": {$: "Dash"}, "tail": {$: "Con", "head": {$: "Num", "n": _to_0}, "tail": _tail_0}}};
  }
}

function $after(_rest_0) {
  if (_rest_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _piece_0 = _rest_0["head"];
    const _more_0 = _rest_0["tail"];
    return {$: "Con", "head": {$: "Sep"}, "tail": $$show_onto(_piece_0, $$after(_more_0))};
  }
}

function $unparse(_first_0, _rest_0) {
  return $show_onto(_first_0, $$after(_rest_0));
}

function $shown(_parsed_0) {
  if (_parsed_0.$ === "None") {
    return {$: "None"};
  } else {
    const _t_0 = _parsed_0["value"];
    const _first_0 = _t_0["first"];
    const _rest_0 = _t_0["rest"];
    return {$: "Some", "value": $$unparse(_first_0, _rest_0)};
  }
}

function $kept(_parsed_0, _tokens_0) {
  if (_parsed_0.$ === "None") {
    return {$: "None"};
  } else {
    return {$: "Some", "value": _tokens_0};
  }
}

function $filled(_numbers_0) {
  if (_numbers_0.$ === "Nil") {
    return {$: "None"};
  } else {
    const _h_0 = _numbers_0["head"];
    const _t_0 = _numbers_0["tail"];
    return {$: "Some", "value": {$: "Con", "head": _h_0, "tail": _t_0}};
  }
}

function $labels_of(_piece_0) {
  if (_piece_0.$ === "One") {
    const _n_0 = _piece_0["n"];
    return {$: "Some", "value": {$: "Con", "head": _n_0, "tail": {$: "Nil"}}};
  } else if (_piece_0.$ === "Label") {
    const _n_1 = _piece_0["n"];
    return {$: "Some", "value": {$: "Con", "head": _n_1, "tail": {$: "Nil"}}};
  } else {
    const _from_0 = _piece_0["from"];
    const _to_0 = _piece_0["to"];
    return $filled($$expand(_from_0, _to_0));
  }
}

function $labels_join(_here_0, _later_0) {
  if (_here_0.$ === "Some") {
    const _xs_0 = _here_0["value"];
    if (_later_0.$ === "Some") {
      const _ys_0 = _later_0["value"];
      return {$: "Some", "value": $$append(_xs_0, _ys_0)};
    } else {
      return {$: "None"};
    }
  } else {
    return {$: "None"};
  }
}

function $labels(_rest_0, _first_0) {
  if (_rest_0.$ === "Nil") {
    return $labels_of(_first_0);
  } else {
    const _next_0 = _rest_0["head"];
    const _more_0 = _rest_0["tail"];
    return $labels_join($$labels_of(_first_0), $$labels(_more_0, _next_0));
  }
}

function $items_of(_parsed_0) {
  if (_parsed_0.$ === "None") {
    return {$: "None"};
  } else {
    const _t_0 = _parsed_0["value"];
    const _first_0 = _t_0["first"];
    const _rest_0 = _t_0["rest"];
    return $labels(_rest_0, _first_0);
  }
}

function $items(_tokens_0) {
  return $items_of($$parse(_tokens_0));
}

function $gap_of(_order_0, _prev_0, _next_0) {
  if (_order_0.$ === "EQ") {
    return {$: "Step"};
  } else if (_order_0.$ === "GT") {
    const _x_0 = nat_chk(_prev_0 + 1);
    return {$: "Skip", "missing": $$count_up((_next_0 < _x_0 ? 0 : _next_0 - _x_0), nat_chk(_prev_0 + 1))};
  } else {
    return {$: "Back"};
  }
}

function $gap(_prev_0, _next_0) {
  const _x_0 = nat_chk(_prev_0 + 1);
  return $gap_of(cmp_new(_next_0, _x_0), _prev_0, _next_0);
}

function $skip_onto(_missing_0, _later_0) {
  if (_later_0.$ === "Complete") {
    return {$: "Missing", "numbers": _missing_0};
  } else if (_later_0.$ === "Missing") {
    const _more_0 = _later_0["numbers"];
    return {$: "Missing", "numbers": $$append(_missing_0, _more_0)};
  } else {
    return {$: "Wrong"};
  }
}

function $join_seq(_here_0, _later_0) {
  if (_here_0.$ === "Back") {
    return {$: "Wrong"};
  } else if (_here_0.$ === "Step") {
    return _later_0;
  } else {
    const _missing_0 = _here_0["missing"];
    return $skip_onto(_missing_0, _later_0);
  }
}

function $from(_rest_0, _prev_0) {
  if (_rest_0.$ === "Nil") {
    return {$: "Complete"};
  } else {
    const _next_0 = _rest_0["head"];
    const _more_0 = _rest_0["tail"];
    return $join_seq($$gap(_prev_0, _next_0), $$from(_more_0, _next_0));
  }
}

function $sequence(_labels_0) {
  if (_labels_0.$ === "Nil") {
    return {$: "Complete"};
  } else {
    const _first_0 = _labels_0["head"];
    const _rest_0 = _labels_0["tail"];
    return $from(_rest_0, _first_0);
  }
}

function $counted(_hit_0, _count_0) {
  if (_hit_0) {
    return _count_0;
  } else {
    return 0;
  }
}

function $tally(_id_0, _rows_0) {
  if (_rows_0.$ === "Nil") {
    return 0;
  } else {
    const _t_0 = _rows_0["head"];
    const _own_0 = _t_0["id"];
    const _count_0 = _t_0["count"];
    const _rest_0 = _rows_0["tail"];
    const _x_0 = $$counted($$Nat_is_eq(_own_0, _id_0), _count_0);
    const _x_1 = $$tally(_id_0, _rest_0);
    return nat_chk(_x_0 + _x_1);
  }
}

function $drop_row(_hit_0, _row_0, _tail_0) {
  if (_hit_0) {
    return _tail_0;
  } else {
    return {$: "Con", "head": _row_0, "tail": _tail_0};
  }
}

function $without(_id_0, _rows_0) {
  if (_rows_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _rows_0["head"];
    const _own_0 = _t_0["id"];
    const _count_0 = _t_0["count"];
    const _rest_0 = _rows_0["tail"];
    return $drop_row($$Nat_is_eq(_own_0, _id_0), {$: "Row", "id": _own_0, "count": _count_0}, $$without(_id_0, _rest_0));
  }
}

function $bump(_id_0, _rows_0) {
  return {$: "Con", "head": {$: "Row", "id": _id_0, "count": nat_chk($$tally(_id_0, _rows_0) + 1)}, "tail": $$without(_id_0, _rows_0)};
}

function $works(_ids_0) {
  if (_ids_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _id_0 = _ids_0["head"];
    const _rest_0 = _ids_0["tail"];
    return $bump(_id_0, $$works(_rest_0));
  }
}

function $row_ids(_rows_0) {
  if (_rows_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _rows_0["head"];
    const _id_0 = _t_0["id"];
    const _rest_0 = _rows_0["tail"];
    return {$: "Con", "head": _id_0, "tail": $$row_ids(_rest_0)};
  }
}

function $total(_rows_0) {
  if (_rows_0.$ === "Nil") {
    return 0;
  } else {
    const _t_0 = _rows_0["head"];
    const _count_0 = _t_0["count"];
    const _rest_0 = _rows_0["tail"];
    const _x_0 = $$total(_rest_0);
    return nat_chk(_count_0 + _x_0);
  }
}

function $distinct(_xs_0) {
  if (_xs_0.$ === "Nil") {
    return true;
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    return $Bool_and($$Bool_not($$member(_h_0, _t_0)), $$distinct(_t_0));
  }
}

function $drop_one(_hit_0, _x_0, _tail_0) {
  if (_hit_0) {
    return _tail_0;
  } else {
    return {$: "Con", "head": _x_0, "tail": _tail_0};
  }
}

function $drop_all(_id_0, _xs_0) {
  if (_xs_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    return $drop_one($$Nat_is_eq(_h_0, _id_0), _h_0, $$drop_all(_id_0, _t_0));
  }
}

function $firsts(_ids_0) {
  if (_ids_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _id_0 = _ids_0["head"];
    const _rest_0 = _ids_0["tail"];
    return {$: "Con", "head": _id_0, "tail": $$drop_all(_id_0, $$firsts(_rest_0))};
  }
}

function $occurrences(_id_0, _ids_0) {
  if (_ids_0.$ === "Nil") {
    return 0;
  } else {
    const _h_0 = _ids_0["head"];
    const _t_0 = _ids_0["tail"];
    const _x_0 = $$counted($$Nat_is_eq(_h_0, _id_0), 1);
    const _x_1 = $$occurrences(_id_0, _t_0);
    return nat_chk(_x_0 + _x_1);
  }
}

function $is_control(_c_0) {
  const _x_0 = char_code(_c_0);
  const _x_1 = (_x_0 < 32);
  const _x_2 = (_x_0 === 127);
  return (_x_1 || _x_2);
}

function $forbidden(_c_0) {
  const _x_0 = $$Char_is_eq(_c_0, "[");
  const _x_1 = $$Char_is_eq(_c_0, "]");
  const _x_2 = $$Char_is_eq(_c_0, "^");
  const _x_3 = (_x_0 || _x_1);
  const _x_4 = $$Char_is_eq(_c_0, "#");
  const _x_5 = (_x_2 || _x_3);
  const _x_6 = $$Char_is_eq(_c_0, "|");
  const _x_7 = (_x_4 || _x_5);
  const _x_8 = $$Char_is_eq(_c_0, ">");
  const _x_9 = (_x_6 || _x_7);
  const _x_10 = $$Char_is_eq(_c_0, "<");
  const _x_11 = (_x_8 || _x_9);
  const _x_12 = $$Char_is_eq(_c_0, "\"");
  const _x_13 = (_x_10 || _x_11);
  const _x_14 = $$Char_is_eq(_c_0, "?");
  const _x_15 = (_x_12 || _x_13);
  const _x_16 = $$Char_is_eq(_c_0, "*");
  const _x_17 = (_x_14 || _x_15);
  const _x_18 = $$Char_is_eq(_c_0, ":");
  const _x_19 = (_x_16 || _x_17);
  const _x_20 = $$Char_is_eq(_c_0, "/");
  const _x_21 = (_x_18 || _x_19);
  const _x_22 = $$Char_is_eq(_c_0, "\\");
  const _x_23 = (_x_20 || _x_21);
  const _x_24 = $$is_control(_c_0);
  const _x_25 = (_x_22 || _x_23);
  return (_x_24 || _x_25);
}

function $allowed(_c_0) {
  return $Bool_not($$forbidden(_c_0));
}

function $all_allowed(_text_0) {
  if (_text_0 === "") {
    return true;
  } else {
    const _c_0 = _text_0.slice(0, char_len(_text_0));
    const _rest_0 = _text_0.slice(char_len(_text_0));
    return $Bool_and($$allowed(_c_0), $$all_allowed(_rest_0));
  }
}

function $none_allowed(_text_0) {
  if (_text_0 === "") {
    return true;
  } else {
    const _c_0 = _text_0.slice(0, char_len(_text_0));
    const _rest_0 = _text_0.slice(char_len(_text_0));
    return $Bool_and($$forbidden(_c_0), $$none_allowed(_rest_0));
  }
}

function $edge(_c_0) {
  const _x_0 = $$Char_is_eq(_c_0, " ");
  const _x_1 = $$Char_is_eq(_c_0, ".");
  return (_x_0 || _x_1);
}

function $clean(_c_0) {
  return $Bool_pick($$forbidden(_c_0), " ", _c_0);
}

function $cleaned(_text_0) {
  if (_text_0 === "") {
    return "";
  } else {
    const _c_0 = _text_0.slice(0, char_len(_text_0));
    const _rest_0 = _text_0.slice(char_len(_text_0));
    return ($$clean(_c_0) + $$cleaned(_rest_0));
  }
}

function $leads_space(_text_0) {
  if (_text_0 === "") {
    return false;
  } else {
    const _c_0 = _text_0.slice(0, char_len(_text_0));
    return $Char_is_eq(_c_0, " ");
  }
}

function $squeeze_put(_drop_0, _c_0, _tail_0) {
  if (_drop_0) {
    return _tail_0;
  } else {
    return (_c_0 + _tail_0);
  }
}

function $squeeze_step(_c_0, _tail_0) {
  return $squeeze_put($$Bool_and($$Char_is_eq(_c_0, " "), $$leads_space(_tail_0)), _c_0, _tail_0);
}

function $squeezed(_text_0) {
  if (_text_0 === "") {
    return "";
  } else {
    const _c_0 = _text_0.slice(0, char_len(_text_0));
    const _rest_0 = _text_0.slice(char_len(_text_0));
    return $squeeze_step(_c_0, $$squeezed(_rest_0));
  }
}

function $lstrip_pick(_strip_0, _c_0, _rest_0, _stripped_0) {
  if (_strip_0) {
    return _stripped_0;
  } else {
    return (_c_0 + _rest_0);
  }
}

function $lstrip(_text_0) {
  if (_text_0 === "") {
    return "";
  } else {
    const _c_0 = _text_0.slice(0, char_len(_text_0));
    const _rest_0 = _text_0.slice(char_len(_text_0));
    return $lstrip_pick($$edge(_c_0), _c_0, _rest_0, $$lstrip(_rest_0));
  }
}

function $width_of(_one_0, _two_0, _three_0) {
  if (_one_0) {
    return 1;
  } else {
    if (_two_0) {
      return 2;
    } else {
      if (_three_0) {
        return 3;
      } else {
        return 4;
      }
    }
  }
}

function $width(_c_0) {
  const _x_0 = char_code(_c_0);
  return $width_of((_x_0 < 128), (_x_0 < 2048), (_x_0 < 65536));
}

function $bytes(_text_0) {
  if (_text_0 === "") {
    return 0;
  } else {
    const _c_0 = _text_0.slice(0, char_len(_text_0));
    const _rest_0 = _text_0.slice(char_len(_text_0));
    const _x_0 = $$width(_c_0);
    const _x_1 = $$bytes(_rest_0);
    return nat_chk(_x_0 + _x_1);
  }
}

function $take_put(_ok_0, _c_0, _tail_0) {
  if (_ok_0) {
    return (_c_0 + _tail_0);
  } else {
    return "";
  }
}

function $take(_text_0, _budget_0) {
  if (_text_0 === "") {
    return "";
  } else {
    const _c_0 = _text_0.slice(0, char_len(_text_0));
    const _rest_0 = _text_0.slice(char_len(_text_0));
    const _x_0 = $$width(_c_0);
    return $take_put($$Nat_is_le($$width(_c_0), _budget_0), _c_0, $$take(_rest_0, (_budget_0 < _x_0 ? 0 : _budget_0 - _x_0)));
  }
}

function $rstrip_end(_strip_0, _c_0) {
  if (_strip_0) {
    return "";
  } else {
    return (_c_0 + "");
  }
}

function $rstrip_put(_c_0, _tail_0) {
  if (_tail_0 === "") {
    return $rstrip_end($$edge(_c_0), _c_0);
  } else {
    const _d_0 = _tail_0.slice(0, char_len(_tail_0));
    const _more_0 = _tail_0.slice(char_len(_tail_0));
    return (_c_0 + (_d_0 + _more_0));
  }
}

function $rstrip(_text_0) {
  if (_text_0 === "") {
    return "";
  } else {
    const _c_0 = _text_0.slice(0, char_len(_text_0));
    const _rest_0 = _text_0.slice(char_len(_text_0));
    return $rstrip_put(_c_0, $$rstrip(_rest_0));
  }
}

function $long_step(_dot_0, _later_0) {
  if (_dot_0) {
    return false;
  } else {
    return _later_0;
  }
}

function $long(_text_0, _need_0) {
  if (_text_0 === "") {
    if (_need_0 == 0) {
      return true;
    } else {
      return false;
    }
  } else {
    const _c_0 = _text_0.slice(0, char_len(_text_0));
    const _rest_0 = _text_0.slice(char_len(_text_0));
    if (_need_0 == 0) {
      return true;
    } else {
      const _p_0 = (_need_0 - 1);
      return $long_step($$Char_is_eq(_c_0, "."), $$long(_rest_0, _p_0));
    }
  }
}

function $prefixed(_text_0) {
  if (_text_0 === "") {
    return "Reference";
  } else {
    const _c_0 = _text_0.slice(0, char_len(_text_0));
    const _rest_0 = _text_0.slice(char_len(_text_0));
    const _x_0 = (_c_0 + _rest_0);
    return ("Reference " + _x_0);
  }
}

function $final(_enough_0, _text_0) {
  if (_enough_0) {
    return _text_0;
  } else {
    return $prefixed(_text_0);
  }
}

function $named(_text_0) {
  return $final($$long(_text_0, 5), _text_0);
}

function $starts_ok(_text_0) {
  if (_text_0 === "") {
    return true;
  } else {
    const _c_0 = _text_0.slice(0, char_len(_text_0));
    return $Bool_not($$edge(_c_0));
  }
}

function $ends_ok($0) {
  for (;;) {
    {
      const _text_0 = $0;
      if (_text_0 === "") {
        return true;
      } else {
        const _c_0 = _text_0.slice(0, char_len(_text_0));
        const _t_0 = _text_0.slice(char_len(_text_0));
        if (_t_0 === "") {
          return $Bool_not($$edge(_c_0));
        } else {
          const _d_0 = _t_0.slice(0, char_len(_t_0));
          const _more_0 = _t_0.slice(char_len(_t_0));
          $0 = (_d_0 + _more_0);
          continue;
        }
      }
    }
  }
}

function $name(_text_0) {
  return $named($$rstrip($$take($$lstrip($$squeezed($$cleaned(_text_0))), 170)));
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

function $Nat_is_gt(_a_0, _b_0) {
  return $Cmp_is_gt(cmp_new(_a_0, _b_0));
}

function $Nat_is_ge(_a_0, _b_0) {
  return $Cmp_is_ge(cmp_new(_a_0, _b_0));
}

function $Nat_is_le(_a_0, _b_0) {
  return $Cmp_is_le(cmp_new(_a_0, _b_0));
}

function $List_length(_xs_0) {
  if (_xs_0.$ === "Nil") {
    return 0;
  } else {
    const _t_0 = _xs_0["tail"];
    return nat_chk($$List_length(_t_0) + 1);
  }
}

function $Char_is_eq(_a_0, _b_0) {
  const _x_0 = char_code(_a_0);
  const _y_0 = char_code(_b_0);
  return (_x_0 === _y_0);
}

function $Bool_pick(_c_0, _a_0, _b_0) {
  if (!_c_0) {
    return _b_0;
  } else {
    return _a_0;
  }
}

function $Cmp_is_eq(_c_0) {
  if (_c_0.$ === "EQ") {
    return true;
  } else {
    return false;
  }
}

function $Cmp_is_gt(_c_0) {
  if (_c_0.$ === "GT") {
    return true;
  } else {
    return false;
  }
}

function $Cmp_is_ge(_c_0) {
  if (_c_0.$ === "LT") {
    return false;
  } else {
    return true;
  }
}

function $Cmp_is_le(_c_0) {
  if (_c_0.$ === "GT") {
    return false;
  } else {
    return true;
  }
}

const $$Nat_is_eq = $Nat_is_eq;
const $$member = $member;
const $$all_in = $all_in;
const $$some = $some;
const $$Bool_and = $Bool_and;
const $$key_of = $key_of;
const $$fits = $fits;
const $$fitting = $fitting;
const $$Bool_not = $Bool_not;
const $$rejected = $rejected;
const $$all_fit = $all_fit;
const $$none_fit = $none_fit;
const $$count = $count;
const $$id_of = $id_of;
const $$find = $find;
const $$is_bare = $is_bare;
const $$Nat_is_gt = $Nat_is_gt;
const $$walk = $walk;
const $$split = $split;
const $$lines_append = $lines_append;
const $$lines_concat = $lines_concat;
const $$no_starts = $no_starts;
const $$entry_ok = $entry_ok;
const $$entries_ok = $entries_ok;
const $$append = $append;
const $$both = $both;
const $$by_doi = $by_doi;
const $$by_all = $by_all;
const $$count_up = $count_up;
const $$Nat_is_le = $Nat_is_le;
const $$length = $length;
const $$ascending_from = $ascending_from;
const $$starts = $starts;
const $$go = $go;
const $$after = $after;
const $$show_onto = $show_onto;
const $$unparse = $unparse;
const $$expand = $expand;
const $$labels_of = $labels_of;
const $$labels = $labels;
const $$parse = $parse;
const $$gap = $gap;
const $$from = $from;
const $$counted = $counted;
const $$tally = $tally;
const $$without = $without;
const $$works = $works;
const $$row_ids = $row_ids;
const $$total = $total;
const $$distinct = $distinct;
const $$drop_all = $drop_all;
const $$firsts = $firsts;
const $$occurrences = $occurrences;
const $$is_control = $is_control;
const $$Char_is_eq = $Char_is_eq;
const $$forbidden = $forbidden;
const $$allowed = $allowed;
const $$all_allowed = $all_allowed;
const $$none_allowed = $none_allowed;
const $$clean = $clean;
const $$cleaned = $cleaned;
const $$leads_space = $leads_space;
const $$squeezed = $squeezed;
const $$edge = $edge;
const $$lstrip = $lstrip;
const $$width = $width;
const $$bytes = $bytes;
const $$take = $take;
const $$rstrip = $rstrip;
const $$long = $long;
const $$List_length = $List_length;export default {
  "member": run_lib((a0,a1) => run_loop($member(nat_in(a0),a1)), 2),
  "some": run_lib((a0) => run_loop($some(nat_in(a0))), 1),
  "all_in": run_lib((a0,a1) => run_loop($all_in(a0,a1)), 2),
  "fits": run_lib((a0,a1) => run_loop($fits(a0,a1)), 2),
  "key_of": run_lib((a0) => run_loop($key_of(a0)), 1),
  "id_of": run_lib((a0) => run_loop($id_of(a0)), 1),
  "keep": run_lib((a0,a1,a2) => run_loop($keep(a0,a1,a2)), 3),
  "fitting": run_lib((a0,a1) => run_loop($fitting(a0,a1)), 2),
  "rejected": run_lib((a0,a1) => run_loop($rejected(a0,a1)), 2),
  "all_fit": run_lib((a0,a1) => run_loop($all_fit(a0,a1)), 2),
  "none_fit": run_lib((a0,a1) => run_loop($none_fit(a0,a1)), 2),
  "count": run_lib((a0) => run_loop($count(a0)), 1),
  "found": run_lib((a0,a1,a2) => run_loop($found(a0,a1,a2)), 3),
  "find": run_lib((a0,a1) => run_loop($find(nat_in(a0),a1)), 2),
  "one_linked": run_lib((a0,a1,a2) => run_loop($one_linked(a0,a1,nat_in(a2))), 3),
  "one": run_lib((a0,a1) => run_loop($one(a0,a1)), 2),
  "several_found": run_lib((a0,a1) => run_loop($several_found(a0,a1)), 2),
  "several": run_lib((a0,a1,a2) => run_loop($several(a0,a1,a2)), 3),
  "plain": run_lib((a0,a1,a2) => run_loop($plain(a0,a1,a2)), 3),
  "bare_linked": run_lib((a0,a1) => run_loop($bare_linked(a0,a1)), 2),
  "bare": run_lib((a0,a1) => run_loop($bare(a0,a1)), 2),
  "is_bare": run_lib((a0) => run_loop($is_bare(a0)), 1),
  "decide_from": run_lib((a0,a1,a2,a3) => run_loop($decide_from(a0,a1,a2,a3)), 4),
  "decide": run_lib((a0,a1,a2,a3) => run_loop($decide(a0,a1,a2,a3)), 4),
  "verdict_fits": run_lib((a0,a1) => run_loop($verdict_fits(a0,a1)), 2),
  "named_at": run_lib((a0,a1) => run_loop($named_at(nat_in(a0),a1)), 2),
  "trusted": run_lib((a0,a1) => run_loop($trusted(nat_in(a0),nat_in(a1))), 2),
  "choose": run_lib((a0,a1,a2,a3) => run_loop($choose(a0,a1,a2,a3)), 4),
  "walk": run_lib((a0,a1,a2) => run_loop($walk(a0,nat_in(a1),nat_in(a2))), 3),
  "list_for": run_lib((a0,a1) => run_loop($list_for(nat_in(a0),a1)), 2),
  "begins_after": run_lib((a0,a1) => run_loop($begins_after(nat_in(a0),a1)), 2),
  "candidate": run_lib((a0,a1) => run_loop($candidate(a0,a1)), 2),
  "alone": run_lib((a0) => run_loop($alone(a0)), 1),
  "place": run_lib((a0,a1,a2) => run_loop($place(a0,nat_in(a1),a2)), 3),
  "split": run_lib((a0) => run_loop($split(a0)), 1),
  "lines_append": run_lib((a0,a1) => run_loop($lines_append(a0,a1)), 2),
  "lines_concat": run_lib((a0) => run_loop($lines_concat(a0)), 1),
  "joined": run_lib((a0) => run_loop($joined(a0)), 1),
  "no_starts": run_lib((a0) => run_loop($no_starts(a0)), 1),
  "entry_ok": run_lib((a0) => run_loop($entry_ok(a0)), 1),
  "entries_ok": run_lib((a0) => run_loop($entries_ok(a0)), 1),
  "well_divided": run_lib((a0) => run_loop($well_divided(a0)), 1),
  "append": run_lib((a0,a1) => run_loop($append(a0,a1)), 2),
  "added": run_lib((a0,a1) => run_loop($added(a0,nat_in(a1))), 2),
  "add_checked": run_lib((a0,a1,a2) => run_loop($add_checked(a0,nat_in(a1),a2)), 3),
  "add_source": run_lib((a0,a1) => run_loop($add_source(nat_in(a0),a1)), 2),
  "both": run_lib((a0,a1) => run_loop($both(nat_in(a0),nat_in(a1))), 2),
  "by_doi": run_lib((a0,a1) => run_loop($by_doi(a0,a1)), 2),
  "by_all": run_lib((a0,a1) => run_loop($by_all(a0,a1)), 2),
  "same_work": run_lib((a0,a1) => run_loop($same_work(a0,a1)), 2),
  "count_up": run_lib((a0,a1) => run_loop($count_up(nat_in(a0),nat_in(a1))), 2),
  "within": run_lib((a0,a1) => run_loop($within(a0,a1)), 2),
  "expand": run_lib((a0,a1) => run_loop($expand(nat_in(a0),nat_in(a1))), 2),
  "length": run_lib((a0) => run_loop($length(a0)), 1),
  "ascending_from": run_lib((a0,a1) => run_loop($ascending_from(a0,nat_in(a1))), 2),
  "starts": run_lib((a0) => run_loop($starts(a0)), 1),
  "entry_count": run_lib((a0) => run_loop($entry_count(a0)), 1),
  "add": run_lib((a0,a1) => run_loop($add(a0,a1)), 2),
  "go": run_lib((a0,a1) => run_loop($go(a0,a1)), 2),
  "parse": run_lib((a0) => run_loop($parse(a0)), 1),
  "show_onto": run_lib((a0,a1) => run_loop($show_onto(a0,a1)), 2),
  "after": run_lib((a0) => run_loop($after(a0)), 1),
  "unparse": run_lib((a0,a1) => run_loop($unparse(a0,a1)), 2),
  "shown": run_lib((a0) => run_loop($shown(a0)), 1),
  "kept": run_lib((a0,a1) => run_loop($kept(a0,a1)), 2),
  "filled": run_lib((a0) => run_loop($filled(a0)), 1),
  "labels_of": run_lib((a0) => run_loop($labels_of(a0)), 1),
  "labels_join": run_lib((a0,a1) => run_loop($labels_join(a0,a1)), 2),
  "labels": run_lib((a0,a1) => run_loop($labels(a0,a1)), 2),
  "items_of": run_lib((a0) => run_loop($items_of(a0)), 1),
  "items": run_lib((a0) => run_loop($items(a0)), 1),
  "gap_of": run_lib((a0,a1,a2) => run_loop($gap_of(a0,nat_in(a1),nat_in(a2))), 3),
  "gap": run_lib((a0,a1) => run_loop($gap(nat_in(a0),nat_in(a1))), 2),
  "skip_onto": run_lib((a0,a1) => run_loop($skip_onto(a0,a1)), 2),
  "join_seq": run_lib((a0,a1) => run_loop($join_seq(a0,a1)), 2),
  "from": run_lib((a0,a1) => run_loop($from(a0,nat_in(a1))), 2),
  "sequence": run_lib((a0) => run_loop($sequence(a0)), 1),
  "counted": run_lib((a0,a1) => run_loop($counted(a0,nat_in(a1))), 2),
  "tally": run_lib((a0,a1) => run_loop($tally(nat_in(a0),a1)), 2),
  "drop_row": run_lib((a0,a1,a2) => run_loop($drop_row(a0,a1,a2)), 3),
  "without": run_lib((a0,a1) => run_loop($without(nat_in(a0),a1)), 2),
  "bump": run_lib((a0,a1) => run_loop($bump(nat_in(a0),a1)), 2),
  "works": run_lib((a0) => run_loop($works(a0)), 1),
  "row_ids": run_lib((a0) => run_loop($row_ids(a0)), 1),
  "total": run_lib((a0) => run_loop($total(a0)), 1),
  "distinct": run_lib((a0) => run_loop($distinct(a0)), 1),
  "drop_one": run_lib((a0,a1,a2) => run_loop($drop_one(a0,nat_in(a1),a2)), 3),
  "drop_all": run_lib((a0,a1) => run_loop($drop_all(nat_in(a0),a1)), 2),
  "firsts": run_lib((a0) => run_loop($firsts(a0)), 1),
  "occurrences": run_lib((a0,a1) => run_loop($occurrences(nat_in(a0),a1)), 2),
  "is_control": run_lib((a0) => run_loop($is_control(str_in(a0))), 1),
  "forbidden": run_lib((a0) => run_loop($forbidden(str_in(a0))), 1),
  "allowed": run_lib((a0) => run_loop($allowed(str_in(a0))), 1),
  "all_allowed": run_lib((a0) => run_loop($all_allowed(str_in(a0))), 1),
  "none_allowed": run_lib((a0) => run_loop($none_allowed(str_in(a0))), 1),
  "edge": run_lib((a0) => run_loop($edge(str_in(a0))), 1),
  "clean": run_lib((a0) => str_out(run_loop($clean(str_in(a0)))), 1),
  "cleaned": run_lib((a0) => str_out(run_loop($cleaned(str_in(a0)))), 1),
  "leads_space": run_lib((a0) => run_loop($leads_space(str_in(a0))), 1),
  "squeeze_put": run_lib((a0,a1,a2) => str_out(run_loop($squeeze_put(a0,str_in(a1),str_in(a2)))), 3),
  "squeeze_step": run_lib((a0,a1) => str_out(run_loop($squeeze_step(str_in(a0),str_in(a1)))), 2),
  "squeezed": run_lib((a0) => str_out(run_loop($squeezed(str_in(a0)))), 1),
  "lstrip_pick": run_lib((a0,a1,a2,a3) => str_out(run_loop($lstrip_pick(a0,str_in(a1),str_in(a2),str_in(a3)))), 4),
  "lstrip": run_lib((a0) => str_out(run_loop($lstrip(str_in(a0)))), 1),
  "width_of": run_lib((a0,a1,a2) => run_loop($width_of(a0,a1,a2)), 3),
  "width": run_lib((a0) => run_loop($width(str_in(a0))), 1),
  "bytes": run_lib((a0) => run_loop($bytes(str_in(a0))), 1),
  "take_put": run_lib((a0,a1,a2) => str_out(run_loop($take_put(a0,str_in(a1),str_in(a2)))), 3),
  "take": run_lib((a0,a1) => str_out(run_loop($take(str_in(a0),nat_in(a1)))), 2),
  "rstrip_end": run_lib((a0,a1) => str_out(run_loop($rstrip_end(a0,str_in(a1)))), 2),
  "rstrip_put": run_lib((a0,a1) => str_out(run_loop($rstrip_put(str_in(a0),str_in(a1)))), 2),
  "rstrip": run_lib((a0) => str_out(run_loop($rstrip(str_in(a0)))), 1),
  "long_step": run_lib((a0,a1) => run_loop($long_step(a0,a1)), 2),
  "long": run_lib((a0,a1) => run_loop($long(str_in(a0),nat_in(a1))), 2),
  "prefixed": run_lib((a0) => str_out(run_loop($prefixed(str_in(a0)))), 1),
  "final": run_lib((a0,a1) => str_out(run_loop($final(a0,str_in(a1)))), 2),
  "named": run_lib((a0) => str_out(run_loop($named(str_in(a0)))), 1),
  "starts_ok": run_lib((a0) => run_loop($starts_ok(str_in(a0))), 1),
  "ends_ok": run_lib((a0) => run_loop($ends_ok(str_in(a0))), 1),
  "name": run_lib((a0) => str_out(run_loop($name(str_in(a0)))), 1),
};
