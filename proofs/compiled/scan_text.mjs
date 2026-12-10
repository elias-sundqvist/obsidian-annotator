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

function $area_start(_span_0) {
  const _start_0 = _span_0["start"];
  return _start_0;
}

function $area_size(_span_0) {
  const _size_0 = _span_0["size"];
  return _size_0;
}

function $area_far(_span_0) {
  const _start_0 = _span_0["start"];
  const _size_0 = _span_0["size"];
  return nat_chk(_start_0 + _size_0);
}

function $area_within(_full_0, _span_0) {
  return $Nat_is_ge(_full_0, $$area_far(_span_0));
}

function $area_between(_a_0, _b_0) {
  const _x_0 = (_a_0 > _b_0 ? _a_0 : _b_0);
  const _x_1 = (_a_0 < _b_0 ? _a_0 : _b_0);
  return {$: "Span", "start": (_a_0 < _b_0 ? _a_0 : _b_0), "size": (_x_0 < _x_1 ? 0 : _x_0 - _x_1)};
}

function $area_span(_full_0, _a_0, _b_0) {
  return $area_between((_a_0 < _full_0 ? _a_0 : _full_0), (_b_0 < _full_0 ? _b_0 : _full_0));
}

function $area_later(_full_0, _span_0, _by_0) {
  const _start_0 = _span_0["start"];
  const _size_0 = _span_0["size"];
  const _x_0 = nat_chk(_start_0 + _by_0);
  const _x_1 = (_full_0 < _size_0 ? 0 : _full_0 - _size_0);
  return {$: "Span", "start": (_x_0 < _x_1 ? _x_0 : _x_1), "size": _size_0};
}

function $area_earlier(_span_0, _by_0) {
  const _start_0 = _span_0["start"];
  const _size_0 = _span_0["size"];
  return {$: "Span", "start": (_start_0 < _by_0 ? 0 : _start_0 - _by_0), "size": _size_0};
}

function $area_grow(_full_0, _span_0, _by_0) {
  const _start_0 = _span_0["start"];
  const _size_0 = _span_0["size"];
  const _x_0 = nat_chk(_size_0 + _by_0);
  const _x_1 = (_full_0 < _start_0 ? 0 : _full_0 - _start_0);
  return {$: "Span", "start": _start_0, "size": (_x_0 < _x_1 ? _x_0 : _x_1)};
}

function $area_shrink(_least_0, _span_0, _by_0) {
  const _start_0 = _span_0["start"];
  const _size_0 = _span_0["size"];
  const _x_0 = (_size_0 < _by_0 ? 0 : _size_0 - _by_0);
  const _x_1 = (_x_0 > _least_0 ? _x_0 : _least_0);
  return {$: "Span", "start": _start_0, "size": (_size_0 < _x_1 ? _size_0 : _x_1)};
}

function $area_roomy(_least_0, _span_0) {
  return $Nat_is_ge($$area_size(_span_0), _least_0);
}

function $area_make(_page_0, _across_0, _down_0, _ok_0) {
  const _x_0 = _across_0["start"];
  const _w_0 = _across_0["size"];
  const _y_0 = _down_0["start"];
  const _h_0 = _down_0["size"];
  if (_ok_0) {
    return {$: "Some", "value": {$: "Area", "page": _page_0, "x": _x_0, "y": _y_0, "w": _w_0, "h": _h_0}};
  } else {
    return {$: "None"};
  }
}

function $area_accepts(_least_0, _page_0, _across_0, _down_0) {
  return $Bool_and($$Nat_is_ge(_page_0, 1), $$Bool_and($$area_roomy(_least_0, _across_0), $$area_roomy(_least_0, _down_0)));
}

function $area_frame(_least_0, _page_0, _across_0, _down_0) {
  return $area_make(_page_0, _across_0, _down_0, $$area_accepts(_least_0, _page_0, _across_0, _down_0));
}

function $area_fit(_full_0, _least_0, _page_0, _ax_0, _ay_0, _bx_0, _by_0) {
  return $area_frame(_least_0, _page_0, $$area_span(_full_0, _ax_0, _bx_0), $$area_span(_full_0, _ay_0, _by_0));
}

function $area_valid(_full_0, _area_0) {
  const _page_0 = _area_0["page"];
  const _x_0 = _area_0["x"];
  const _y_0 = _area_0["y"];
  const _w_0 = _area_0["w"];
  const _h_0 = _area_0["h"];
  return $Bool_and($$Nat_is_ge(_page_0, 1), $$Bool_and($$Nat_is_ge(_w_0, 1), $$Bool_and($$Nat_is_ge(_h_0, 1), $$Bool_and($$area_within(_full_0, {$: "Span", "start": _x_0, "size": _w_0}), $$area_within(_full_0, {$: "Span", "start": _y_0, "size": _h_0})))));
}

function $area_sound(_full_0, _found_0) {
  if (_found_0.$ === "None") {
    return true;
  } else {
    const _area_0 = _found_0["value"];
    return $area_valid(_full_0, _area_0);
  }
}

function $area_corner(_area_0) {
  const _x_0 = _area_0["x"];
  const _y_0 = _area_0["y"];
  return {$: "Point", "across": _x_0, "down": _y_0};
}

function $area_extent(_area_0) {
  const _w_0 = _area_0["w"];
  const _h_0 = _area_0["h"];
  return {$: "Point", "across": _w_0, "down": _h_0};
}

function $area_moved(_full_0, _area_0, _way_0, _by_0) {
  const _page_0 = _area_0["page"];
  const _x_0 = _area_0["x"];
  const _y_0 = _area_0["y"];
  const _w_0 = _area_0["w"];
  const _h_0 = _area_0["h"];
  if (_way_0.$ === "Left") {
    return {$: "Area", "page": _page_0, "x": $$area_start($$area_earlier({$: "Span", "start": _x_0, "size": _w_0}, _by_0)), "y": _y_0, "w": _w_0, "h": _h_0};
  } else if (_way_0.$ === "Right") {
    return {$: "Area", "page": _page_0, "x": $$area_start($$area_later(_full_0, {$: "Span", "start": _x_0, "size": _w_0}, _by_0)), "y": _y_0, "w": _w_0, "h": _h_0};
  } else if (_way_0.$ === "Up") {
    return {$: "Area", "page": _page_0, "x": _x_0, "y": $$area_start($$area_earlier({$: "Span", "start": _y_0, "size": _h_0}, _by_0)), "w": _w_0, "h": _h_0};
  } else {
    return {$: "Area", "page": _page_0, "x": _x_0, "y": $$area_start($$area_later(_full_0, {$: "Span", "start": _y_0, "size": _h_0}, _by_0)), "w": _w_0, "h": _h_0};
  }
}

function $area_resized(_full_0, _least_0, _area_0, _way_0, _by_0) {
  const _page_0 = _area_0["page"];
  const _x_0 = _area_0["x"];
  const _y_0 = _area_0["y"];
  const _w_0 = _area_0["w"];
  const _h_0 = _area_0["h"];
  if (_way_0.$ === "Left") {
    return {$: "Area", "page": _page_0, "x": _x_0, "y": _y_0, "w": $$area_size($$area_shrink(_least_0, {$: "Span", "start": _x_0, "size": _w_0}, _by_0)), "h": _h_0};
  } else if (_way_0.$ === "Right") {
    return {$: "Area", "page": _page_0, "x": _x_0, "y": _y_0, "w": $$area_size($$area_grow(_full_0, {$: "Span", "start": _x_0, "size": _w_0}, _by_0)), "h": _h_0};
  } else if (_way_0.$ === "Up") {
    return {$: "Area", "page": _page_0, "x": _x_0, "y": _y_0, "w": _w_0, "h": $$area_size($$area_shrink(_least_0, {$: "Span", "start": _y_0, "size": _h_0}, _by_0))};
  } else {
    return {$: "Area", "page": _page_0, "x": _x_0, "y": _y_0, "w": _w_0, "h": $$area_size($$area_grow(_full_0, {$: "Span", "start": _y_0, "size": _h_0}, _by_0))};
  }
}

function $area_pick(_ok_0, _old_0, _new_0) {
  if (_ok_0) {
    return _new_0;
  } else {
    return _old_0;
  }
}

function $area_guard(_full_0, _old_0, _new_0) {
  return $area_pick($$area_valid(_full_0, _new_0), _old_0, _new_0);
}

function $area_move(_full_0, _area_0, _way_0, _by_0) {
  return $area_guard(_full_0, _area_0, $$area_moved(_full_0, _area_0, _way_0, _by_0));
}

function $area_resize(_full_0, _least_0, _area_0, _way_0, _by_0) {
  return $area_guard(_full_0, _area_0, $$area_resized(_full_0, _least_0, _area_0, _way_0, _by_0));
}

function $keep(_index_0, _sure_0, _believed_0, _found_0, _rest_0) {
  if (_believed_0) {
    if (_found_0.$ === "Some") {
      const _area_0 = _found_0["value"];
      return {$: "Con", "head": {$: "Kept", "index": _index_0, "sure": _sure_0, "area": _area_0}, "tail": _rest_0};
    } else {
      return _rest_0;
    }
  } else {
    return _rest_0;
  }
}

function $sift(_full_0, _floor_0, _page_0, _seen_0) {
  if (_seen_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _seen_0["head"];
    const _index_0 = _t_0["index"];
    const _sure_0 = _t_0["sure"];
    const _ax_0 = _t_0["ax"];
    const _ay_0 = _t_0["ay"];
    const _bx_0 = _t_0["bx"];
    const _by_0 = _t_0["by"];
    const _rest_0 = _seen_0["tail"];
    return $keep(_index_0, _sure_0, $$Nat_is_ge(_sure_0, _floor_0), $$area_fit(_full_0, 1, _page_0, _ax_0, _ay_0, _bx_0, _by_0), $$sift(_full_0, _floor_0, _page_0, _rest_0));
  }
}

function $sound(_full_0, _floor_0, _words_0) {
  if (_words_0.$ === "Nil") {
    return true;
  } else {
    const _t_0 = _words_0["head"];
    const _sure_0 = _t_0["sure"];
    const _area_0 = _t_0["area"];
    const _rest_0 = _words_0["tail"];
    return $Bool_and($$Nat_is_ge(_sure_0, _floor_0), $$Bool_and($$area_valid(_full_0, _area_0), $$sound(_full_0, _floor_0, _rest_0)));
  }
}

function $first(_most_0, _words_0) {
  if (_most_0 == 0) {
    return {$: "Nil"};
  } else {
    const _less_0 = (_most_0 - 1);
    if (_words_0.$ === "Nil") {
      return {$: "Nil"};
    } else {
      const _word_0 = _words_0["head"];
      const _rest_0 = _words_0["tail"];
      return {$: "Con", "head": _word_0, "tail": $$first(_less_0, _rest_0)};
    }
  }
}

function $count(_words_0) {
  if (_words_0.$ === "Nil") {
    return 0;
  } else {
    const _rest_0 = _words_0["tail"];
    return nat_chk($$count(_rest_0) + 1);
  }
}

function $twice(_n_0) {
  return nat_chk(_n_0 + _n_0);
}

function $amid(_over_0, _span_0) {
  const _from_0 = _over_0["start"];
  const _reach_0 = _over_0["size"];
  const _start_0 = _span_0["start"];
  const _size_0 = _span_0["size"];
  const _x_0 = $$twice(_start_0);
  const _x_1 = $$twice(_start_0);
  return $Bool_and($$Nat_is_ge(nat_chk(_x_0 + _size_0), $$twice(_from_0)), $$Nat_is_ge($$twice(nat_chk(_from_0 + _reach_0)), nat_chk(_x_1 + _size_0)));
}

function $covers(_box_0, _word_0) {
  const _bx_0 = _box_0["x"];
  const _by_0 = _box_0["y"];
  const _bw_0 = _box_0["w"];
  const _bh_0 = _box_0["h"];
  const _x_0 = _word_0["x"];
  const _y_0 = _word_0["y"];
  const _w_0 = _word_0["w"];
  const _h_0 = _word_0["h"];
  return $Bool_and($$amid({$: "Span", "start": _bx_0, "size": _bw_0}, {$: "Span", "start": _x_0, "size": _w_0}), $$amid({$: "Span", "start": _by_0, "size": _bh_0}, {$: "Span", "start": _y_0, "size": _h_0}));
}

function $clear(_boxes_0, _word_0) {
  if (_boxes_0.$ === "Nil") {
    return true;
  } else {
    const _box_0 = _boxes_0["head"];
    const _rest_0 = _boxes_0["tail"];
    return $Bool_and($$Bool_not($$covers(_box_0, _word_0)), $$clear(_rest_0, _word_0));
  }
}

function $held(_ok_0, _word_0, _rest_0) {
  if (_ok_0) {
    return {$: "Con", "head": _word_0, "tail": _rest_0};
  } else {
    return _rest_0;
  }
}

function $apart(_boxes_0, _words_0) {
  if (_words_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _words_0["head"];
    const _index_0 = _t_0["index"];
    const _sure_0 = _t_0["sure"];
    const _area_0 = _t_0["area"];
    const _rest_0 = _words_0["tail"];
    return $held($$clear(_boxes_0, _area_0), {$: "Kept", "index": _index_0, "sure": _sure_0, "area": _area_0}, $$apart(_boxes_0, _rest_0));
  }
}

function $all_clear(_boxes_0, _words_0) {
  if (_words_0.$ === "Nil") {
    return true;
  } else {
    const _t_0 = _words_0["head"];
    const _area_0 = _t_0["area"];
    const _rest_0 = _words_0["tail"];
    return $Bool_and($$clear(_boxes_0, _area_0), $$all_clear(_boxes_0, _rest_0));
  }
}

function $Nat_is_ge(_a_0, _b_0) {
  return $Cmp_is_ge(cmp_new(_a_0, _b_0));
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

function $Cmp_is_ge(_c_0) {
  if (_c_0.$ === "LT") {
    return false;
  } else {
    return true;
  }
}

const $$area_far = $area_far;
const $$area_size = $area_size;
const $$Nat_is_ge = $Nat_is_ge;
const $$area_roomy = $area_roomy;
const $$Bool_and = $Bool_and;
const $$area_accepts = $area_accepts;
const $$area_span = $area_span;
const $$area_within = $area_within;
const $$area_earlier = $area_earlier;
const $$area_start = $area_start;
const $$area_later = $area_later;
const $$area_shrink = $area_shrink;
const $$area_grow = $area_grow;
const $$area_valid = $area_valid;
const $$area_moved = $area_moved;
const $$area_resized = $area_resized;
const $$area_fit = $area_fit;
const $$sift = $sift;
const $$sound = $sound;
const $$first = $first;
const $$count = $count;
const $$twice = $twice;
const $$amid = $amid;
const $$covers = $covers;
const $$Bool_not = $Bool_not;
const $$clear = $clear;
const $$apart = $apart;
const $$all_clear = $all_clear;export default {
  "area:start": run_lib((a0) => run_loop($area_start(a0)), 1),
  "area:size": run_lib((a0) => run_loop($area_size(a0)), 1),
  "area:far": run_lib((a0) => run_loop($area_far(a0)), 1),
  "area:within": run_lib((a0,a1) => run_loop($area_within(nat_in(a0),a1)), 2),
  "area:between": run_lib((a0,a1) => run_loop($area_between(nat_in(a0),nat_in(a1))), 2),
  "area:span": run_lib((a0,a1,a2) => run_loop($area_span(nat_in(a0),nat_in(a1),nat_in(a2))), 3),
  "area:later": run_lib((a0,a1,a2) => run_loop($area_later(nat_in(a0),a1,nat_in(a2))), 3),
  "area:earlier": run_lib((a0,a1) => run_loop($area_earlier(a0,nat_in(a1))), 2),
  "area:grow": run_lib((a0,a1,a2) => run_loop($area_grow(nat_in(a0),a1,nat_in(a2))), 3),
  "area:shrink": run_lib((a0,a1,a2) => run_loop($area_shrink(nat_in(a0),a1,nat_in(a2))), 3),
  "area:roomy": run_lib((a0,a1) => run_loop($area_roomy(nat_in(a0),a1)), 2),
  "area:make": run_lib((a0,a1,a2,a3) => run_loop($area_make(nat_in(a0),a1,a2,a3)), 4),
  "area:accepts": run_lib((a0,a1,a2,a3) => run_loop($area_accepts(nat_in(a0),nat_in(a1),a2,a3)), 4),
  "area:frame": run_lib((a0,a1,a2,a3) => run_loop($area_frame(nat_in(a0),nat_in(a1),a2,a3)), 4),
  "area:fit": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($area_fit(nat_in(a0),nat_in(a1),nat_in(a2),nat_in(a3),nat_in(a4),nat_in(a5),nat_in(a6))), 7),
  "area:valid": run_lib((a0,a1) => run_loop($area_valid(nat_in(a0),a1)), 2),
  "area:sound": run_lib((a0,a1) => run_loop($area_sound(nat_in(a0),a1)), 2),
  "area:corner": run_lib((a0) => run_loop($area_corner(a0)), 1),
  "area:extent": run_lib((a0) => run_loop($area_extent(a0)), 1),
  "area:moved": run_lib((a0,a1,a2,a3) => run_loop($area_moved(nat_in(a0),a1,a2,nat_in(a3))), 4),
  "area:resized": run_lib((a0,a1,a2,a3,a4) => run_loop($area_resized(nat_in(a0),nat_in(a1),a2,a3,nat_in(a4))), 5),
  "area:pick": run_lib((a0,a1,a2) => run_loop($area_pick(a0,a1,a2)), 3),
  "area:guard": run_lib((a0,a1,a2) => run_loop($area_guard(nat_in(a0),a1,a2)), 3),
  "area:move": run_lib((a0,a1,a2,a3) => run_loop($area_move(nat_in(a0),a1,a2,nat_in(a3))), 4),
  "area:resize": run_lib((a0,a1,a2,a3,a4) => run_loop($area_resize(nat_in(a0),nat_in(a1),a2,a3,nat_in(a4))), 5),
  "keep": run_lib((a0,a1,a2,a3,a4) => run_loop($keep(nat_in(a0),nat_in(a1),a2,a3,a4)), 5),
  "sift": run_lib((a0,a1,a2,a3) => run_loop($sift(nat_in(a0),nat_in(a1),nat_in(a2),a3)), 4),
  "sound": run_lib((a0,a1,a2) => run_loop($sound(nat_in(a0),nat_in(a1),a2)), 3),
  "first": run_lib((a0,a1) => run_loop($first(nat_in(a0),a1)), 2),
  "count": run_lib((a0) => run_loop($count(a0)), 1),
  "twice": run_lib((a0) => run_loop($twice(nat_in(a0))), 1),
  "amid": run_lib((a0,a1) => run_loop($amid(a0,a1)), 2),
  "covers": run_lib((a0,a1) => run_loop($covers(a0,a1)), 2),
  "clear": run_lib((a0,a1) => run_loop($clear(a0,a1)), 2),
  "held": run_lib((a0,a1,a2) => run_loop($held(a0,a1,a2)), 3),
  "apart": run_lib((a0,a1) => run_loop($apart(a0,a1)), 2),
  "all_clear": run_lib((a0,a1) => run_loop($all_clear(a0,a1)), 2),
};
