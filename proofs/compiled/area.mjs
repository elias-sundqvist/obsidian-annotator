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

function $start(_span_0) {
  const _start_0 = _span_0["start"];
  return _start_0;
}

function $size(_span_0) {
  const _size_0 = _span_0["size"];
  return _size_0;
}

function $far(_span_0) {
  const _start_0 = _span_0["start"];
  const _size_0 = _span_0["size"];
  return nat_chk(_start_0 + _size_0);
}

function $within(_full_0, _span_0) {
  return $Nat_is_ge(_full_0, $$far(_span_0));
}

function $between(_a_0, _b_0) {
  const _x_0 = (_a_0 > _b_0 ? _a_0 : _b_0);
  const _x_1 = (_a_0 < _b_0 ? _a_0 : _b_0);
  return {$: "Span", "start": (_a_0 < _b_0 ? _a_0 : _b_0), "size": (_x_0 < _x_1 ? 0 : _x_0 - _x_1)};
}

function $span(_full_0, _a_0, _b_0) {
  return $between((_a_0 < _full_0 ? _a_0 : _full_0), (_b_0 < _full_0 ? _b_0 : _full_0));
}

function $later(_full_0, _span_0, _by_0) {
  const _start_0 = _span_0["start"];
  const _size_0 = _span_0["size"];
  const _x_0 = nat_chk(_start_0 + _by_0);
  const _x_1 = (_full_0 < _size_0 ? 0 : _full_0 - _size_0);
  return {$: "Span", "start": (_x_0 < _x_1 ? _x_0 : _x_1), "size": _size_0};
}

function $earlier(_span_0, _by_0) {
  const _start_0 = _span_0["start"];
  const _size_0 = _span_0["size"];
  return {$: "Span", "start": (_start_0 < _by_0 ? 0 : _start_0 - _by_0), "size": _size_0};
}

function $grow(_full_0, _span_0, _by_0) {
  const _start_0 = _span_0["start"];
  const _size_0 = _span_0["size"];
  const _x_0 = nat_chk(_size_0 + _by_0);
  const _x_1 = (_full_0 < _start_0 ? 0 : _full_0 - _start_0);
  return {$: "Span", "start": _start_0, "size": (_x_0 < _x_1 ? _x_0 : _x_1)};
}

function $shrink(_least_0, _span_0, _by_0) {
  const _start_0 = _span_0["start"];
  const _size_0 = _span_0["size"];
  const _x_0 = (_size_0 < _by_0 ? 0 : _size_0 - _by_0);
  const _x_1 = (_x_0 > _least_0 ? _x_0 : _least_0);
  return {$: "Span", "start": _start_0, "size": (_size_0 < _x_1 ? _size_0 : _x_1)};
}

function $roomy(_least_0, _span_0) {
  return $Nat_is_ge($$size(_span_0), _least_0);
}

function $make(_page_0, _across_0, _down_0, _ok_0) {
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

function $accepts(_least_0, _page_0, _across_0, _down_0) {
  return $Bool_and($$Nat_is_ge(_page_0, 1), $$Bool_and($$roomy(_least_0, _across_0), $$roomy(_least_0, _down_0)));
}

function $frame(_least_0, _page_0, _across_0, _down_0) {
  return $make(_page_0, _across_0, _down_0, $$accepts(_least_0, _page_0, _across_0, _down_0));
}

function $fit(_full_0, _least_0, _page_0, _ax_0, _ay_0, _bx_0, _by_0) {
  return $frame(_least_0, _page_0, $$span(_full_0, _ax_0, _bx_0), $$span(_full_0, _ay_0, _by_0));
}

function $valid(_full_0, _area_0) {
  const _page_0 = _area_0["page"];
  const _x_0 = _area_0["x"];
  const _y_0 = _area_0["y"];
  const _w_0 = _area_0["w"];
  const _h_0 = _area_0["h"];
  return $Bool_and($$Nat_is_ge(_page_0, 1), $$Bool_and($$Nat_is_ge(_w_0, 1), $$Bool_and($$Nat_is_ge(_h_0, 1), $$Bool_and($$within(_full_0, {$: "Span", "start": _x_0, "size": _w_0}), $$within(_full_0, {$: "Span", "start": _y_0, "size": _h_0})))));
}

function $sound(_full_0, _found_0) {
  if (_found_0.$ === "None") {
    return true;
  } else {
    const _area_0 = _found_0["value"];
    return $valid(_full_0, _area_0);
  }
}

function $corner(_area_0) {
  const _x_0 = _area_0["x"];
  const _y_0 = _area_0["y"];
  return {$: "Point", "across": _x_0, "down": _y_0};
}

function $extent(_area_0) {
  const _w_0 = _area_0["w"];
  const _h_0 = _area_0["h"];
  return {$: "Point", "across": _w_0, "down": _h_0};
}

function $moved(_full_0, _area_0, _way_0, _by_0) {
  const _page_0 = _area_0["page"];
  const _x_0 = _area_0["x"];
  const _y_0 = _area_0["y"];
  const _w_0 = _area_0["w"];
  const _h_0 = _area_0["h"];
  if (_way_0.$ === "Left") {
    return {$: "Area", "page": _page_0, "x": $$start($$earlier({$: "Span", "start": _x_0, "size": _w_0}, _by_0)), "y": _y_0, "w": _w_0, "h": _h_0};
  } else if (_way_0.$ === "Right") {
    return {$: "Area", "page": _page_0, "x": $$start($$later(_full_0, {$: "Span", "start": _x_0, "size": _w_0}, _by_0)), "y": _y_0, "w": _w_0, "h": _h_0};
  } else if (_way_0.$ === "Up") {
    return {$: "Area", "page": _page_0, "x": _x_0, "y": $$start($$earlier({$: "Span", "start": _y_0, "size": _h_0}, _by_0)), "w": _w_0, "h": _h_0};
  } else {
    return {$: "Area", "page": _page_0, "x": _x_0, "y": $$start($$later(_full_0, {$: "Span", "start": _y_0, "size": _h_0}, _by_0)), "w": _w_0, "h": _h_0};
  }
}

function $resized(_full_0, _least_0, _area_0, _way_0, _by_0) {
  const _page_0 = _area_0["page"];
  const _x_0 = _area_0["x"];
  const _y_0 = _area_0["y"];
  const _w_0 = _area_0["w"];
  const _h_0 = _area_0["h"];
  if (_way_0.$ === "Left") {
    return {$: "Area", "page": _page_0, "x": _x_0, "y": _y_0, "w": $$size($$shrink(_least_0, {$: "Span", "start": _x_0, "size": _w_0}, _by_0)), "h": _h_0};
  } else if (_way_0.$ === "Right") {
    return {$: "Area", "page": _page_0, "x": _x_0, "y": _y_0, "w": $$size($$grow(_full_0, {$: "Span", "start": _x_0, "size": _w_0}, _by_0)), "h": _h_0};
  } else if (_way_0.$ === "Up") {
    return {$: "Area", "page": _page_0, "x": _x_0, "y": _y_0, "w": _w_0, "h": $$size($$shrink(_least_0, {$: "Span", "start": _y_0, "size": _h_0}, _by_0))};
  } else {
    return {$: "Area", "page": _page_0, "x": _x_0, "y": _y_0, "w": _w_0, "h": $$size($$grow(_full_0, {$: "Span", "start": _y_0, "size": _h_0}, _by_0))};
  }
}

function $pick(_ok_0, _old_0, _new_0) {
  if (_ok_0) {
    return _new_0;
  } else {
    return _old_0;
  }
}

function $guard(_full_0, _old_0, _new_0) {
  return $pick($$valid(_full_0, _new_0), _old_0, _new_0);
}

function $move(_full_0, _area_0, _way_0, _by_0) {
  return $guard(_full_0, _area_0, $$moved(_full_0, _area_0, _way_0, _by_0));
}

function $resize(_full_0, _least_0, _area_0, _way_0, _by_0) {
  return $guard(_full_0, _area_0, $$resized(_full_0, _least_0, _area_0, _way_0, _by_0));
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

function $Cmp_is_ge(_c_0) {
  if (_c_0.$ === "LT") {
    return false;
  } else {
    return true;
  }
}

const $$far = $far;
const $$size = $size;
const $$Nat_is_ge = $Nat_is_ge;
const $$roomy = $roomy;
const $$Bool_and = $Bool_and;
const $$accepts = $accepts;
const $$span = $span;
const $$within = $within;
const $$earlier = $earlier;
const $$start = $start;
const $$later = $later;
const $$shrink = $shrink;
const $$grow = $grow;
const $$valid = $valid;
const $$moved = $moved;
const $$resized = $resized;export default {
  "start": run_lib((a0) => run_loop($start(a0)), 1),
  "size": run_lib((a0) => run_loop($size(a0)), 1),
  "far": run_lib((a0) => run_loop($far(a0)), 1),
  "within": run_lib((a0,a1) => run_loop($within(nat_in(a0),a1)), 2),
  "between": run_lib((a0,a1) => run_loop($between(nat_in(a0),nat_in(a1))), 2),
  "span": run_lib((a0,a1,a2) => run_loop($span(nat_in(a0),nat_in(a1),nat_in(a2))), 3),
  "later": run_lib((a0,a1,a2) => run_loop($later(nat_in(a0),a1,nat_in(a2))), 3),
  "earlier": run_lib((a0,a1) => run_loop($earlier(a0,nat_in(a1))), 2),
  "grow": run_lib((a0,a1,a2) => run_loop($grow(nat_in(a0),a1,nat_in(a2))), 3),
  "shrink": run_lib((a0,a1,a2) => run_loop($shrink(nat_in(a0),a1,nat_in(a2))), 3),
  "roomy": run_lib((a0,a1) => run_loop($roomy(nat_in(a0),a1)), 2),
  "make": run_lib((a0,a1,a2,a3) => run_loop($make(nat_in(a0),a1,a2,a3)), 4),
  "accepts": run_lib((a0,a1,a2,a3) => run_loop($accepts(nat_in(a0),nat_in(a1),a2,a3)), 4),
  "frame": run_lib((a0,a1,a2,a3) => run_loop($frame(nat_in(a0),nat_in(a1),a2,a3)), 4),
  "fit": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($fit(nat_in(a0),nat_in(a1),nat_in(a2),nat_in(a3),nat_in(a4),nat_in(a5),nat_in(a6))), 7),
  "valid": run_lib((a0,a1) => run_loop($valid(nat_in(a0),a1)), 2),
  "sound": run_lib((a0,a1) => run_loop($sound(nat_in(a0),a1)), 2),
  "corner": run_lib((a0) => run_loop($corner(a0)), 1),
  "extent": run_lib((a0) => run_loop($extent(a0)), 1),
  "moved": run_lib((a0,a1,a2,a3) => run_loop($moved(nat_in(a0),a1,a2,nat_in(a3))), 4),
  "resized": run_lib((a0,a1,a2,a3,a4) => run_loop($resized(nat_in(a0),nat_in(a1),a2,a3,nat_in(a4))), 5),
  "pick": run_lib((a0,a1,a2) => run_loop($pick(a0,a1,a2)), 3),
  "guard": run_lib((a0,a1,a2) => run_loop($guard(nat_in(a0),a1,a2)), 3),
  "move": run_lib((a0,a1,a2,a3) => run_loop($move(nat_in(a0),a1,a2,nat_in(a3))), 4),
  "resize": run_lib((a0,a1,a2,a3,a4) => run_loop($resize(nat_in(a0),nat_in(a1),a2,a3,nat_in(a4))), 5),
};
