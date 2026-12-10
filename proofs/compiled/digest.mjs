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

function $quote_line(_line_0) {
  if (_line_0 === "") {
    return ">";
  } else {
    const _head_0 = _line_0.slice(0, char_len(_line_0));
    const _tail_0 = _line_0.slice(char_len(_line_0));
    return (">" + (" " + (_head_0 + _tail_0)));
  }
}

function $unquote_line(_line_0) {
  if (_line_0 !== "") {
    const _t_0 = _line_0.slice(0, char_len(_line_0));
    const _t_1 = char_code(_t_0);
    if (_t_1 == 62) {
      const _t_2 = _line_0.slice(char_len(_line_0));
      if (_t_2 === "") {
        return {$: "Some", "value": ""};
      } else {
        const _t_3 = _t_2.slice(0, char_len(_t_2));
        const _t_4 = char_code(_t_3);
        if (_t_4 == 32) {
          const _t_5 = _t_2.slice(char_len(_t_2));
          if (_t_5 !== "") {
            const _head_0 = _t_5.slice(0, char_len(_t_5));
            const _tail_0 = _t_5.slice(char_len(_t_5));
            return {$: "Some", "value": (_head_0 + _tail_0)};
          } else {
            return {$: "None"};
          }
        } else {
          return {$: "None"};
        }
      }
    } else {
      return {$: "None"};
    }
  } else {
    return {$: "None"};
  }
}

function $quote_lines(_lines_0) {
  if (_lines_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _line_0 = _lines_0["head"];
    const _rest_0 = _lines_0["tail"];
    return {$: "Con", "head": $$quote_line(_line_0), "tail": $$quote_lines(_rest_0)};
  }
}

function $prepend(_line_0, _rest_0) {
  if (_line_0.$ === "Some") {
    const _x_0 = _line_0["value"];
    if (_rest_0.$ === "Some") {
      const _xs_0 = _rest_0["value"];
      return {$: "Some", "value": {$: "Con", "head": _x_0, "tail": _xs_0}};
    } else {
      return {$: "None"};
    }
  } else {
    return {$: "None"};
  }
}

function $unquote_lines(_lines_0) {
  if (_lines_0.$ === "Nil") {
    return {$: "Some", "value": {$: "Nil"}};
  } else {
    const _line_0 = _lines_0["head"];
    const _rest_0 = _lines_0["tail"];
    return $prepend($$unquote_line(_line_0), $$unquote_lines(_rest_0));
  }
}

function $is_break(_c_0) {
  const _x_0 = $$Char_is_eq(_c_0, "\n");
  const _x_1 = $$Char_is_eq(_c_0, "\r");
  return (_x_0 || _x_1);
}

function $flat(_hit_0, _c_0) {
  if (_hit_0) {
    return " ";
  } else {
    return _c_0;
  }
}

function $single_line(_text_0) {
  if (_text_0 === "") {
    return "";
  } else {
    const _c_0 = _text_0.slice(0, char_len(_text_0));
    const _rest_0 = _text_0.slice(char_len(_text_0));
    return ($$flat($$is_break(_c_0), _c_0) + $$single_line(_rest_0));
  }
}

function $has_break(_text_0) {
  if (_text_0 === "") {
    return false;
  } else {
    const _c_0 = _text_0.slice(0, char_len(_text_0));
    const _rest_0 = _text_0.slice(char_len(_text_0));
    const _x_0 = $$is_break(_c_0);
    const _x_1 = $$has_break(_rest_0);
    return (_x_0 || _x_1);
  }
}

function $join(_quote_0, _comment_0) {
  if (_quote_0.$ === "Nil") {
    return _comment_0;
  } else {
    const _q_0 = _quote_0["head"];
    const _qs_0 = _quote_0["tail"];
    if (_comment_0.$ === "Nil") {
      return {$: "Con", "head": _q_0, "tail": _qs_0};
    } else {
      const _c_0 = _comment_0["head"];
      const _cs_0 = _comment_0["tail"];
      return $List_append({$: "Con", "head": _q_0, "tail": _qs_0}, {$: "Con", "head": "", "tail": {$: "Con", "head": _c_0, "tail": _cs_0}});
    }
  }
}

function $body(_note_0) {
  const _quote_0 = _note_0["quote"];
  const _comment_0 = _note_0["comment"];
  return $join(_quote_0, _comment_0);
}

function $title_of(_note_0) {
  const _title_0 = _note_0["title"];
  return $single_line(_title_0);
}

function $heading(_kind_0, _title_0) {
  const _x_0 = $$single_line(_kind_0);
  const _x_1 = ("] " + _title_0);
  const _x_2 = (_x_0 + _x_1);
  return ("> [!" + _x_2);
}

function $block(_kind_0, _note_0) {
  if (_kind_0 === "") {
    return $quote_lines($$body(_note_0));
  } else {
    const _head_0 = _kind_0.slice(0, char_len(_kind_0));
    const _tail_0 = _kind_0.slice(char_len(_kind_0));
    return {$: "Con", "head": $$heading((_head_0 + _tail_0), $$title_of(_note_0)), "tail": $$quote_lines($$body(_note_0))};
  }
}

function $block_body(_kind_0, _lines_0) {
  if (_kind_0 === "") {
    return _lines_0;
  } else {
    if (_lines_0.$ === "Nil") {
      return {$: "Nil"};
    } else {
      const _rest_0 = _lines_0["tail"];
      return _rest_0;
    }
  }
}

function $Char_is_eq(_a_0, _b_0) {
  const _x_0 = char_code(_a_0);
  const _y_0 = char_code(_b_0);
  return (_x_0 === _y_0);
}

function $List_append(_xs_0, _ys_0) {
  if (_xs_0.$ === "Nil") {
    return _ys_0;
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    return {$: "Con", "head": _h_0, "tail": $$List_append(_t_0, _ys_0)};
  }
}

const $$quote_line = $quote_line;
const $$quote_lines = $quote_lines;
const $$unquote_line = $unquote_line;
const $$unquote_lines = $unquote_lines;
const $$Char_is_eq = $Char_is_eq;
const $$is_break = $is_break;
const $$flat = $flat;
const $$single_line = $single_line;
const $$has_break = $has_break;
const $$body = $body;
const $$title_of = $title_of;
const $$heading = $heading;
const $$List_append = $List_append;export default {
  "quote_line": run_lib((a0) => str_out(run_loop($quote_line(str_in(a0)))), 1),
  "unquote_line": run_lib((a0) => run_loop($unquote_line(str_in(a0))), 1),
  "quote_lines": run_lib((a0) => run_loop($quote_lines(a0)), 1),
  "prepend": run_lib((a0,a1) => run_loop($prepend(a0,a1)), 2),
  "unquote_lines": run_lib((a0) => run_loop($unquote_lines(a0)), 1),
  "is_break": run_lib((a0) => run_loop($is_break(str_in(a0))), 1),
  "flat": run_lib((a0,a1) => str_out(run_loop($flat(a0,str_in(a1)))), 2),
  "single_line": run_lib((a0) => str_out(run_loop($single_line(str_in(a0)))), 1),
  "has_break": run_lib((a0) => run_loop($has_break(str_in(a0))), 1),
  "join": run_lib((a0,a1) => run_loop($join(a0,a1)), 2),
  "body": run_lib((a0) => run_loop($body(a0)), 1),
  "title_of": run_lib((a0) => str_out(run_loop($title_of(a0))), 1),
  "heading": run_lib((a0,a1) => str_out(run_loop($heading(str_in(a0),str_in(a1)))), 2),
  "block": run_lib((a0,a1) => run_loop($block(str_in(a0),a1)), 2),
  "block_body": run_lib((a0,a1) => run_loop($block_body(str_in(a0),a1)), 2),
};
