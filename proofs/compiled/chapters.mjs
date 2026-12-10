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

function $add(_xs_0, _ys_0) {
  if (_xs_0.$ === "Nil") {
    return _ys_0;
  } else {
    const _head_0 = _xs_0["head"];
    const _rest_0 = _xs_0["tail"];
    return {$: "Con", "head": _head_0, "tail": $$add(_rest_0, _ys_0)};
  }
}

function $join(_xs_0, _ys_0) {
  if (_xs_0.$ === "Nil") {
    return _ys_0;
  } else {
    const _head_0 = _xs_0["head"];
    const _rest_0 = _xs_0["tail"];
    return {$: "Con", "head": _head_0, "tail": $$join(_rest_0, _ys_0)};
  }
}

function $piece(_quiet_0) {
  if (_quiet_0.$ === "Waiting") {
    const _id_0 = _quiet_0["id"];
    return {$: "Waits", "id": _id_0};
  } else {
    const _id_1 = _quiet_0["id"];
    return {$: "Follows", "id": _id_1};
  }
}

function $pieces(_quiets_0) {
  if (_quiets_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _head_0 = _quiets_0["head"];
    const _rest_0 = _quiets_0["tail"];
    return {$: "Con", "head": $$piece(_head_0), "tail": $$pieces(_rest_0)};
  }
}

function $opened(_id_0, _follows_0, _waits_0, _done_0) {
  if (_done_0.$ === "Nil") {
    return {$: "Scan", "follows": {$: "Nil"}, "waits": {$: "Nil"}, "done": {$: "Con", "head": {$: "Chapter", "lead": {$: "Nil"}, "open": _id_0, "tail": $$add(_follows_0, _waits_0)}, "tail": {$: "Nil"}}};
  } else {
    const _t_0 = _done_0["head"];
    const _lead_0 = _t_0["lead"];
    const _open_0 = _t_0["open"];
    const _tail_0 = _t_0["tail"];
    const _more_0 = _done_0["tail"];
    return {$: "Scan", "follows": {$: "Nil"}, "waits": {$: "Nil"}, "done": {$: "Con", "head": {$: "Chapter", "lead": {$: "Nil"}, "open": _id_0, "tail": _follows_0}, "tail": {$: "Con", "head": {$: "Chapter", "lead": $$add(_waits_0, _lead_0), "open": _open_0, "tail": _tail_0}, "tail": _more_0}}};
  }
}

function $step(_piece_0, _scan_0) {
  if (_piece_0.$ === "Opens") {
    const _id_0 = _piece_0["id"];
    const _follows_0 = _scan_0["follows"];
    const _waits_0 = _scan_0["waits"];
    const _done_0 = _scan_0["done"];
    return $opened(_id_0, _follows_0, _waits_0, _done_0);
  } else if (_piece_0.$ === "Waits") {
    const _id_1 = _piece_0["id"];
    const _follows_1 = _scan_0["follows"];
    const _waits_1 = _scan_0["waits"];
    const _done_1 = _scan_0["done"];
    return {$: "Scan", "follows": {$: "Nil"}, "waits": {$: "Con", "head": {$: "Waiting", "id": _id_1}, "tail": $$add(_follows_1, _waits_1)}, "done": _done_1};
  } else {
    const _id_2 = _piece_0["id"];
    const _follows_2 = _scan_0["follows"];
    const _waits_2 = _scan_0["waits"];
    const _done_2 = _scan_0["done"];
    return {$: "Scan", "follows": {$: "Con", "head": {$: "Following", "id": _id_2}, "tail": _follows_2}, "waits": _waits_2, "done": _done_2};
  }
}

function $scan_onto(_row_0, _start_0) {
  if (_row_0.$ === "Nil") {
    return _start_0;
  } else {
    const _head_0 = _row_0["head"];
    const _rest_0 = _row_0["tail"];
    return $step(_head_0, $$scan_onto(_rest_0, _start_0));
  }
}

function $scan(_row_0) {
  return $scan_onto(_row_0, {$: "Scan", "follows": {$: "Nil"}, "waits": {$: "Nil"}, "done": {$: "Nil"}});
}

function $finish(_scan_0) {
  const _follows_0 = _scan_0["follows"];
  const _waits_0 = _scan_0["waits"];
  const _t_0 = _scan_0["done"];
  if (_t_0.$ === "Nil") {
    return {$: "Loose", "pieces": $$add(_follows_0, _waits_0)};
  } else {
    const _t_1 = _t_0["head"];
    const _lead_0 = _t_1["lead"];
    const _open_0 = _t_1["open"];
    const _tail_0 = _t_1["tail"];
    const _more_0 = _t_0["tail"];
    return {$: "Chapters", "list": {$: "Con", "head": {$: "Chapter", "lead": $$add(_follows_0, $$add(_waits_0, _lead_0)), "open": _open_0, "tail": _tail_0}, "tail": _more_0}};
  }
}

function $gather(_row_0) {
  return $finish($$scan(_row_0));
}

function $flat(_chapters_0) {
  if (_chapters_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _chapters_0["head"];
    const _lead_0 = _t_0["lead"];
    const _open_0 = _t_0["open"];
    const _tail_0 = _t_0["tail"];
    const _more_0 = _chapters_0["tail"];
    return $join($$pieces(_lead_0), {$: "Con", "head": {$: "Opens", "id": _open_0}, "tail": $$join($$pieces(_tail_0), $$flat(_more_0))});
  }
}

function $spread(_gathered_0) {
  if (_gathered_0.$ === "Chapters") {
    const _list_0 = _gathered_0["list"];
    return $flat(_list_0);
  } else {
    const _quiets_0 = _gathered_0["pieces"];
    return $pieces(_quiets_0);
  }
}

function $opens($0) {
  for (;;) {
    {
      const _row_0 = $0;
      if (_row_0.$ === "Nil") {
        return 0;
      } else {
        const _t_0 = _row_0["head"];
        if (_t_0.$ === "Opens") {
          const _rest_0 = _row_0["tail"];
          return nat_chk($$opens(_rest_0) + 1);
        } else if (_t_0.$ === "Waits") {
          const _rest_1 = _row_0["tail"];
          $0 = _rest_1;
          continue;
        } else {
          const _rest_2 = _row_0["tail"];
          $0 = _rest_2;
          continue;
        }
      }
    }
  }
}

function $count(_gathered_0) {
  if (_gathered_0.$ === "Chapters") {
    const _list_0 = _gathered_0["list"];
    return $List_length(_list_0);
  } else {
    return 0;
  }
}

function $List_length(_xs_0) {
  if (_xs_0.$ === "Nil") {
    return 0;
  } else {
    const _t_0 = _xs_0["tail"];
    return nat_chk($$List_length(_t_0) + 1);
  }
}

const $$add = $add;
const $$join = $join;
const $$piece = $piece;
const $$pieces = $pieces;
const $$scan_onto = $scan_onto;
const $$scan = $scan;
const $$flat = $flat;
const $$opens = $opens;
const $$List_length = $List_length;export default {
  "add": run_lib((a0,a1) => run_loop($add(a0,a1)), 2),
  "join": run_lib((a0,a1) => run_loop($join(a0,a1)), 2),
  "piece": run_lib((a0) => run_loop($piece(a0)), 1),
  "pieces": run_lib((a0) => run_loop($pieces(a0)), 1),
  "opened": run_lib((a0,a1,a2,a3) => run_loop($opened(nat_in(a0),a1,a2,a3)), 4),
  "step": run_lib((a0,a1) => run_loop($step(a0,a1)), 2),
  "scan_onto": run_lib((a0,a1) => run_loop($scan_onto(a0,a1)), 2),
  "scan": run_lib((a0) => run_loop($scan(a0)), 1),
  "finish": run_lib((a0) => run_loop($finish(a0)), 1),
  "gather": run_lib((a0) => run_loop($gather(a0)), 1),
  "flat": run_lib((a0) => run_loop($flat(a0)), 1),
  "spread": run_lib((a0) => run_loop($spread(a0)), 1),
  "opens": run_lib((a0) => run_loop($opens(a0)), 1),
  "count": run_lib((a0) => run_loop($count(a0)), 1),
};
