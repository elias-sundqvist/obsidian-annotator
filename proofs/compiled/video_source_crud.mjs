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

function $boundary_space(_state_0) {
  if (_state_0.$ === "TextLine") {
    return {$: "TextLine"};
  } else {
    return {$: "SpaceLine"};
  }
}

function $boundary_newline(_state_0) {
  if (_state_0.$ === "TextLine") {
    return {$: "AfterText"};
  } else {
    return {$: "AfterBlank"};
  }
}

function $boundary_classify(_char_0) {
  const _x_0 = $$Char_is_eq(_char_0, "\t");
  const _x_1 = $$Char_is_eq(_char_0, "\r");
  const _x_2 = $$Char_is_eq(_char_0, " ");
  const _x_3 = (_x_0 || _x_1);
  return {$: "Tuple", "fst": $$Char_is_eq(_char_0, "\n"), "snd": (_x_2 || _x_3)};
}

function $boundary_step_kind(_state_0, _kind_0) {
  const _t_0 = _kind_0["fst"];
  if (_t_0) {
    return $boundary_newline(_state_0);
  } else {
    const _t_1 = _kind_0["snd"];
    if (_t_1) {
      return $boundary_space(_state_0);
    } else {
      return {$: "TextLine"};
    }
  }
}

function $boundary_step(_state_0, _char_0) {
  return $boundary_step_kind(_state_0, $$boundary_classify(_char_0));
}

function $boundary_run($0, $1) {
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
        $1 = $$boundary_step(_state_0, _char_0);
        continue;
      }
    }
  }
}

function $boundary_suffix(_state_0) {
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

function $boundary_normalize(_source_0) {
  const _x_0 = $$boundary_suffix($$boundary_run(_source_0, {$: "EmptySource"}));
  return (_source_0 + _x_0);
}

function $document_ending_text(_ending_0) {
  if (_ending_0.$ === "None") {
    return "";
  } else {
    const _char_0 = _ending_0["value"];
    return (_char_0 + "");
  }
}

function $document_encode(_lines_0) {
  if (_lines_0.$ === "Nil") {
    return "";
  } else {
    const _t_0 = _lines_0["head"];
    const _body_0 = _t_0["body"];
    const _ending_0 = _t_0["ending"];
    const _rest_0 = _lines_0["tail"];
    const _x_0 = $$document_ending_text(_ending_0);
    const _x_1 = $$document_encode(_rest_0);
    const _x_2 = (_x_0 + _x_1);
    return (_body_0 + _x_2);
  }
}

function $document_push(_lines_0, _char_0, _newline_0) {
  if (_lines_0.$ === "Nil") {
    if (!_newline_0) {
      return {$: "Con", "head": {$: "Line", "body": (_char_0 + ""), "ending": {$: "None"}}, "tail": {$: "Nil"}};
    } else {
      return {$: "Con", "head": {$: "Line", "body": "", "ending": {$: "Some", "value": _char_0}}, "tail": {$: "Nil"}};
    }
  } else {
    const _t_0 = _lines_0["head"];
    const _body_0 = _t_0["body"];
    const _ending_0 = _t_0["ending"];
    const _rest_0 = _lines_0["tail"];
    if (!_newline_0) {
      return {$: "Con", "head": {$: "Line", "body": (_char_0 + _body_0), "ending": _ending_0}, "tail": _rest_0};
    } else {
      return {$: "Con", "head": {$: "Line", "body": "", "ending": {$: "Some", "value": _char_0}}, "tail": {$: "Con", "head": {$: "Line", "body": _body_0, "ending": _ending_0}, "tail": _rest_0}};
    }
  }
}

function $document_decode_go($0, $1) {
  for (;;) {
    {
      const _source_0 = $0;
      const _lines_0 = $1;
      if (_source_0 === "") {
        return _lines_0;
      } else {
        const _char_0 = _source_0.slice(0, char_len(_source_0));
        const _rest_0 = _source_0.slice(char_len(_source_0));
        $0 = _rest_0;
        $1 = $$document_push(_lines_0, _char_0, $$Char_is_eq(_char_0, "\n"));
        continue;
      }
    }
  }
}

function $document_decode_exact(_source_0) {
  return $document_decode_go($$String_reverse(_source_0), {$: "Nil"});
}

function $document_lines_end(_body_0, _reversed_0) {
  if (_body_0 === "") {
    return _reversed_0;
  } else {
    const _h_0 = _body_0.slice(0, char_len(_body_0));
    const _t_0 = _body_0.slice(char_len(_body_0));
    return {$: "Con", "head": {$: "Line", "body": (_h_0 + _t_0), "ending": {$: "None"}}, "tail": _reversed_0};
  }
}

function $document_head_newline(_source_0) {
  if (_source_0 !== "") {
    const _h_0 = _source_0.slice(0, char_len(_source_0));
    return $Char_is_eq(_h_0, "\n");
  } else {
    return false;
  }
}

function $document_lines_go($0, $1, $2, $3) {
  for (;;) {
    {
      const _source_0 = $0;
      const _body_0 = $1;
      const _reversed_0 = $2;
      const _newline_0 = $3;
      if (_source_0 === "") {
        return $List_reverse($$document_lines_end(_body_0, _reversed_0));
      } else {
        const _char_0 = _source_0.slice(0, char_len(_source_0));
        const _rest_0 = _source_0.slice(char_len(_source_0));
        if (_newline_0) {
          $0 = _rest_0;
          $1 = "";
          $2 = {$: "Con", "head": {$: "Line", "body": _body_0, "ending": {$: "Some", "value": _char_0}}, "tail": _reversed_0};
          $3 = $$document_head_newline(_rest_0);
          continue;
        } else {
          const _x_0 = (_char_0 + "");
          $0 = _rest_0;
          $1 = (_body_0 + _x_0);
          $2 = _reversed_0;
          $3 = $$document_head_newline(_rest_0);
          continue;
        }
      }
    }
  }
}

function $document_decode(_source_0) {
  return $document_lines_go(_source_0, "", {$: "Nil"}, $$document_head_newline(_source_0));
}

function $document_ends_nl($0, $1) {
  for (;;) {
    {
      const _text_0 = $0;
      const _last_0 = $1;
      if (_text_0 === "") {
        return _last_0;
      } else {
        const _h_0 = _text_0.slice(0, char_len(_text_0));
        const _t_0 = _text_0.slice(char_len(_text_0));
        $0 = _t_0;
        $1 = $$Char_is_eq(_h_0, "\n");
        continue;
      }
    }
  }
}

function $recognizer_clean_reverse(_text_0) {
  if (_text_0 !== "") {
    const _t_0 = _text_0.slice(0, char_len(_text_0));
    const _t_1 = char_code(_t_0);
    if (_t_1 == 13) {
      const _rest_0 = _text_0.slice(char_len(_text_0));
      return $String_reverse(_rest_0);
    } else {
      const _rest_1 = _text_0.slice(char_len(_text_0));
      return $String_reverse((char_new(_t_1) + _rest_1));
    }
  } else {
    return $String_reverse(_text_0);
  }
}

function $recognizer_clean_exact(_text_0) {
  return $recognizer_clean_reverse($$String_reverse(_text_0));
}

function $recognizer_ends_cr($0, $1) {
  for (;;) {
    {
      const _text_0 = $0;
      const _last_0 = $1;
      if (_text_0 === "") {
        return _last_0;
      } else {
        const _h_0 = _text_0.slice(0, char_len(_text_0));
        const _t_0 = _text_0.slice(char_len(_text_0));
        $0 = _t_0;
        $1 = $$Char_is_eq(_h_0, "\r");
        continue;
      }
    }
  }
}

function $recognizer_clean_checked(_text_0, _cr_0) {
  if (!_cr_0) {
    return _text_0;
  } else {
    return $recognizer_clean_exact(_text_0);
  }
}

function $recognizer_clean(_text_0) {
  return $recognizer_clean_checked(_text_0, $$recognizer_ends_cr(_text_0, false));
}

function $recognizer_indent($0, $1) {
  for (;;) {
    {
      const _text_0 = $0;
      const _fuel_0 = $1;
      if (_text_0 !== "") {
        const _t_0 = _text_0.slice(0, char_len(_text_0));
        const _t_1 = char_code(_t_0);
        if (_t_1 == 32) {
          const _rest_0 = _text_0.slice(char_len(_text_0));
          if (_fuel_0 == 0) {
            return (" " + _rest_0);
          } else {
            const _p_0 = (_fuel_0 - 1);
            $0 = _rest_0;
            $1 = _p_0;
            continue;
          }
        } else {
          const _rest_1 = _text_0.slice(char_len(_text_0));
          return (char_new(_t_1) + _rest_1);
        }
      } else {
        return _text_0;
      }
    }
  }
}

function $recognizer_optional_space(_text_0) {
  if (_text_0 !== "") {
    const _t_0 = _text_0.slice(0, char_len(_text_0));
    const _t_1 = char_code(_t_0);
    if (_t_1 == 32) {
      const _rest_0 = _text_0.slice(char_len(_text_0));
      return _rest_0;
    } else {
      const _rest_1 = _text_0.slice(char_len(_text_0));
      return (char_new(_t_1) + _rest_1);
    }
  } else {
    return _text_0;
  }
}

function $recognizer_unquote_prefix(_text_0) {
  if (_text_0 !== "") {
    const _t_0 = _text_0.slice(0, char_len(_text_0));
    const _t_1 = char_code(_t_0);
    if (_t_1 == 62) {
      const _rest_0 = _text_0.slice(char_len(_text_0));
      return {$: "Some", "value": $$recognizer_optional_space(_rest_0)};
    } else {
      return {$: "None"};
    }
  } else {
    return {$: "None"};
  }
}

function $recognizer_unquote(_text_0) {
  return $recognizer_unquote_prefix($$recognizer_indent(_text_0, 3));
}

function $recognizer_unquote_style_prefix(_text_0, _formatted_0) {
  if (_text_0 !== "") {
    const _t_0 = _text_0.slice(0, char_len(_text_0));
    const _t_1 = char_code(_t_0);
    if (_t_1 == 62) {
      const _rest_0 = _text_0.slice(char_len(_text_0));
      return {$: "Some", "value": $$Bool_pick(_formatted_0, $$recognizer_optional_space(_rest_0), _rest_0)};
    } else {
      return {$: "None"};
    }
  } else {
    return {$: "None"};
  }
}

function $recognizer_unquote_style(_text_0, _formatted_0) {
  return $recognizer_unquote_style_prefix($$recognizer_indent(_text_0, 3), _formatted_0);
}

function $recognizer_is_marker_exact(_text_0, _marker_0) {
  return $String_eq($$String_trim(_text_0), _marker_0);
}

function $recognizer_is_marker_checked(_text_0, _marker_0, _possible_0) {
  if (!_possible_0) {
    return false;
  } else {
    return $recognizer_is_marker_exact(_text_0, _marker_0);
  }
}

function $recognizer_is_marker(_text_0, _marker_0) {
  return $recognizer_is_marker_checked(_text_0, _marker_0, $$String_starts_with($$String_trim_start(_text_0), _marker_0));
}

function $recognizer_starts_trimmed_exact(_text_0, _prefix_0) {
  return $String_starts_with($$String_trim(_text_0), _prefix_0);
}

function $recognizer_ends_blank($0, $1) {
  for (;;) {
    {
      const _text_0 = $0;
      const _last_0 = $1;
      if (_text_0 === "") {
        return _last_0;
      } else {
        const _h_0 = _text_0.slice(0, char_len(_text_0));
        const _t_0 = _text_0.slice(char_len(_text_0));
        $0 = _t_0;
        $1 = $$Char_is_space(_h_0);
        continue;
      }
    }
  }
}

function $recognizer_starts_trimmed_tight(_text_0, _prefix_0, _tight_0) {
  if (!_tight_0) {
    return $recognizer_starts_trimmed_exact(_text_0, _prefix_0);
  } else {
    return true;
  }
}

function $recognizer_starts_trimmed_checked(_text_0, _prefix_0, _possible_0) {
  if (!_possible_0) {
    return false;
  } else {
    return $recognizer_starts_trimmed_tight(_text_0, _prefix_0, $$Bool_not($$recognizer_ends_blank(_prefix_0, false)));
  }
}

function $recognizer_starts_trimmed(_text_0, _prefix_0) {
  return $recognizer_starts_trimmed_checked(_text_0, _prefix_0, $$String_starts_with($$String_trim_start(_text_0), _prefix_0));
}

function $recognizer_quoted_marker(_text_0, _marker_0) {
  if (_text_0.$ === "None") {
    return false;
  } else {
    const _x_0 = _text_0["value"];
    return $recognizer_is_marker(_x_0, _marker_0);
  }
}

function $recognizer_header_text(_text_0) {
  if (_text_0 !== "") {
    const _t_0 = _text_0.slice(0, char_len(_text_0));
    const _t_1 = char_code(_t_0);
    if (_t_1 == 96) {
      const _t_2 = _text_0.slice(char_len(_text_0));
      if (_t_2 !== "") {
        const _t_3 = _t_2.slice(0, char_len(_t_2));
        const _t_4 = char_code(_t_3);
        if (_t_4 == 96) {
          const _t_5 = _t_2.slice(char_len(_t_2));
          if (_t_5 !== "") {
            const _t_6 = _t_5.slice(0, char_len(_t_5));
            const _t_7 = char_code(_t_6);
            if (_t_7 == 96) {
              const _rest_0 = _t_5.slice(char_len(_t_5));
              return $String_eq($$String_trim(_rest_0), "annotation-json");
            } else {
              return false;
            }
          } else {
            return false;
          }
        } else {
          return false;
        }
      } else {
        return false;
      }
    } else {
      return false;
    }
  } else {
    return false;
  }
}

function $recognizer_header(_text_0) {
  if (_text_0.$ === "None") {
    return false;
  } else {
    const _q_0 = _text_0["value"];
    return $recognizer_header_text($$String_trim(_q_0));
  }
}

function $recognizer_quoted_header(_text_0) {
  if (_text_0.$ === "None") {
    return false;
  } else {
    const _q_0 = _text_0["value"];
    const _x_0 = $$recognizer_starts_trimmed(_q_0, "```annotation-json");
    const _x_1 = $$recognizer_starts_trimmed(_q_0, "``` annotation-json");
    return (_x_0 || _x_1);
  }
}

function $recognizer_identifier_chars(_text_0) {
  if (_text_0 === "") {
    return true;
  } else {
    const _h_0 = _text_0.slice(0, char_len(_text_0));
    const _t_0 = _text_0.slice(char_len(_text_0));
    const _x_0 = $$Char_is_digit(_h_0);
    const _x_1 = $$Char_is_eq(_h_0, "-");
    const _x_2 = $$Char_is_alpha(_h_0);
    const _x_3 = (_x_0 || _x_1);
    return $Bool_and((_x_2 || _x_3), $$recognizer_identifier_chars(_t_0));
  }
}

function $recognizer_identifier_nonempty(_text_0) {
  return $Bool_and($$Bool_not($$String_is_empty(_text_0)), $$recognizer_identifier_chars(_text_0));
}

function $recognizer_checked_identifier(_text_0, _valid_0) {
  if (_valid_0) {
    return {$: "Some", "value": _text_0};
  } else {
    return {$: "None"};
  }
}

function $recognizer_anchor_text(_text_0) {
  if (_text_0 !== "") {
    const _t_0 = _text_0.slice(0, char_len(_text_0));
    const _t_1 = char_code(_t_0);
    if (_t_1 == 94) {
      const _id_0 = _text_0.slice(char_len(_text_0));
      return $recognizer_checked_identifier(_id_0, $$recognizer_identifier_nonempty(_id_0));
    } else {
      return {$: "None"};
    }
  } else {
    return {$: "None"};
  }
}

function $recognizer_anchor(_text_0) {
  return $recognizer_anchor_text($$String_trim_end($$recognizer_indent(_text_0, 3)));
}

function $recognizer_split_prepend(_head_0, _result_0) {
  if (_result_0.$ === "Absent") {
    return {$: "Absent"};
  } else {
    const _before_0 = _result_0["before"];
    const _after_0 = _result_0["after"];
    return {$: "Found", "before": {$: "Con", "head": _head_0, "tail": _before_0}, "after": _after_0};
  }
}

function $recognizer_split_choose(_head_0, _tail_0, _result_0, _here_0) {
  if (_here_0) {
    return {$: "Found", "before": {$: "Nil"}, "after": _tail_0};
  } else {
    return $recognizer_split_prepend(_head_0, _result_0);
  }
}

function $recognizer_split(_lines_0, _marker_0, _prefix_0) {
  if (_lines_0.$ === "Nil") {
    return {$: "Absent"};
  } else {
    const _h_0 = _lines_0["head"];
    const _t_0 = _lines_0["tail"];
    return $recognizer_split_choose(_h_0, _t_0, $$recognizer_split(_t_0, _marker_0, _prefix_0), $$Bool_pick(_prefix_0, $$recognizer_starts_trimmed(_h_0, _marker_0), $$recognizer_is_marker(_h_0, _marker_0)));
  }
}

function $recognizer_tags_choose(_reversed_0, _tags_0, _rest_0, _found_0) {
  if (_found_0) {
    return {$: "Tuple", "fst": $$List_reverse(_rest_0), "snd": {$: "Some", "value": _tags_0}};
  } else {
    return {$: "Tuple", "fst": $$List_reverse(_reversed_0), "snd": {$: "None"}};
  }
}

function $recognizer_tags_suffix(_reversed_0) {
  if (_reversed_0.$ === "Con") {
    const _tags_0 = _reversed_0["head"];
    const _t_0 = _reversed_0["tail"];
    if (_t_0.$ === "Con") {
      const _marker_0 = _t_0["head"];
      const _rest_0 = _t_0["tail"];
      return $recognizer_tags_choose({$: "Con", "head": _tags_0, "tail": {$: "Con", "head": _marker_0, "tail": _rest_0}}, _tags_0, _rest_0, $$recognizer_is_marker(_marker_0, "%%TAGS%%"));
    } else {
      return {$: "Tuple", "fst": $$List_reverse({$: "Con", "head": _tags_0, "tail": _t_0}), "snd": {$: "None"}};
    }
  } else {
    return {$: "Tuple", "fst": $$List_reverse(_reversed_0), "snd": {$: "None"}};
  }
}

function $recognizer_ends_trimmed_exact(_text_0, _suffix_0) {
  return $String_ends_with($$String_trim(_text_0), _suffix_0);
}

function $recognizer_ends_trimmed(_text_0, _suffix_0) {
  return $String_starts_with($$String_trim_start($$String_reverse($$String_trim_start(_text_0))), $$String_reverse(_suffix_0));
}

function $recognizer_display_valid(_lines_0) {
  if (_lines_0.$ === "Nil") {
    return true;
  } else {
    const _h_0 = _lines_0["head"];
    const _t_0 = _lines_0["tail"];
    return $Bool_and($$recognizer_starts_trimmed(_h_0, "*"), $$recognizer_ends_trimmed($$String_join({$: "Con", "head": _h_0, "tail": _t_0}, "\n"), "*"));
  }
}

function $recognizer_assemble(_json_0, _display_0, _link_0, _comment_0, _tags_0, _valid_0) {
  if (_valid_0) {
    return {$: "Some", "value": {$: "Legacy", "json": _json_0, "display": _display_0, "link": _link_0, "comment": _comment_0, "tags": _tags_0}};
  } else {
    return {$: "None"};
  }
}

function $recognizer_sections_link(_json_0, _pre_0, _comment_0, _tags_0, _found_0) {
  if (_found_0.$ === "Absent") {
    return $recognizer_assemble(_json_0, _pre_0, {$: "None"}, _comment_0, _tags_0, $$recognizer_display_valid(_pre_0));
  } else {
    const _display_0 = _found_0["before"];
    const _after_0 = _found_0["after"];
    return $recognizer_assemble(_json_0, _display_0, $$List_head($$List_drop(_pre_0, $$List_length(_display_0))), _comment_0, _tags_0, $$Bool_and($$recognizer_display_valid(_display_0), $$List_is_empty(_after_0)));
  }
}

function $recognizer_sections_comment(_json_0, _lines_0, _tags_0, _found_0) {
  if (_found_0.$ === "Absent") {
    return $recognizer_sections_link(_json_0, _lines_0, {$: "None"}, _tags_0, $$recognizer_split(_lines_0, "%%LINK%%", true));
  } else {
    const _pre_0 = _found_0["before"];
    const _comment_0 = _found_0["after"];
    return $recognizer_sections_link(_json_0, _pre_0, {$: "Some", "value": _comment_0}, _tags_0, $$recognizer_split(_pre_0, "%%LINK%%", true));
  }
}

function $recognizer_sections(_json_0, _tail_0) {
  const _lines_0 = _tail_0["fst"];
  const _tags_0 = _tail_0["snd"];
  return $recognizer_sections_comment(_json_0, _lines_0, _tags_0, $$recognizer_split(_lines_0, "%%COMMENT%%", false));
}

function $recognizer_after_json_marker(_json_0, _rest_0, _valid_0) {
  if (_valid_0) {
    return $recognizer_sections(_json_0, $$recognizer_tags_suffix($$List_reverse(_rest_0)));
  } else {
    return {$: "None"};
  }
}

function $recognizer_after_json(_json_0, _lines_0) {
  if (_lines_0.$ === "Con") {
    const _head_0 = _lines_0["head"];
    const _rest_0 = _lines_0["tail"];
    return $recognizer_after_json_marker(_json_0, _rest_0, $$recognizer_is_marker(_head_0, "%%"));
  } else {
    return {$: "None"};
  }
}

function $recognizer_json_split(_result_0) {
  if (_result_0.$ === "Absent") {
    return {$: "None"};
  } else {
    const _json_0 = _result_0["before"];
    const _rest_0 = _result_0["after"];
    return $recognizer_after_json($$String_join(_json_0, "\n"), _rest_0);
  }
}

function $recognizer_parse_body_checked(_rest_0, _valid_0) {
  if (_valid_0) {
    return $recognizer_json_split($$recognizer_split(_rest_0, "```", false));
  } else {
    return {$: "None"};
  }
}

function $recognizer_parse_body(_lines_0) {
  if (_lines_0.$ === "Con") {
    const _opening_0 = _lines_0["head"];
    const _t_0 = _lines_0["tail"];
    if (_t_0.$ === "Con") {
      const _header_line_0 = _t_0["head"];
      const _rest_0 = _t_0["tail"];
      return $recognizer_parse_body_checked(_rest_0, $$Bool_and($$String_eq(_opening_0, "%%"), $$String_eq(_header_line_0, "```annotation-json")));
    } else {
      return {$: "None"};
    }
  } else {
    return {$: "None"};
  }
}

function $recognizer_header_after(_previous_0, _text_0) {
  if (!_previous_0) {
    return false;
  } else {
    return $recognizer_header_text($$String_trim(_text_0));
  }
}

function $recognizer_count_headers($0, $1, $2) {
  for (;;) {
    {
      const _lines_0 = $0;
      const _previous_0 = $1;
      const _count_0 = $2;
      if (_lines_0.$ === "Nil") {
        return _count_0;
      } else {
        const _h_0 = _lines_0["head"];
        const _rest_0 = _lines_0["tail"];
        $0 = _rest_0;
        $1 = $$recognizer_is_marker(_h_0, "%%");
        $2 = $$Bool_pick($$recognizer_header_after(_previous_0, _h_0), nat_chk(_count_0 + 1), _count_0);
        continue;
      }
    }
  }
}

function $recognizer_body_guard(_lines_0, _unambiguous_0) {
  if (_unambiguous_0) {
    return $recognizer_parse_body(_lines_0);
  } else {
    return {$: "None"};
  }
}

function $recognizer_body(_lines_0) {
  return $recognizer_body_guard(_lines_0, $$Nat_is_le($$recognizer_count_headers(_lines_0, false, 0), 1));
}

function $recognizer_count_prefix($0, $1, $2, $3) {
  for (;;) {
    {
      const _text_0 = $0;
      const _char_0 = $1;
      const _count_0 = $2;
      const _active_0 = $3;
      if (_text_0 === "") {
        return _count_0;
      } else {
        const _h_0 = _text_0.slice(0, char_len(_text_0));
        const _rest_0 = _text_0.slice(char_len(_text_0));
        const _next_0 = $$Bool_and(_active_0, $$Char_is_eq(_h_0, _char_0));
        $0 = _rest_0;
        $1 = _char_0;
        $2 = $$Bool_pick(_next_0, nat_chk(_count_0 + 1), _count_0);
        $3 = _next_0;
        continue;
      }
    }
  }
}

function $recognizer_fence_start(_text_0) {
  if (_text_0 !== "") {
    const _t_0 = _text_0.slice(0, char_len(_text_0));
    const _t_1 = char_code(_t_0);
    if (_t_1 == 96) {
      const _t_2 = _text_0.slice(char_len(_text_0));
      if (_t_2 !== "") {
        const _t_3 = _t_2.slice(0, char_len(_t_2));
        const _t_4 = char_code(_t_3);
        if (_t_4 == 96) {
          const _t_5 = _t_2.slice(char_len(_t_2));
          if (_t_5 !== "") {
            const _t_6 = _t_5.slice(0, char_len(_t_5));
            const _t_7 = char_code(_t_6);
            if (_t_7 == 96) {
              const _rest_0 = _t_5.slice(char_len(_t_5));
              return {$: "Some", "value": {$: "Fence", "char": "`", "size": $$recognizer_count_prefix(_rest_0, "`", 3, true), "quoted": false}};
            } else {
              return {$: "None"};
            }
          } else {
            return {$: "None"};
          }
        } else {
          return {$: "None"};
        }
      } else {
        return {$: "None"};
      }
    } else if (_t_1 == 126) {
      const _t_8 = _text_0.slice(char_len(_text_0));
      if (_t_8 !== "") {
        const _t_9 = _t_8.slice(0, char_len(_t_8));
        const _t_10 = char_code(_t_9);
        if (_t_10 == 126) {
          const _t_11 = _t_8.slice(char_len(_t_8));
          if (_t_11 !== "") {
            const _t_12 = _t_11.slice(0, char_len(_t_11));
            const _t_13 = char_code(_t_12);
            if (_t_13 == 126) {
              const _rest_2 = _t_11.slice(char_len(_t_11));
              return {$: "Some", "value": {$: "Fence", "char": "~", "size": $$recognizer_count_prefix(_rest_2, "~", 3, true), "quoted": false}};
            } else {
              return {$: "None"};
            }
          } else {
            return {$: "None"};
          }
        } else {
          return {$: "None"};
        }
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

function $recognizer_fence_close(_text_0, _char_0, _size_0) {
  const _count_0 = $$recognizer_count_prefix(_text_0, _char_0, 0, true);
  return $Bool_and($$Nat_is_ge(_count_0, _size_0), $$String_is_empty($$String_trim($$String_drop(_text_0, _count_0))));
}

function $recognizer_comment_state($0, $1) {
  for (;;) {
    {
      const _text_0 = $0;
      const _inside_0 = $1;
      if (_text_0 === "") {
        return _inside_0;
      } else {
        const _h_0 = _text_0.slice(0, char_len(_text_0));
        const _rest_0 = _text_0.slice(char_len(_text_0));
        $0 = _rest_0;
        $1 = $$Bool_pick($$String_starts_with((_h_0 + _rest_0), "<!--"), true, $$Bool_pick($$String_starts_with((_h_0 + _rest_0), "-->"), false, _inside_0));
        continue;
      }
    }
  }
}

function $recognizer_mode_comment(_mode_0) {
  if (_mode_0) {
    return {$: "HtmlComment"};
  } else {
    return {$: "Neutral"};
  }
}

function $recognizer_emit(_raw_0, _mode_0, _reversed_0, _line_0) {
  return {$: "ScanState", "mode": _mode_0, "reversed": {$: "Con", "head": {$: "RawPart", "raw": _raw_0}, "tail": _reversed_0}, "line": nat_chk(_line_0 + 1)};
}

function $recognizer_plain_comment_mode(_text_0) {
  return $Bool_pick($$recognizer_is_marker(_text_0, "%%"), {$: "ObsidianComment"}, $$recognizer_mode_comment($$recognizer_comment_state(_text_0, false)));
}

function $recognizer_raw_context(_raw_0, _text_0, _reversed_0, _line_0, _unsupported_0) {
  if (_unsupported_0) {
    return {$: "ScanState", "mode": {$: "OpaqueHtml"}, "reversed": {$: "Con", "head": {$: "CandidateError", "raw": _raw_0, "message": "unsupported raw HTML context", "line": _line_0}, "tail": _reversed_0}, "line": nat_chk(_line_0 + 1)};
  } else {
    return $recognizer_emit(_raw_0, $$recognizer_plain_comment_mode(_text_0), _reversed_0, _line_0);
  }
}

function $recognizer_quoted_context(_raw_0, _text_0, _reversed_0, _line_0, _fence_0) {
  if (_fence_0.$ === "Some") {
    const _t_0 = _fence_0["value"];
    if (_t_0.$ === "Fence") {
      const _char_0 = _t_0["char"];
      const _size_0 = _t_0["size"];
      return $recognizer_emit(_raw_0, {$: "Fence", "char": _char_0, "size": _size_0, "quoted": true}, _reversed_0, _line_0);
    } else {
      return $recognizer_raw_context(_raw_0, _text_0, _reversed_0, _line_0, $$Bool_and($$recognizer_starts_trimmed(_text_0, "<"), $$Bool_not($$recognizer_starts_trimmed(_text_0, "<!--"))));
    }
  } else {
    return $recognizer_raw_context(_raw_0, _text_0, _reversed_0, _line_0, $$Bool_and($$recognizer_starts_trimmed(_text_0, "<"), $$Bool_not($$recognizer_starts_trimmed(_text_0, "<!--"))));
  }
}

function $recognizer_normal_quote(_raw_0, _text_0, _reversed_0, _line_0, _quoted_0) {
  if (_quoted_0.$ === "None") {
    return $recognizer_raw_context(_raw_0, _text_0, _reversed_0, _line_0, $$Bool_and($$recognizer_starts_trimmed(_text_0, "<"), $$Bool_not($$recognizer_starts_trimmed(_text_0, "<!--"))));
  } else {
    const _q_0 = _quoted_0["value"];
    return $recognizer_quoted_context(_raw_0, _q_0, _reversed_0, _line_0, $$recognizer_fence_start(_q_0));
  }
}

function $recognizer_ordered_list(_text_0, _fuel_0, _seen_0) {
  if (_text_0 !== "") {
    const _h_0 = _text_0.slice(0, char_len(_text_0));
    const _rest_0 = _text_0.slice(char_len(_text_0));
    if (_fuel_0 == 0) {
      return false;
    } else {
      const _p_0 = (_fuel_0 - 1);
      const _current_0 = (_h_0 + _rest_0);
      const _x_0 = $$String_starts_with(_current_0, ". ");
      const _x_1 = $$String_starts_with(_current_0, ") ");
      const _x_2 = $$Bool_and(_seen_0, (_x_0 || _x_1));
      const _x_3 = $$Bool_and($$Char_is_digit(_h_0), $$recognizer_ordered_list(_rest_0, _p_0, true));
      return (_x_2 || _x_3);
    }
  } else {
    return false;
  }
}

function $recognizer_list_start(_text_0) {
  const _x_0 = $$String_starts_with(_text_0, "+ ");
  const _x_1 = $$String_starts_with(_text_0, "* ");
  const _x_2 = $$String_starts_with(_text_0, "- ");
  const _x_3 = (_x_0 || _x_1);
  const _x_4 = $$recognizer_ordered_list(_text_0, 10, false);
  const _x_5 = (_x_2 || _x_3);
  return (_x_4 || _x_5);
}

function $recognizer_normal_list(_raw_0, _text_0, _reversed_0, _line_0, _listed_0) {
  if (_listed_0) {
    return $recognizer_emit(_raw_0, {$: "ListBody"}, _reversed_0, _line_0);
  } else {
    return $recognizer_normal_quote(_raw_0, _text_0, _reversed_0, _line_0, $$recognizer_unquote(_text_0));
  }
}

function $recognizer_normal_fence(_raw_0, _text_0, _reversed_0, _line_0, _fence_0) {
  if (_fence_0.$ === "Some") {
    const _mode_0 = _fence_0["value"];
    return $recognizer_emit(_raw_0, _mode_0, _reversed_0, _line_0);
  } else {
    return $recognizer_normal_list(_raw_0, _text_0, _reversed_0, _line_0, $$recognizer_list_start($$recognizer_indent(_text_0, 3)));
  }
}

function $recognizer_normal_open(_raw_0, _text_0, _reversed_0, _line_0, _opening_0, _orphan_0) {
  if (_opening_0) {
    return {$: "ScanState", "mode": {$: "Opening", "raw": _raw_0, "line": _line_0}, "reversed": _reversed_0, "line": nat_chk(_line_0 + 1)};
  } else {
    if (_orphan_0) {
      return {$: "ScanState", "mode": {$: "Neutral"}, "reversed": {$: "Con", "head": {$: "CandidateError", "raw": _raw_0, "message": "annotation fence without opening marker", "line": _line_0}, "tail": _reversed_0}, "line": nat_chk(_line_0 + 1)};
    } else {
      return $recognizer_normal_fence(_raw_0, _text_0, _reversed_0, _line_0, $$recognizer_fence_start($$recognizer_indent(_text_0, 3)));
    }
  }
}

function $recognizer_normal_frontmatter(_raw_0, _text_0, _reversed_0, _line_0, _front_0) {
  if (_front_0) {
    return $recognizer_emit(_raw_0, {$: "Frontmatter"}, _reversed_0, _line_0);
  } else {
    return $recognizer_normal_open(_raw_0, _text_0, _reversed_0, _line_0, $$recognizer_quoted_marker($$recognizer_unquote(_text_0), "%%"), $$recognizer_quoted_header($$recognizer_unquote(_text_0)));
  }
}

function $recognizer_remove_bom(_text_0) {
  if (_text_0 !== "") {
    const _t_0 = _text_0.slice(0, char_len(_text_0));
    const _t_1 = char_code(_t_0);
    if (_t_1 == 65279) {
      const _rest_0 = _text_0.slice(char_len(_text_0));
      return _rest_0;
    } else {
      const _rest_1 = _text_0.slice(char_len(_text_0));
      return (char_new(_t_1) + _rest_1);
    }
  } else {
    return _text_0;
  }
}

function $recognizer_normal(_raw_0, _text_0, _reversed_0, _line_0) {
  return $recognizer_normal_frontmatter(_raw_0, $$Bool_pick($$Nat_is_eq(_line_0, 0), $$recognizer_remove_bom(_text_0), _text_0), _reversed_0, _line_0, $$Bool_and($$Nat_is_eq(_line_0, 0), $$recognizer_is_marker($$recognizer_remove_bom(_text_0), "---")));
}

function $recognizer_opening_next(_raw_0, _text_0, _first_0, _start_0, _reversed_0, _line_0, _header_0) {
  if (_header_0) {
    return {$: "ScanState", "mode": {$: "Candidate", "raw": (_first_0 + _raw_0), "reversed": {$: "Con", "head": "```annotation-json", "tail": {$: "Con", "head": "%%", "tail": {$: "Nil"}}}, "line": _start_0, "formatted": $$recognizer_starts_trimmed(_first_0, "> ")}, "reversed": _reversed_0, "line": nat_chk(_line_0 + 1)};
  } else {
    return $recognizer_normal(_raw_0, _text_0, {$: "Con", "head": {$: "RawPart", "raw": _first_0}, "tail": _reversed_0}, _line_0);
  }
}

function $recognizer_candidate_fields(_raw_0, _id_0, _start_0, _reversed_0, _line_0, _fields_0) {
  if (_fields_0.$ === "Some") {
    const _data_0 = _fields_0["value"];
    return {$: "ScanState", "mode": {$: "AfterAnnotation"}, "reversed": {$: "Con", "head": {$: "AnnotationPart", "id": _id_0, "raw": _raw_0, "fields": _data_0, "line": _start_0}, "tail": _reversed_0}, "line": nat_chk(_line_0 + 1)};
  } else {
    return {$: "ScanState", "mode": {$: "Neutral"}, "reversed": {$: "Con", "head": {$: "CandidateError", "raw": _raw_0, "message": "malformed or unsupported annotation body", "line": _start_0}, "tail": _reversed_0}, "line": nat_chk(_line_0 + 1)};
  }
}

function $recognizer_candidate_anchor(_raw_0, _lines_0, _start_0, _reversed_0, _line_0, _id_0) {
  if (_id_0.$ === "Some") {
    const _x_0 = _id_0["value"];
    return $recognizer_candidate_fields(_raw_0, _x_0, _start_0, _reversed_0, _line_0, $$recognizer_body($$List_reverse(_lines_0)));
  } else {
    return {$: "ScanState", "mode": {$: "Neutral"}, "reversed": {$: "Con", "head": {$: "CandidateError", "raw": _raw_0, "message": "missing or unsupported annotation block ID", "line": _start_0}, "tail": _reversed_0}, "line": nat_chk(_line_0 + 1)};
  }
}

function $recognizer_candidate_line(_raw_0, _text_0, _first_0, _lines_0, _start_0, _formatted_0, _reversed_0, _line_0, _quoted_0) {
  if (_quoted_0.$ === "Some") {
    const _q_0 = _quoted_0["value"];
    return {$: "ScanState", "mode": {$: "Candidate", "raw": (_first_0 + _raw_0), "reversed": {$: "Con", "head": _q_0, "tail": _lines_0}, "line": _start_0, "formatted": _formatted_0}, "reversed": _reversed_0, "line": nat_chk(_line_0 + 1)};
  } else {
    return $recognizer_candidate_anchor((_first_0 + _raw_0), _lines_0, _start_0, _reversed_0, _line_0, $$recognizer_anchor(_text_0));
  }
}

function $recognizer_fence_line(_raw_0, _char_0, _size_0, _quoted_0, _reversed_0, _line_0, _closed_0) {
  if (_closed_0) {
    return $recognizer_emit(_raw_0, {$: "Neutral"}, _reversed_0, _line_0);
  } else {
    return $recognizer_emit(_raw_0, {$: "Fence", "char": _char_0, "size": _size_0, "quoted": _quoted_0}, _reversed_0, _line_0);
  }
}

function $recognizer_quoted_fence_close(_text_0, _char_0, _size_0) {
  if (_text_0.$ === "None") {
    return false;
  } else {
    const _q_0 = _text_0["value"];
    return $recognizer_fence_close($$recognizer_indent(_q_0, 3), _char_0, _size_0);
  }
}

function $recognizer_close_kind(_text_0, _char_0, _size_0, _quoted_0) {
  if (_quoted_0) {
    return $recognizer_quoted_fence_close($$recognizer_unquote(_text_0), _char_0, _size_0);
  } else {
    return $recognizer_fence_close($$recognizer_indent(_text_0, 3), _char_0, _size_0);
  }
}

function $recognizer_context_line(_raw_0, _mode_0, _reversed_0, _line_0, _closed_0) {
  if (_closed_0) {
    return $recognizer_emit(_raw_0, {$: "Neutral"}, _reversed_0, _line_0);
  } else {
    return $recognizer_emit(_raw_0, _mode_0, _reversed_0, _line_0);
  }
}

function $recognizer_list_line(_raw_0, _text_0, _reversed_0, _line_0, _blank_0, _indented_0, _candidate_0) {
  if (_blank_0) {
    return $recognizer_emit(_raw_0, {$: "ListBody"}, _reversed_0, _line_0);
  } else {
    if (_indented_0) {
      if (_candidate_0) {
        return {$: "ScanState", "mode": {$: "ListBody"}, "reversed": {$: "Con", "head": {$: "CandidateError", "raw": _raw_0, "message": "nested annotation candidate inside list is unsupported", "line": _line_0}, "tail": _reversed_0}, "line": nat_chk(_line_0 + 1)};
      } else {
        return $recognizer_emit(_raw_0, {$: "ListBody"}, _reversed_0, _line_0);
      }
    } else {
      return $recognizer_normal(_raw_0, _text_0, _reversed_0, _line_0);
    }
  }
}

function $recognizer_after_annotation(_raw_0, _text_0, _reversed_0, _line_0, _blank_0) {
  if (_reversed_0.$ === "Con") {
    const _t_0 = _reversed_0["head"];
    if (_t_0.$ === "AnnotationPart") {
      const _id_0 = _t_0["id"];
      const _previous_0 = _t_0["raw"];
      const _fields_0 = _t_0["fields"];
      const _start_0 = _t_0["line"];
      const _rest_0 = _reversed_0["tail"];
      if (_blank_0) {
        return {$: "ScanState", "mode": {$: "Neutral"}, "reversed": {$: "Con", "head": {$: "AnnotationPart", "id": _id_0, "raw": (_previous_0 + _raw_0), "fields": _fields_0, "line": _start_0}, "tail": _rest_0}, "line": nat_chk(_line_0 + 1)};
      } else {
        return $recognizer_normal(_raw_0, _text_0, {$: "Con", "head": {$: "AnnotationPart", "id": _id_0, "raw": _previous_0, "fields": _fields_0, "line": _start_0}, "tail": _rest_0}, _line_0);
      }
    } else {
      const _rest_1 = _reversed_0["tail"];
      return $recognizer_normal(_raw_0, _text_0, {$: "Con", "head": _t_0, "tail": _rest_1}, _line_0);
    }
  } else {
    return $recognizer_normal(_raw_0, _text_0, _reversed_0, _line_0);
  }
}

function $recognizer_step(_mode_0, _raw_0, _text_0, _reversed_0, _line_0) {
  if (_mode_0.$ === "Neutral") {
    return $recognizer_normal(_raw_0, _text_0, _reversed_0, _line_0);
  } else if (_mode_0.$ === "AfterAnnotation") {
    return $recognizer_after_annotation(_raw_0, _text_0, _reversed_0, _line_0, $$String_is_empty(_text_0));
  } else if (_mode_0.$ === "Opening") {
    const _first_0 = _mode_0["raw"];
    const _start_0 = _mode_0["line"];
    return $recognizer_opening_next(_raw_0, _text_0, _first_0, _start_0, _reversed_0, _line_0, $$recognizer_header($$recognizer_unquote(_text_0)));
  } else if (_mode_0.$ === "Candidate") {
    const _first_1 = _mode_0["raw"];
    const _lines_0 = _mode_0["reversed"];
    const _start_1 = _mode_0["line"];
    const _formatted_0 = _mode_0["formatted"];
    return $recognizer_candidate_line(_raw_0, _text_0, _first_1, _lines_0, _start_1, _formatted_0, _reversed_0, _line_0, $$recognizer_unquote_style(_text_0, _formatted_0));
  } else if (_mode_0.$ === "Fence") {
    const _char_0 = _mode_0["char"];
    const _size_0 = _mode_0["size"];
    const _quoted_0 = _mode_0["quoted"];
    return $recognizer_fence_line(_raw_0, _char_0, _size_0, _quoted_0, _reversed_0, _line_0, $$recognizer_close_kind(_text_0, _char_0, _size_0, _quoted_0));
  } else if (_mode_0.$ === "HtmlComment") {
    return $recognizer_emit(_raw_0, $$recognizer_mode_comment($$recognizer_comment_state(_text_0, true)), _reversed_0, _line_0);
  } else if (_mode_0.$ === "ObsidianComment") {
    return $recognizer_context_line(_raw_0, {$: "ObsidianComment"}, _reversed_0, _line_0, $$recognizer_is_marker(_text_0, "%%"));
  } else if (_mode_0.$ === "Frontmatter") {
    const _x_0 = $$recognizer_is_marker(_text_0, "---");
    const _x_1 = $$recognizer_is_marker(_text_0, "...");
    return $recognizer_context_line(_raw_0, {$: "Frontmatter"}, _reversed_0, _line_0, (_x_0 || _x_1));
  } else if (_mode_0.$ === "OpaqueHtml") {
    return $recognizer_context_line(_raw_0, {$: "OpaqueHtml"}, _reversed_0, _line_0, $$String_is_empty($$String_trim(_text_0)));
  } else {
    const _x_2 = $$String_starts_with(_text_0, " ");
    const _x_3 = $$String_starts_with(_text_0, "\t");
    const _x_4 = $$recognizer_quoted_marker($$recognizer_unquote(_text_0), "%%");
    const _x_5 = $$recognizer_quoted_header($$recognizer_unquote(_text_0));
    return $recognizer_list_line(_raw_0, _text_0, _reversed_0, _line_0, $$String_is_empty($$String_trim(_text_0)), (_x_2 || _x_3), (_x_4 || _x_5));
  }
}

function $recognizer_run($0, $1) {
  for (;;) {
    {
      const _lines_0 = $0;
      const _state_0 = $1;
      if (_lines_0.$ === "Nil") {
        return _state_0;
      } else {
        const _t_0 = _lines_0["head"];
        const _text_0 = _t_0["body"];
        const _ending_0 = _t_0["ending"];
        const _rest_0 = _lines_0["tail"];
        const _mode_0 = _state_0["mode"];
        const _reversed_0 = _state_0["reversed"];
        const _line_0 = _state_0["line"];
        $0 = _rest_0;
        $1 = $$recognizer_step(_mode_0, $$document_encode({$: "Con", "head": {$: "Line", "body": _text_0, "ending": _ending_0}, "tail": {$: "Nil"}}), $$recognizer_clean(_text_0), _reversed_0, _line_0);
        continue;
      }
    }
  }
}

function $recognizer_finish(_state_0) {
  const _t_0 = _state_0["mode"];
  if (_t_0.$ === "Neutral") {
    const _reversed_0 = _state_0["reversed"];
    return {$: "Scan", "parts": $$List_reverse(_reversed_0), "closed": true};
  } else if (_t_0.$ === "AfterAnnotation") {
    const _reversed_1 = _state_0["reversed"];
    return {$: "Scan", "parts": $$List_reverse(_reversed_1), "closed": true};
  } else if (_t_0.$ === "ListBody") {
    const _reversed_2 = _state_0["reversed"];
    return {$: "Scan", "parts": $$List_reverse(_reversed_2), "closed": true};
  } else if (_t_0.$ === "Opening") {
    const _raw_0 = _t_0["raw"];
    const _reversed_3 = _state_0["reversed"];
    return {$: "Scan", "parts": $$List_reverse({$: "Con", "head": {$: "RawPart", "raw": _raw_0}, "tail": _reversed_3}), "closed": true};
  } else if (_t_0.$ === "Candidate") {
    const _raw_1 = _t_0["raw"];
    const _start_1 = _t_0["line"];
    const _reversed_4 = _state_0["reversed"];
    return {$: "Scan", "parts": $$List_reverse({$: "Con", "head": {$: "CandidateError", "raw": _raw_1, "message": "annotation has no closing anchor", "line": _start_1}, "tail": _reversed_4}), "closed": false};
  } else {
    const _reversed_5 = _state_0["reversed"];
    const _line_5 = _state_0["line"];
    return {$: "Scan", "parts": $$List_reverse({$: "Con", "head": {$: "CandidateError", "raw": "", "message": "unclosed Markdown context", "line": _line_5}, "tail": _reversed_5}), "closed": false};
  }
}

function $recognizer_scan_lines(_lines_0) {
  return $recognizer_finish($$recognizer_run(_lines_0, {$: "ScanState", "mode": {$: "Neutral"}, "reversed": {$: "Nil"}, "line": 0}));
}

function $recognizer_scan(_source_0) {
  return $recognizer_scan_lines($$document_decode(_source_0));
}

function $recognizer_part_raw(_part_0) {
  if (_part_0.$ === "RawPart") {
    const _text_0 = _part_0["raw"];
    return _text_0;
  } else if (_part_0.$ === "AnnotationPart") {
    const _text_1 = _part_0["raw"];
    return _text_1;
  } else {
    const _text_2 = _part_0["raw"];
    return _text_2;
  }
}

function $recognizer_render_go($0, $1) {
  for (;;) {
    {
      const _parts_0 = $0;
      const _acc_0 = $1;
      if (_parts_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _h_0 = _parts_0["head"];
        const _t_0 = _parts_0["tail"];
        const _x_0 = $$recognizer_part_raw(_h_0);
        $0 = _t_0;
        $1 = (_acc_0 + _x_0);
        continue;
      }
    }
  }
}

function $recognizer_render(_parts_0) {
  return $recognizer_render_go(_parts_0, "");
}

function $recognizer_has_id_go($0, $1, $2) {
  for (;;) {
    {
      const _parts_0 = $0;
      const _id_0 = $1;
      const _found_0 = $2;
      if (_parts_0.$ === "Nil") {
        return _found_0;
      } else {
        const _t_0 = _parts_0["head"];
        if (_t_0.$ === "AnnotationPart") {
          const _key_0 = _t_0["id"];
          const _rest_0 = _parts_0["tail"];
          const _x_0 = $$String_eq(_key_0, _id_0);
          $0 = _rest_0;
          $1 = _id_0;
          $2 = (_found_0 || _x_0);
          continue;
        } else {
          const _rest_1 = _parts_0["tail"];
          $0 = _rest_1;
          $1 = _id_0;
          $2 = _found_0;
          continue;
        }
      }
    }
  }
}

function $recognizer_has_id(_parts_0, _id_0) {
  return $recognizer_has_id_go(_parts_0, _id_0, false);
}

function $recognizer_errors_go($0, $1) {
  for (;;) {
    {
      const _parts_0 = $0;
      const _found_0 = $1;
      if (_parts_0.$ === "Nil") {
        return _found_0;
      } else {
        const _t_0 = _parts_0["head"];
        if (_t_0.$ === "CandidateError") {
          const _rest_0 = _parts_0["tail"];
          $0 = _rest_0;
          $1 = true;
          continue;
        } else if (_t_0.$ === "AnnotationPart") {
          const _id_0 = _t_0["id"];
          const _rest_1 = _parts_0["tail"];
          const _x_0 = $$recognizer_has_id(_rest_1, _id_0);
          $0 = _rest_1;
          $1 = (_found_0 || _x_0);
          continue;
        } else {
          const _rest_2 = _parts_0["tail"];
          $0 = _rest_2;
          $1 = _found_0;
          continue;
        }
      }
    }
  }
}

function $recognizer_errors_pairwise(_parts_0) {
  return $recognizer_errors_go(_parts_0, false);
}

function $recognizer_seen_chain(_key_0) {
  if (_key_0 === "") {
    return {$: "SeenEnd", "next": {$: "SeenNone"}};
  } else {
    const _h_0 = _key_0.slice(0, char_len(_key_0));
    const _t_0 = _key_0.slice(char_len(_key_0));
    return {$: "SeenChar", "char": _h_0, "down": $$recognizer_seen_chain(_t_0), "next": {$: "SeenNone"}};
  }
}

function $recognizer_seen_meets(_seen_0, _key_0) {
  if (_seen_0.$ === "SeenChar") {
    const _c_0 = _seen_0["char"];
    if (_key_0 !== "") {
      const _h_0 = _key_0.slice(0, char_len(_key_0));
      return $Char_is_eq(_c_0, _h_0);
    } else {
      return false;
    }
  } else {
    return false;
  }
}

function $recognizer_seen_joins(_seen_0, _key_0) {
  if (_seen_0.$ === "SeenChar") {
    const _c_0 = _seen_0["char"];
    if (_key_0 !== "") {
      const _h_0 = _key_0.slice(0, char_len(_key_0));
      return $Char_is_eq(_h_0, _c_0);
    } else {
      return false;
    }
  } else {
    return false;
  }
}

function $recognizer_seen_has_go($0, $1, $2) {
  for (;;) {
    {
      const _seen_0 = $0;
      const _key_0 = $1;
      const _same_0 = $2;
      if (_seen_0.$ === "SeenNone") {
        return false;
      } else if (_seen_0.$ === "SeenEnd") {
        const _next_0 = _seen_0["next"];
        if (_key_0 === "") {
          return true;
        } else {
          const _h_0 = _key_0.slice(0, char_len(_key_0));
          const _t_0 = _key_0.slice(char_len(_key_0));
          $0 = _next_0;
          $1 = (_h_0 + _t_0);
          $2 = $$recognizer_seen_meets(_next_0, (_h_0 + _t_0));
          continue;
        }
      } else {
        const _down_0 = _seen_0["down"];
        const _next_1 = _seen_0["next"];
        if (_key_0 === "") {
          $0 = _next_1;
          $1 = "";
          $2 = $$recognizer_seen_meets(_next_1, "");
          continue;
        } else {
          const _h_1 = _key_0.slice(0, char_len(_key_0));
          const _t_1 = _key_0.slice(char_len(_key_0));
          if (_same_0) {
            $0 = _down_0;
            $1 = _t_1;
            $2 = $$recognizer_seen_meets(_down_0, _t_1);
            continue;
          } else {
            $0 = _next_1;
            $1 = (_h_1 + _t_1);
            $2 = $$recognizer_seen_meets(_next_1, (_h_1 + _t_1));
            continue;
          }
        }
      }
    }
  }
}

function $recognizer_seen_has(_seen_0, _key_0) {
  return $recognizer_seen_has_go(_seen_0, _key_0, $$recognizer_seen_meets(_seen_0, _key_0));
}

function $recognizer_seen_add_go(_seen_0, _key_0, _same_0) {
  if (_seen_0.$ === "SeenNone") {
    if (_key_0 === "") {
      return {$: "SeenEnd", "next": {$: "SeenNone"}};
    } else {
      const _h_0 = _key_0.slice(0, char_len(_key_0));
      const _t_0 = _key_0.slice(char_len(_key_0));
      return {$: "SeenChar", "char": _h_0, "down": $$recognizer_seen_chain(_t_0), "next": {$: "SeenNone"}};
    }
  } else if (_seen_0.$ === "SeenEnd") {
    const _next_0 = _seen_0["next"];
    if (_key_0 === "") {
      return {$: "SeenEnd", "next": _next_0};
    } else {
      const _h_1 = _key_0.slice(0, char_len(_key_0));
      const _t_1 = _key_0.slice(char_len(_key_0));
      return {$: "SeenEnd", "next": $$recognizer_seen_add_go(_next_0, (_h_1 + _t_1), $$recognizer_seen_joins(_next_0, (_h_1 + _t_1)))};
    }
  } else {
    const _c_0 = _seen_0["char"];
    const _down_0 = _seen_0["down"];
    const _next_1 = _seen_0["next"];
    if (_key_0 === "") {
      return {$: "SeenEnd", "next": {$: "SeenChar", "char": _c_0, "down": _down_0, "next": _next_1}};
    } else {
      const _h_2 = _key_0.slice(0, char_len(_key_0));
      const _t_2 = _key_0.slice(char_len(_key_0));
      if (_same_0) {
        return {$: "SeenChar", "char": _c_0, "down": $$recognizer_seen_add_go(_down_0, _t_2, $$recognizer_seen_joins(_down_0, _t_2)), "next": _next_1};
      } else {
        return {$: "SeenChar", "char": _c_0, "down": _down_0, "next": $$recognizer_seen_add_go(_next_1, (_h_2 + _t_2), $$recognizer_seen_joins(_next_1, (_h_2 + _t_2)))};
      }
    }
  }
}

function $recognizer_seen_add(_seen_0, _key_0) {
  return $recognizer_seen_add_go(_seen_0, _key_0, $$recognizer_seen_joins(_seen_0, _key_0));
}

function $recognizer_errors_seen($0, $1, $2) {
  for (;;) {
    {
      const _reversed_0 = $0;
      const _seen_0 = $1;
      const _found_0 = $2;
      if (_reversed_0.$ === "Nil") {
        return _found_0;
      } else {
        const _t_0 = _reversed_0["head"];
        if (_t_0.$ === "CandidateError") {
          const _rest_0 = _reversed_0["tail"];
          $0 = _rest_0;
          $1 = _seen_0;
          $2 = true;
          continue;
        } else if (_t_0.$ === "AnnotationPart") {
          const _id_0 = _t_0["id"];
          const _rest_1 = _reversed_0["tail"];
          const _x_0 = $$recognizer_seen_has(_seen_0, _id_0);
          $0 = _rest_1;
          $1 = $$recognizer_seen_add(_seen_0, _id_0);
          $2 = (_x_0 || _found_0);
          continue;
        } else {
          const _rest_2 = _reversed_0["tail"];
          $0 = _rest_2;
          $1 = _seen_0;
          $2 = _found_0;
          continue;
        }
      }
    }
  }
}

function $recognizer_errors(_parts_0) {
  return $recognizer_errors_seen($$List_reverse(_parts_0), {$: "SeenNone"}, false);
}

function $recognizer_safe(_result_0) {
  const _parts_0 = _result_0["parts"];
  const _closed_0 = _result_0["closed"];
  return $Bool_and(_closed_0, $$Bool_not($$recognizer_errors(_parts_0)));
}

function $recognizer_without_id_go($0, $1, $2) {
  for (;;) {
    {
      const _parts_0 = $0;
      const _id_0 = $1;
      const _acc_0 = $2;
      if (_parts_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _part_0 = _parts_0["head"];
        const _rest_0 = _parts_0["tail"];
        const _skip_0 = $$recognizer_has_id({$: "Con", "head": _part_0, "tail": {$: "Nil"}}, _id_0);
        const _x_0 = $$Bool_pick(_skip_0, "", $$recognizer_part_raw(_part_0));
        $0 = _rest_0;
        $1 = _id_0;
        $2 = (_acc_0 + _x_0);
        continue;
      }
    }
  }
}

function $recognizer_without_id(_parts_0, _id_0) {
  return $recognizer_without_id_go(_parts_0, _id_0, "");
}

function $recognizer_delete_good(_parsed_0, _id_0) {
  const _parts_0 = _parsed_0["parts"];
  return {$: "SourceEdit", "source": $$recognizer_without_id(_parts_0, _id_0), "error": {$: "None"}};
}

function $recognizer_delete_checked(_source_0, _id_0, _parsed_0, _valid_0) {
  if (!_valid_0) {
    return {$: "SourceEdit", "source": _source_0, "error": {$: "Some", "value": "unsafe annotation document"}};
  } else {
    return $recognizer_delete_good(_parsed_0, _id_0);
  }
}

function $recognizer_delete(_source_0, _id_0) {
  const _parsed_0 = $$recognizer_scan(_source_0);
  return $recognizer_delete_checked(_source_0, _id_0, _parsed_0, $$recognizer_safe(_parsed_0));
}

function $recognizer_output(_edit_0) {
  const _source_0 = _edit_0["source"];
  return _source_0;
}

function $recognizer_duplicate_diagnostic(_id_0, _line_0, _rest_0, _duplicate_0) {
  if (_duplicate_0) {
    return {$: "Con", "head": {$: "Diagnostic", "line": _line_0, "message": ("duplicate annotation ID: " + _id_0)}, "tail": _rest_0};
  } else {
    return _rest_0;
  }
}

function $recognizer_diagnostics_go($0, $1) {
  for (;;) {
    {
      const _parts_0 = $0;
      const _acc_0 = $1;
      if (_parts_0.$ === "Nil") {
        return $List_reverse(_acc_0);
      } else {
        const _t_0 = _parts_0["head"];
        if (_t_0.$ === "CandidateError") {
          const _message_0 = _t_0["message"];
          const _line_0 = _t_0["line"];
          const _rest_0 = _parts_0["tail"];
          $0 = _rest_0;
          $1 = {$: "Con", "head": {$: "Diagnostic", "line": _line_0, "message": _message_0}, "tail": _acc_0};
          continue;
        } else if (_t_0.$ === "AnnotationPart") {
          const _id_0 = _t_0["id"];
          const _line_1 = _t_0["line"];
          const _rest_1 = _parts_0["tail"];
          $0 = _rest_1;
          $1 = $$recognizer_duplicate_diagnostic(_id_0, _line_1, _acc_0, $$recognizer_has_id(_rest_1, _id_0));
          continue;
        } else {
          const _rest_2 = _parts_0["tail"];
          $0 = _rest_2;
          $1 = _acc_0;
          continue;
        }
      }
    }
  }
}

function $recognizer_diagnostics_pairwise(_parts_0) {
  return $recognizer_diagnostics_go(_parts_0, {$: "Nil"});
}

function $recognizer_diagnostics_seen($0, $1, $2) {
  for (;;) {
    {
      const _reversed_0 = $0;
      const _seen_0 = $1;
      const _acc_0 = $2;
      if (_reversed_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _t_0 = _reversed_0["head"];
        if (_t_0.$ === "CandidateError") {
          const _message_0 = _t_0["message"];
          const _line_0 = _t_0["line"];
          const _rest_0 = _reversed_0["tail"];
          $0 = _rest_0;
          $1 = _seen_0;
          $2 = {$: "Con", "head": {$: "Diagnostic", "line": _line_0, "message": _message_0}, "tail": _acc_0};
          continue;
        } else if (_t_0.$ === "AnnotationPart") {
          const _id_0 = _t_0["id"];
          const _line_1 = _t_0["line"];
          const _rest_1 = _reversed_0["tail"];
          $0 = _rest_1;
          $1 = $$recognizer_seen_add(_seen_0, _id_0);
          $2 = $$recognizer_duplicate_diagnostic(_id_0, _line_1, _acc_0, $$recognizer_seen_has(_seen_0, _id_0));
          continue;
        } else {
          const _rest_2 = _reversed_0["tail"];
          $0 = _rest_2;
          $1 = _seen_0;
          $2 = _acc_0;
          continue;
        }
      }
    }
  }
}

function $recognizer_diagnostics(_parts_0) {
  return $recognizer_diagnostics_seen($$List_reverse(_parts_0), {$: "SeenNone"}, {$: "Nil"});
}

function $recognizer_lookup(_parts_0, _id_0) {
  if (_parts_0.$ === "Nil") {
    return {$: "None"};
  } else {
    const _head_0 = _parts_0["head"];
    const _rest_0 = _parts_0["tail"];
    return $Bool_pick($$recognizer_has_id({$: "Con", "head": _head_0, "tail": {$: "Nil"}}, _id_0), {$: "Some", "value": _head_0}, $$recognizer_lookup(_rest_0, _id_0));
  }
}

function $recognizer_replacement_part(_part_0, _id_0, _replacement_0) {
  const _matches_0 = $$recognizer_has_id({$: "Con", "head": _part_0, "tail": {$: "Nil"}}, _id_0);
  return $Bool_pick(_matches_0, _replacement_0, $$recognizer_part_raw(_part_0));
}

function $recognizer_replace_id(_parts_0, _id_0, _replacement_0) {
  if (_parts_0.$ === "Nil") {
    return "";
  } else {
    const _h_0 = _parts_0["head"];
    const _rest_0 = _parts_0["tail"];
    const _x_0 = $$recognizer_replacement_part(_h_0, _id_0, _replacement_0);
    const _x_1 = $$recognizer_replace_id(_rest_0, _id_0, _replacement_0);
    return (_x_0 + _x_1);
  }
}

function $codec_quote_line(_line_0) {
  return (">" + _line_0);
}

function $codec_unquote_line(_line_0) {
  if (_line_0 === "") {
    return {$: "None"};
  } else {
    const _t_0 = _line_0.slice(0, char_len(_line_0));
    const _t_1 = char_code(_t_0);
    if (_t_1 == 62) {
      const _rest_0 = _line_0.slice(char_len(_line_0));
      return {$: "Some", "value": _rest_0};
    } else {
      return {$: "None"};
    }
  }
}

function $codec_quote_lines(_lines_0) {
  if (_lines_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _line_0 = _lines_0["head"];
    const _rest_0 = _lines_0["tail"];
    return {$: "Con", "head": $$codec_quote_line(_line_0), "tail": $$codec_quote_lines(_rest_0)};
  }
}

function $codec_prepend_result(_line_0, _rest_0) {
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

function $codec_unquote_lines(_lines_0) {
  if (_lines_0.$ === "Nil") {
    return {$: "Some", "value": {$: "Nil"}};
  } else {
    const _line_0 = _lines_0["head"];
    const _rest_0 = _lines_0["tail"];
    return $codec_prepend_result($$codec_unquote_line(_line_0), $$codec_unquote_lines(_rest_0));
  }
}

function $evidence_word_tail(_bit_0, _a_0, _b_0, _proof_0) {
  if (_proof_0.$ === "None") {
    return {$: "None"};
  } else {
    const _e_0 = _proof_0["value"];
    return {$: "Some", "value": $$Equal_cong(_e_0)};
  }
}

function $evidence_word(_n_0, _a_0, _b_0) {
  if (_n_0 == 0) {
    return {$: "Some", "value": null};
  } else {
    const _p_0 = (_n_0 - 1);
    const _t_0 = _a_0["head"];
    if (!_t_0) {
      const _at_0 = _a_0["tail"];
      const _t_1 = _b_0["head"];
      if (!_t_1) {
        const _bt_0 = _b_0["tail"];
        return $evidence_word_tail(false, _at_0, _bt_0, $$evidence_word(_p_0, _at_0, _bt_0));
      } else {
        return {$: "None"};
      }
    } else {
      const _at_1 = _a_0["tail"];
      const _t_2 = _b_0["head"];
      if (_t_2) {
        const _bt_2 = _b_0["tail"];
        return $evidence_word_tail(true, _at_1, _bt_2, $$evidence_word(_p_0, _at_1, _bt_2));
      } else {
        return {$: "None"};
      }
    }
  }
}

function $evidence_char_words(_a_0, _b_0, _proof_0) {
  if (_proof_0.$ === "None") {
    return {$: "None"};
  } else {
    const _e_0 = _proof_0["value"];
    return {$: "Some", "value": $$Equal_cong(_e_0)};
  }
}

function $evidence_char(_a_0, _b_0) {
  const _t_0 = char_code(_a_0);
  const _wa_0 = u32_to_word(_t_0);
  const _t_1 = char_code(_b_0);
  const _wb_0 = u32_to_word(_t_1);
  return $evidence_char_words(_wa_0, _wb_0, $$evidence_word(32, _wa_0, _wb_0));
}

function $evidence_string_parts(_heads_0, _tails_0) {
  if (_heads_0.$ === "Some") {
    const _eh_0 = _heads_0["value"];
    if (_tails_0.$ === "Some") {
      const _et_0 = _tails_0["value"];
      return {$: "Some", "value": $$Equal_trans($$Equal_cong(_eh_0), $$Equal_cong(_et_0))};
    } else {
      return {$: "None"};
    }
  } else {
    return {$: "None"};
  }
}

function $evidence_continue_string(_heads_0, _next_0, __0) {
  return run_tail(_next_0, $$evidence_string_parts(_heads_0, __0));
}

function $evidence_string_go($0, $1, $2) {
  for (;;) {
    {
      const _a_0 = $0;
      const _b_0 = $1;
      const _next_0 = $2;
      if (_a_0 === "") {
        if (_b_0 === "") {
          return run_tail(_next_0, {$: "Some", "value": null});
        } else {
          return run_tail(_next_0, {$: "None"});
        }
      } else {
        const _ha_0 = _a_0.slice(0, char_len(_a_0));
        const _ta_0 = _a_0.slice(char_len(_a_0));
        if (_b_0 !== "") {
          const _hb_0 = _b_0.slice(0, char_len(_b_0));
          const _tb_0 = _b_0.slice(char_len(_b_0));
          $0 = _ta_0;
          $1 = _tb_0;
          $2 = run_clo($evidence_string_go_c0(_next_0,_ha_0,_hb_0));
          continue;
        } else {
          return run_tail(_next_0, {$: "None"});
        }
      }
    }
  }
}

function $evidence_string_go_c0(_next_0,_ha_0,_hb_0) {
  return (_x_0) => {
    return $evidence_continue_string($$evidence_char(_ha_0, _hb_0), _next_0, _x_0);
  }
}
function $evidence_string(_a_0, _b_0) {
  return $evidence_string_go(_a_0, _b_0, run_clo($evidence_string_c0()));
}

function $evidence_string_c0() {
  return (_x_0) => {
    return _x_0;
  }
}
function $evidence_same_checked(_equal_0, _e_0) {
  if (!_equal_0) {
    return {$: "None"};
  } else {
    return {$: "Some", "value": _e_0};
  }
}

function $evidence_same(_a_0, _b_0) {
  return $evidence_same_checked($$String_eq(_a_0, _b_0), null);
}

function $video_header_render(_header_0) {
  const _prefix_0 = _header_0["prefix"];
  const _title_0 = _header_0["title"];
  const _between_0 = _header_0["between"];
  const _timestamp_0 = _header_0["timestamp"];
  const _suffix_0 = _header_0["suffix"];
  const _x_0 = (_timestamp_0 + _suffix_0);
  const _x_1 = (_between_0 + _x_0);
  const _x_2 = (_title_0 + _x_1);
  return (_prefix_0 + _x_2);
}

function $video_header_whitespace(_char_0) {
  const _n_0 = $$Char_to_u32(_char_0);
  const _x_0 = (_n_0 === 12288);
  const _x_1 = (_n_0 === 65279);
  const _x_2 = (_n_0 === 8287);
  const _x_3 = (_x_0 || _x_1);
  const _x_4 = (_n_0 === 8239);
  const _x_5 = (_x_2 || _x_3);
  const _x_6 = (_n_0 === 8233);
  const _x_7 = (_x_4 || _x_5);
  const _x_8 = (_n_0 === 8232);
  const _x_9 = (_x_6 || _x_7);
  const _x_10 = $$Bool_and((_n_0 >= 8192), (_n_0 <= 8202));
  const _x_11 = (_x_8 || _x_9);
  const _x_12 = (_n_0 === 5760);
  const _x_13 = (_x_10 || _x_11);
  const _x_14 = (_n_0 === 160);
  const _x_15 = (_x_12 || _x_13);
  const _x_16 = (_n_0 === 32);
  const _x_17 = (_x_14 || _x_15);
  const _x_18 = $$Bool_and((_n_0 >= 9), (_n_0 <= 13));
  const _x_19 = (_x_16 || _x_17);
  return (_x_18 || _x_19);
}

function $video_header_count_choose(_count_0, _next_0, _space_0) {
  if (_space_0) {
    return run_tail(_next_0, {$: "Unit"});
  } else {
    return _count_0;
  }
}

function $video_header_spaces(_text_0, _count_0) {
  if (_text_0 === "") {
    return _count_0;
  } else {
    const _h_0 = _text_0.slice(0, char_len(_text_0));
    const _rest_0 = _text_0.slice(char_len(_text_0));
    return $video_header_count_choose(_count_0, run_clo($video_header_spaces_c0(_count_0,_rest_0)), $$video_header_whitespace(_h_0));
  }
}

function $video_header_spaces_c0(_count_0,_rest_0) {
  return (_x_0) => {
    return $video_header_spaces(_rest_0, nat_chk(_count_0 + 1));
  }
}
function $video_header_dot_go($0, $1) {
  for (;;) {
    {
      const _text_0 = $0;
      const _valid_0 = $1;
      if (_text_0 === "") {
        return _valid_0;
      } else {
        const _h_0 = _text_0.slice(0, char_len(_text_0));
        const _rest_0 = _text_0.slice(char_len(_text_0));
        const _n_0 = $$Char_to_u32(_h_0);
        const _x_0 = (_n_0 === 8232);
        const _x_1 = (_n_0 === 8233);
        const _x_2 = (_n_0 === 13);
        const _x_3 = (_x_0 || _x_1);
        const _x_4 = (_n_0 === 10);
        const _x_5 = (_x_2 || _x_3);
        $0 = _rest_0;
        $1 = $$Bool_and(_valid_0, $$Bool_not((_x_4 || _x_5)));
        continue;
      }
    }
  }
}

function $video_header_finish_fields(_prefix_0, _title_0, _between_0, _timestamp_0, _suffix_0, _good_0) {
  if (_good_0) {
    return {$: "Some", "value": {$: "Syntax", "prefix": _prefix_0, "title": _title_0, "between": _between_0, "timestamp": _timestamp_0, "suffix": _suffix_0}};
  } else {
    return {$: "None"};
  }
}

function $video_header_time_value(_prefix_0, _title_0, _between_0, _value_0, _suffix_0, _space_0) {
  const _timestamp_0 = $$String_drop(_value_0, _space_0);
  const _x_0 = $$String_take(_value_0, _space_0);
  return $video_header_finish_fields(_prefix_0, _title_0, (_between_0 + _x_0), _timestamp_0, _suffix_0, $$Bool_and($$video_header_dot_go(_title_0, true), $$video_header_dot_go(_timestamp_0, true)));
}

function $video_header_time_closed(_prefix_0, _title_0, _between_0, _core_0, _trailing_0, _closed_0) {
  if (_closed_0) {
    const _x_0 = [...str_out(_core_0)].length;
    const _value_0 = $$String_take(_core_0, (_x_0 < 2 ? 0 : _x_0 - 2));
    return $video_header_time_value(_prefix_0, _title_0, _between_0, _value_0, ("%%" + _trailing_0), $$Bool_pick($$String_starts_with(_value_0, " "), 1, 0));
  } else {
    return {$: "None"};
  }
}

function $video_header_time_parse(_prefix_0, _title_0, _between_0, _rest_0) {
  const _x_0 = [...str_out(_rest_0)].length;
  const _x_1 = $$video_header_spaces($$String_reverse(_rest_0), 0);
  const _size_0 = (_x_0 < _x_1 ? 0 : _x_0 - _x_1);
  const _core_0 = $$String_take(_rest_0, _size_0);
  return $video_header_time_closed(_prefix_0, _title_0, _between_0, _core_0, $$String_drop(_rest_0, _size_0), $$String_ends_with(_core_0, "%%"));
}

function $video_header_marker_checked(_prefix_0, _title_0, _gap_0, _rest_0, _good_0) {
  if (_good_0) {
    const _x_0 = (_gap_0 + "%%TIMESTAMP:");
    return $video_header_time_parse(_prefix_0, _title_0, ("**" + _x_0), $$String_drop(_rest_0, [...str_out("%%TIMESTAMP:")].length));
  } else {
    return {$: "None"};
  }
}

function $video_header_closing_checked(_prefix_0, _reversed_0, _text_0, _good_0) {
  if (_good_0) {
    const _after_0 = $$String_drop(_text_0, 2);
    const _size_0 = $$video_header_spaces(_after_0, 0);
    const _rest_0 = $$String_drop(_after_0, _size_0);
    return $video_header_marker_checked(_prefix_0, $$String_reverse(_reversed_0), $$String_take(_after_0, _size_0), _rest_0, $$String_starts_with(_rest_0, "%%TIMESTAMP:"));
  } else {
    return {$: "None"};
  }
}

function $video_header_prefer(_previous_0, _candidate_0) {
  if (_candidate_0.$ === "Some") {
    const _header_0 = _candidate_0["value"];
    return {$: "Some", "value": _header_0};
  } else {
    return _previous_0;
  }
}

function $video_header_search($0, $1, $2, $3) {
  for (;;) {
    {
      const _text_0 = $0;
      const _reversed_0 = $1;
      const _prefix_0 = $2;
      const _result_0 = $3;
      if (_text_0 === "") {
        return _result_0;
      } else {
        const _h_0 = _text_0.slice(0, char_len(_text_0));
        const _rest_0 = _text_0.slice(char_len(_text_0));
        $0 = _rest_0;
        $1 = (_h_0 + _reversed_0);
        $2 = _prefix_0;
        $3 = $$video_header_prefer(_result_0, $$video_header_closing_checked(_prefix_0, _reversed_0, (_h_0 + _rest_0), $$String_starts_with((_h_0 + _rest_0), "**")));
        continue;
      }
    }
  }
}

function $video_header_opening_checked(_prefix_0, _text_0, _good_0) {
  if (_good_0) {
    return $video_header_search($$String_drop(_text_0, 2), "", _prefix_0, {$: "None"});
  } else {
    return {$: "None"};
  }
}

function $video_header_raw_parse(_line_0) {
  if (_line_0 !== "") {
    const _t_0 = _line_0.slice(0, char_len(_line_0));
    const _t_1 = char_code(_t_0);
    if (_t_1 == 62) {
      const _rest_0 = _line_0.slice(char_len(_line_0));
      const _count_0 = $$video_header_spaces(_rest_0, 0);
      const _text_0 = $$String_drop(_rest_0, _count_0);
      const _x_0 = $$String_take(_rest_0, _count_0);
      const _x_1 = (_x_0 + "**");
      return $video_header_opening_checked((">" + _x_1), _text_0, $$String_starts_with(_text_0, "**"));
    } else {
      return {$: "None"};
    }
  } else {
    return {$: "None"};
  }
}

function $video_header_certify(_header_0, _proof_0) {
  if (_proof_0.$ === "Some") {
    const _e_0 = _proof_0["value"];
    return {$: "Recognized", "syntax": _header_0, "proof": _e_0};
  } else {
    return {$: "Rejected"};
  }
}

function $video_header_checked(_source_0, _parsed_0) {
  if (_parsed_0.$ === "None") {
    return {$: "Rejected"};
  } else {
    const _header_0 = _parsed_0["value"];
    return $video_header_certify(_header_0, $$evidence_string($$video_header_render(_header_0), _source_0));
  }
}

function $video_header_recognize(_source_0) {
  return $video_header_checked(_source_0, $$video_header_raw_parse(_source_0));
}

function $video_header_projected(_result_0) {
  if (_result_0.$ === "Rejected") {
    return {$: "None"};
  } else {
    const _syntax_0 = _result_0["syntax"];
    return {$: "Some", "value": _syntax_0};
  }
}

function $video_header_parse(_source_0) {
  return $video_header_projected($$video_header_recognize(_source_0));
}

function $video_header_with_title(_header_0, _value_0) {
  const _prefix_0 = _header_0["prefix"];
  const _between_0 = _header_0["between"];
  const _timestamp_0 = _header_0["timestamp"];
  const _suffix_0 = _header_0["suffix"];
  return {$: "Syntax", "prefix": _prefix_0, "title": _value_0, "between": _between_0, "timestamp": _timestamp_0, "suffix": _suffix_0};
}

function $video_header_with_time(_header_0, _value_0) {
  const _prefix_0 = _header_0["prefix"];
  const _title_0 = _header_0["title"];
  const _between_0 = _header_0["between"];
  const _suffix_0 = _header_0["suffix"];
  return {$: "Syntax", "prefix": _prefix_0, "title": _title_0, "between": _between_0, "timestamp": _value_0, "suffix": _suffix_0};
}

function $video_header_rewritten(_parsed_0, _title_0, _timestamp_0) {
  if (_parsed_0.$ === "None") {
    return {$: "None"};
  } else {
    const _header_0 = _parsed_0["value"];
    return {$: "Some", "value": $$video_header_render($$video_header_with_time($$video_header_with_title(_header_0, _title_0), _timestamp_0))};
  }
}

function $video_header_rewrite(_source_0, _title_0, _timestamp_0) {
  return $video_header_rewritten($$video_header_parse(_source_0), _title_0, _timestamp_0);
}

function $video_header_get_title(_header_0) {
  const _title_0 = _header_0["title"];
  return _title_0;
}

function $video_header_get_time(_header_0) {
  const _timestamp_0 = _header_0["timestamp"];
  return _timestamp_0;
}

function $video_header_layout(_header_0) {
  const _prefix_0 = _header_0["prefix"];
  const _between_0 = _header_0["between"];
  const _suffix_0 = _header_0["suffix"];
  return {$: "Layout", "prefix": _prefix_0, "between": _between_0, "suffix": _suffix_0};
}

function $video_header_reemitted(_source_0, _result_0) {
  if (_result_0.$ === "Rejected") {
    return _source_0;
  } else {
    const _syntax_0 = _result_0["syntax"];
    return $video_header_render(_syntax_0);
  }
}

function $video_block_header(_fields_0) {
  const _title_0 = _fields_0["title"];
  const _timestamp_0 = _fields_0["timestamp"];
  const _x_0 = (_timestamp_0 + "%%");
  const _x_1 = ("** %%TIMESTAMP: " + _x_0);
  const _x_2 = (_title_0 + _x_1);
  return (" **" + _x_2);
}

function $video_block_encode(_fields_0) {
  const _title_0 = _fields_0["title"];
  const _timestamp_0 = _fields_0["timestamp"];
  const _comment_0 = _fields_0["comment"];
  return $codec_quote_lines({$: "Con", "head": $$video_block_header({$: "Fields", "title": _title_0, "timestamp": _timestamp_0, "comment": {$: "Nil"}}), "tail": _comment_0});
}

function $video_block_from_header(_parsed_0, _comment_0) {
  if (_parsed_0.$ === "None") {
    return {$: "None"};
  } else {
    const _t_0 = _parsed_0["value"];
    const _title_0 = _t_0["title"];
    const _timestamp_0 = _t_0["timestamp"];
    return {$: "Some", "value": {$: "Fields", "title": _title_0, "timestamp": _timestamp_0, "comment": _comment_0}};
  }
}

function $video_block_unquoted(_lines_0) {
  if (_lines_0.$ === "Nil") {
    return {$: "None"};
  } else {
    const _first_0 = _lines_0["head"];
    const _comment_0 = _lines_0["tail"];
    return $video_block_from_header($$video_header_parse((">" + _first_0)), _comment_0);
  }
}

function $video_block_decoded(_lines_0) {
  if (_lines_0.$ === "None") {
    return {$: "None"};
  } else {
    const _body_0 = _lines_0["value"];
    return $video_block_unquoted(_body_0);
  }
}

function $video_block_decode(_lines_0) {
  return $video_block_decoded($$codec_unquote_lines(_lines_0));
}

function $video_block_get_title(_fields_0) {
  const _value_0 = _fields_0["title"];
  return _value_0;
}

function $video_block_get_time(_fields_0) {
  const _value_0 = _fields_0["timestamp"];
  return _value_0;
}

function $video_block_get_comment(_fields_0) {
  const _value_0 = _fields_0["comment"];
  return _value_0;
}

function $video_block_with_comment(_fields_0, _value_0) {
  const _title_0 = _fields_0["title"];
  const _timestamp_0 = _fields_0["timestamp"];
  return {$: "Fields", "title": _title_0, "timestamp": _timestamp_0, "comment": _value_0};
}

function $video_block_with_title(_fields_0, _value_0) {
  const _timestamp_0 = _fields_0["timestamp"];
  const _comment_0 = _fields_0["comment"];
  return {$: "Fields", "title": _value_0, "timestamp": _timestamp_0, "comment": _comment_0};
}

function $video_block_comment_line_valid(_text_0) {
  return $video_header_dot_go(_text_0, true);
}

function $video_document_part_raw(_part_0) {
  if (_part_0.$ === "Raw") {
    const _raw_0 = _part_0["raw"];
    return _raw_0;
  } else if (_part_0.$ === "Video") {
    const _raw_1 = _part_0["raw"];
    return _raw_1;
  } else if (_part_0.$ === "Foreign") {
    return "";
  } else {
    const _raw_2 = _part_0["raw"];
    return _raw_2;
  }
}

function $video_document_render_go($0, $1) {
  for (;;) {
    {
      const _parts_0 = $0;
      const _acc_0 = $1;
      if (_parts_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _head_0 = _parts_0["head"];
        const _rest_0 = _parts_0["tail"];
        const _x_0 = $$video_document_part_raw(_head_0);
        $0 = _rest_0;
        $1 = (_acc_0 + _x_0);
        continue;
      }
    }
  }
}

function $video_document_render(_parts_0) {
  return $video_document_render_go(_parts_0, "");
}

function $video_document_identifier(_text_0) {
  if (_text_0 === "") {
    return true;
  } else {
    const _h_0 = _text_0.slice(0, char_len(_text_0));
    const _rest_0 = _text_0.slice(char_len(_text_0));
    const _x_0 = (_h_0 + "");
    return $Bool_and(string_contains("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", _x_0), $$video_document_identifier(_rest_0));
  }
}

function $video_document_id_valid(_text_0) {
  return $Bool_and($$Bool_not($$String_is_empty(_text_0)), $$video_document_identifier(_text_0));
}

function $video_document_anchor(_text_0) {
  if (_text_0 !== "") {
    const _t_0 = _text_0.slice(0, char_len(_text_0));
    const _t_1 = char_code(_t_0);
    if (_t_1 == 94) {
      const _id_0 = _text_0.slice(char_len(_text_0));
      return $recognizer_checked_identifier(_id_0, $$video_document_id_valid(_id_0));
    } else {
      return {$: "None"};
    }
  } else {
    return {$: "None"};
  }
}

function $video_document_candidate(_text_0) {
  return $Bool_and($$String_starts_with($$String_trim_start(_text_0), ">"), string_contains(_text_0, "%%TIMESTAMP:"));
}

function $video_document_lf_line(_text_0, _ending_0) {
  if (_ending_0.$ === "Some") {
    const _t_0 = _ending_0["value"];
    const _t_1 = char_code(_t_0);
    if (_t_1 == 10) {
      return $Bool_not($$String_ends_with(_text_0, "\r"));
    } else {
      return false;
    }
  } else {
    return false;
  }
}

function $video_document_context_allows(_mode_0) {
  if (_mode_0.$ === "Neutral") {
    return true;
  } else if (_mode_0.$ === "AfterAnnotation") {
    return true;
  } else if (_mode_0.$ === "ListBody") {
    return true;
  } else {
    return false;
  }
}

function $video_document_shadow_parts($0, $1) {
  for (;;) {
    {
      const _parts_0 = $0;
      const _acc_0 = $1;
      if (_parts_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _t_0 = _parts_0["head"];
        if (_t_0.$ === "AnnotationPart") {
          const _id_0 = _t_0["id"];
          const _rest_0 = _parts_0["tail"];
          $0 = _rest_0;
          $1 = {$: "Con", "head": {$: "Foreign", "id": _id_0}, "tail": _acc_0};
          continue;
        } else if (_t_0.$ === "CandidateError") {
          const _message_0 = _t_0["message"];
          const _line_1 = _t_0["line"];
          const _rest_1 = _parts_0["tail"];
          $0 = _rest_1;
          $1 = {$: "Con", "head": {$: "Problem", "raw": "", "message": _message_0, "line": _line_1}, "tail": _acc_0};
          continue;
        } else {
          const _rest_2 = _parts_0["tail"];
          $0 = _rest_2;
          $1 = _acc_0;
          continue;
        }
      }
    }
  }
}

function $video_document_shadow_result(_raw_0, _reversed_0, _result_0) {
  const _context_0 = _result_0["mode"];
  const _parts_0 = _result_0["reversed"];
  const _line_0 = _result_0["line"];
  return {$: "State", "mode": {$: "Watching", "context": _context_0}, "reversed": $$video_document_shadow_parts(_parts_0, {$: "Con", "head": {$: "Raw", "raw": _raw_0}, "tail": _reversed_0}), "line": _line_0};
}

function $video_document_shadow(_raw_0, _text_0, _reversed_0, _line_0, _context_0) {
  return $video_document_shadow_result(_raw_0, _reversed_0, $$recognizer_step(_context_0, _raw_0, _text_0, {$: "Nil"}, _line_0));
}

function $video_document_start_leading(_raw_0, _text_0, _rest_0, _line_0, _valid_0, _leading_0, _good_0) {
  if (_good_0) {
    return {$: "State", "mode": {$: "Reading", "raw": (_leading_0 + _raw_0), "lines": {$: "Con", "head": _text_0, "tail": {$: "Nil"}}, "line": _line_0, "valid": _valid_0}, "reversed": _rest_0, "line": nat_chk(_line_0 + 1)};
  } else {
    return {$: "State", "mode": {$: "Watching", "context": {$: "Neutral"}}, "reversed": {$: "Con", "head": {$: "Problem", "raw": _raw_0, "message": "video annotation needs a separate leading LF blank line", "line": _line_0}, "tail": {$: "Con", "head": {$: "Raw", "raw": _leading_0}, "tail": _rest_0}}, "line": nat_chk(_line_0 + 1)};
  }
}

function $video_document_start_body(_raw_0, _text_0, _reversed_0, _line_0, _valid_0) {
  if (_reversed_0.$ === "Con") {
    const _t_0 = _reversed_0["head"];
    if (_t_0.$ === "Raw") {
      const _leading_0 = _t_0["raw"];
      const _rest_0 = _reversed_0["tail"];
      return $video_document_start_leading(_raw_0, _text_0, _rest_0, _line_0, _valid_0, _leading_0, $$String_eq(_leading_0, "\n"));
    } else {
      const _rest_1 = _reversed_0["tail"];
      return {$: "State", "mode": {$: "Watching", "context": {$: "Neutral"}}, "reversed": {$: "Con", "head": {$: "Problem", "raw": _raw_0, "message": "video annotation needs a separate leading LF blank line", "line": _line_0}, "tail": {$: "Con", "head": _t_0, "tail": _rest_1}}, "line": nat_chk(_line_0 + 1)};
    }
  } else {
    return {$: "State", "mode": {$: "Watching", "context": {$: "Neutral"}}, "reversed": {$: "Con", "head": {$: "Problem", "raw": _raw_0, "message": "video annotation needs a separate leading LF blank line", "line": _line_0}, "tail": _reversed_0}, "line": nat_chk(_line_0 + 1)};
  }
}

function $video_document_watch(_raw_0, _text_0, _reversed_0, _line_0, _context_0, _lf_0, _starts_0) {
  if (_starts_0) {
    return $video_document_start_body(_raw_0, _text_0, _reversed_0, _line_0, _lf_0);
  } else {
    return $video_document_shadow(_raw_0, _text_0, _reversed_0, _line_0, _context_0);
  }
}

function $video_document_close_body(_raw_0, _reversed_0, _line_0, _start_0, _id_0, _fields_0, _valid_0) {
  if (_id_0.$ === "Some") {
    const _key_0 = _id_0["value"];
    if (_fields_0.$ === "Some") {
      const _value_0 = _fields_0["value"];
      if (_valid_0) {
        return {$: "State", "mode": {$: "AfterVideo"}, "reversed": {$: "Con", "head": {$: "Video", "id": _key_0, "raw": _raw_0, "fields": _value_0, "line": _start_0}, "tail": _reversed_0}, "line": nat_chk(_line_0 + 1)};
      } else {
        return {$: "State", "mode": {$: "Watching", "context": {$: "Neutral"}}, "reversed": {$: "Con", "head": {$: "Problem", "raw": _raw_0, "message": "malformed or unsupported video block (LF, header, body or ID)", "line": _start_0}, "tail": _reversed_0}, "line": nat_chk(_line_0 + 1)};
      }
    } else {
      return {$: "State", "mode": {$: "Watching", "context": {$: "Neutral"}}, "reversed": {$: "Con", "head": {$: "Problem", "raw": _raw_0, "message": "malformed or unsupported video block (LF, header, body or ID)", "line": _start_0}, "tail": _reversed_0}, "line": nat_chk(_line_0 + 1)};
    }
  } else {
    return {$: "State", "mode": {$: "Watching", "context": {$: "Neutral"}}, "reversed": {$: "Con", "head": {$: "Problem", "raw": _raw_0, "message": "malformed or unsupported video block (LF, header, body or ID)", "line": _start_0}, "tail": _reversed_0}, "line": nat_chk(_line_0 + 1)};
  }
}

function $video_document_read_line(_raw_0, _text_0, _previous_0, _lines_0, _start_0, _valid_0, _reversed_0, _line_0, _lf_0, _quoted_0) {
  if (_quoted_0) {
    return {$: "State", "mode": {$: "Reading", "raw": (_previous_0 + _raw_0), "lines": {$: "Con", "head": _text_0, "tail": _lines_0}, "line": _start_0, "valid": $$Bool_and(_valid_0, $$Bool_and(_lf_0, $$Bool_and($$video_block_comment_line_valid(_text_0), $$Bool_not($$video_document_candidate(_text_0)))))}, "reversed": _reversed_0, "line": nat_chk(_line_0 + 1)};
  } else {
    return $video_document_close_body((_previous_0 + _raw_0), _reversed_0, _line_0, _start_0, $$video_document_anchor(_text_0), $$video_block_decode($$List_reverse(_lines_0)), $$Bool_and(_valid_0, _lf_0));
  }
}

function $video_document_append_blank(_reversed_0, _raw_0) {
  if (_reversed_0.$ === "Con") {
    const _t_0 = _reversed_0["head"];
    if (_t_0.$ === "Video") {
      const _id_0 = _t_0["id"];
      const _previous_0 = _t_0["raw"];
      const _fields_0 = _t_0["fields"];
      const _line_0 = _t_0["line"];
      const _rest_0 = _reversed_0["tail"];
      return {$: "Con", "head": {$: "Video", "id": _id_0, "raw": (_previous_0 + _raw_0), "fields": _fields_0, "line": _line_0}, "tail": _rest_0};
    } else {
      const _rest_1 = _reversed_0["tail"];
      return {$: "Con", "head": {$: "Raw", "raw": _raw_0}, "tail": {$: "Con", "head": _t_0, "tail": _rest_1}};
    }
  } else {
    return {$: "Con", "head": {$: "Raw", "raw": _raw_0}, "tail": _reversed_0};
  }
}

function $video_document_after(_raw_0, _text_0, _reversed_0, _line_0, _lf_0, _blank_0) {
  if (_blank_0) {
    return {$: "State", "mode": {$: "PendingBlank", "raw": _raw_0}, "reversed": _reversed_0, "line": nat_chk(_line_0 + 1)};
  } else {
    return $video_document_watch(_raw_0, _text_0, _reversed_0, _line_0, {$: "Neutral"}, _lf_0, $$video_document_candidate(_text_0));
  }
}

function $video_document_pending(_raw_0, _text_0, _previous_0, _reversed_0, _line_0, _lf_0, _starts_0) {
  if (_starts_0) {
    return $video_document_start_body(_raw_0, _text_0, {$: "Con", "head": {$: "Raw", "raw": _previous_0}, "tail": _reversed_0}, _line_0, _lf_0);
  } else {
    return $video_document_watch(_raw_0, _text_0, $$video_document_append_blank(_reversed_0, _previous_0), _line_0, {$: "Neutral"}, _lf_0, false);
  }
}

function $video_document_step(_raw_0, _text_0, _ending_0, _state_0) {
  const _t_0 = _state_0["mode"];
  if (_t_0.$ === "Watching") {
    const _context_0 = _t_0["context"];
    const _reversed_0 = _state_0["reversed"];
    const _line_0 = _state_0["line"];
    return $video_document_watch(_raw_0, _text_0, _reversed_0, _line_0, _context_0, $$video_document_lf_line(_text_0, _ending_0), $$Bool_and($$video_document_context_allows(_context_0), $$video_document_candidate(_text_0)));
  } else if (_t_0.$ === "Reading") {
    const _previous_0 = _t_0["raw"];
    const _lines_0 = _t_0["lines"];
    const _start_0 = _t_0["line"];
    const _valid_0 = _t_0["valid"];
    const _reversed_1 = _state_0["reversed"];
    const _line_1 = _state_0["line"];
    return $video_document_read_line(_raw_0, _text_0, _previous_0, _lines_0, _start_0, _valid_0, _reversed_1, _line_1, $$video_document_lf_line(_text_0, _ending_0), $$String_starts_with(_text_0, ">"));
  } else if (_t_0.$ === "AfterVideo") {
    const _reversed_2 = _state_0["reversed"];
    const _line_2 = _state_0["line"];
    return $video_document_after(_raw_0, _text_0, _reversed_2, _line_2, $$video_document_lf_line(_text_0, _ending_0), $$Bool_and($$String_is_empty(_text_0), $$video_document_lf_line(_text_0, _ending_0)));
  } else {
    const _previous_1 = _t_0["raw"];
    const _reversed_3 = _state_0["reversed"];
    const _line_3 = _state_0["line"];
    return $video_document_pending(_raw_0, _text_0, _previous_1, _reversed_3, _line_3, $$video_document_lf_line(_text_0, _ending_0), $$video_document_candidate(_text_0));
  }
}

function $video_document_run($0, $1) {
  for (;;) {
    {
      const _lines_0 = $0;
      const _state_0 = $1;
      if (_lines_0.$ === "Nil") {
        return _state_0;
      } else {
        const _t_0 = _lines_0["head"];
        const _text_0 = _t_0["body"];
        const _ending_0 = _t_0["ending"];
        const _rest_0 = _lines_0["tail"];
        $0 = _rest_0;
        $1 = $$video_document_step($$document_encode({$: "Con", "head": {$: "Line", "body": _text_0, "ending": _ending_0}, "tail": {$: "Nil"}}), _text_0, _ending_0, _state_0);
        continue;
      }
    }
  }
}

function $video_document_finish_context(_reversed_0, _context_0) {
  const _parts_0 = _context_0["parts"];
  const _closed_0 = _context_0["closed"];
  return {$: "Scan", "parts": $$List_reverse($$video_document_shadow_parts(_parts_0, _reversed_0)), "closed": _closed_0};
}

function $video_document_finish(_state_0) {
  const _t_0 = _state_0["mode"];
  if (_t_0.$ === "Watching") {
    const _context_0 = _t_0["context"];
    const _reversed_0 = _state_0["reversed"];
    const _line_0 = _state_0["line"];
    return $video_document_finish_context(_reversed_0, $$recognizer_finish({$: "ScanState", "mode": _context_0, "reversed": {$: "Nil"}, "line": _line_0}));
  } else if (_t_0.$ === "Reading") {
    const _raw_0 = _t_0["raw"];
    const _start_0 = _t_0["line"];
    const _reversed_1 = _state_0["reversed"];
    return {$: "Scan", "parts": $$List_reverse({$: "Con", "head": {$: "Problem", "raw": _raw_0, "message": "video annotation has no closing block ID", "line": _start_0}, "tail": _reversed_1}), "closed": false};
  } else if (_t_0.$ === "AfterVideo") {
    const _reversed_2 = _state_0["reversed"];
    return {$: "Scan", "parts": $$List_reverse(_reversed_2), "closed": true};
  } else {
    const _raw_1 = _t_0["raw"];
    const _reversed_3 = _state_0["reversed"];
    return {$: "Scan", "parts": $$List_reverse($$video_document_append_blank(_reversed_3, _raw_1)), "closed": true};
  }
}

function $video_document_scan(_source_0) {
  return $video_document_finish($$video_document_run($$document_decode(_source_0), {$: "State", "mode": {$: "Watching", "context": {$: "Neutral"}}, "reversed": {$: "Nil"}, "line": 0}));
}

function $video_document_part_id(_part_0) {
  if (_part_0.$ === "Video") {
    const _id_0 = _part_0["id"];
    return {$: "Some", "value": _id_0};
  } else if (_part_0.$ === "Foreign") {
    const _id_1 = _part_0["id"];
    return {$: "Some", "value": _id_1};
  } else {
    return {$: "None"};
  }
}

function $video_document_same_id(_id_0, _key_0) {
  if (_id_0.$ === "Some") {
    const _value_0 = _id_0["value"];
    return $String_eq(_value_0, _key_0);
  } else {
    return false;
  }
}

function $video_document_has_id(_parts_0, _key_0) {
  if (_parts_0.$ === "Nil") {
    return false;
  } else {
    const _head_0 = _parts_0["head"];
    const _rest_0 = _parts_0["tail"];
    const _x_0 = $$video_document_same_id($$video_document_part_id(_head_0), _key_0);
    const _x_1 = $$video_document_has_id(_rest_0, _key_0);
    return (_x_0 || _x_1);
  }
}

function $video_document_duplicate(_id_0, _rest_0) {
  if (_id_0.$ === "Some") {
    const _key_0 = _id_0["value"];
    return $video_document_has_id(_rest_0, _key_0);
  } else {
    return false;
  }
}

function $video_document_errors_pairwise(_parts_0) {
  if (_parts_0.$ === "Nil") {
    return false;
  } else {
    const _t_0 = _parts_0["head"];
    if (_t_0.$ === "Problem") {
      return true;
    } else {
      const _rest_1 = _parts_0["tail"];
      const _x_0 = $$video_document_duplicate($$video_document_part_id(_t_0), _rest_1);
      const _x_1 = $$video_document_errors_pairwise(_rest_1);
      return (_x_0 || _x_1);
    }
  }
}

function $video_document_errors_seen($0, $1, $2) {
  for (;;) {
    {
      const _reversed_0 = $0;
      const _seen_0 = $1;
      const _found_0 = $2;
      if (_reversed_0.$ === "Nil") {
        return _found_0;
      } else {
        const _t_0 = _reversed_0["head"];
        if (_t_0.$ === "Problem") {
          const _rest_0 = _reversed_0["tail"];
          $0 = _rest_0;
          $1 = _seen_0;
          $2 = true;
          continue;
        } else if (_t_0.$ === "Video") {
          const _id_0 = _t_0["id"];
          const _rest_1 = _reversed_0["tail"];
          const _x_0 = $$recognizer_seen_has(_seen_0, _id_0);
          $0 = _rest_1;
          $1 = $$recognizer_seen_add(_seen_0, _id_0);
          $2 = (_x_0 || _found_0);
          continue;
        } else if (_t_0.$ === "Foreign") {
          const _id_1 = _t_0["id"];
          const _rest_2 = _reversed_0["tail"];
          const _x_1 = $$recognizer_seen_has(_seen_0, _id_1);
          $0 = _rest_2;
          $1 = $$recognizer_seen_add(_seen_0, _id_1);
          $2 = (_x_1 || _found_0);
          continue;
        } else {
          const _rest_3 = _reversed_0["tail"];
          $0 = _rest_3;
          $1 = _seen_0;
          $2 = _found_0;
          continue;
        }
      }
    }
  }
}

function $video_document_errors(_parts_0) {
  return $video_document_errors_seen($$List_reverse(_parts_0), {$: "SeenNone"}, false);
}

function $video_document_safe(_result_0) {
  const _parts_0 = _result_0["parts"];
  const _closed_0 = _result_0["closed"];
  return $Bool_and(_closed_0, $$Bool_not($$video_document_errors(_parts_0)));
}

function $video_document_is_video(_part_0, _key_0) {
  if (_part_0.$ === "Video") {
    const _id_0 = _part_0["id"];
    return $String_eq(_id_0, _key_0);
  } else {
    return false;
  }
}

function $video_document_without($0, $1, $2) {
  for (;;) {
    {
      const _parts_0 = $0;
      const _key_0 = $1;
      const _acc_0 = $2;
      if (_parts_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _head_0 = _parts_0["head"];
        const _rest_0 = _parts_0["tail"];
        const _x_0 = $$Bool_pick($$video_document_is_video(_head_0, _key_0), "", $$video_document_part_raw(_head_0));
        $0 = _rest_0;
        $1 = _key_0;
        $2 = (_acc_0 + _x_0);
        continue;
      }
    }
  }
}

function $video_document_get_parts(_result_0) {
  const _parts_0 = _result_0["parts"];
  return _parts_0;
}

function $video_document_has_video(_parts_0, _key_0) {
  if (_parts_0.$ === "Nil") {
    return false;
  } else {
    const _head_0 = _parts_0["head"];
    const _rest_0 = _parts_0["tail"];
    const _x_0 = $$video_document_is_video(_head_0, _key_0);
    const _x_1 = $$video_document_has_video(_rest_0, _key_0);
    return (_x_0 || _x_1);
  }
}

function $video_document_delete_good(_parsed_0, _key_0) {
  const _parts_0 = _parsed_0["parts"];
  return {$: "Edit", "source": $$video_document_without(_parts_0, _key_0, ""), "error": {$: "None"}};
}

function $video_document_delete_checked(_source_0, _key_0, _parsed_0, _valid_0) {
  if (!_valid_0) {
    return {$: "Edit", "source": _source_0, "error": {$: "Some", "value": "unsafe or ambiguous annotation document"}};
  } else {
    return $video_document_delete_good(_parsed_0, _key_0);
  }
}

function $video_document_delete(_source_0, _key_0) {
  const _parsed_0 = $$video_document_scan(_source_0);
  return $video_document_delete_checked(_source_0, _key_0, _parsed_0, $$Bool_and($$video_document_safe(_parsed_0), $$video_document_has_video($$video_document_get_parts(_parsed_0), _key_0)));
}

function $video_document_output(_edit_0) {
  const _source_0 = _edit_0["source"];
  return _source_0;
}

function $video_document_lookup(_parts_0, _key_0) {
  if (_parts_0.$ === "Nil") {
    return {$: "None"};
  } else {
    const _head_0 = _parts_0["head"];
    const _rest_0 = _parts_0["tail"];
    return $Bool_pick($$video_document_is_video(_head_0, _key_0), {$: "Some", "value": _head_0}, $$video_document_lookup(_rest_0, _key_0));
  }
}

function $video_document_replace_go($0, $1, $2, $3) {
  for (;;) {
    {
      const _parts_0 = $0;
      const _key_0 = $1;
      const _replacement_0 = $2;
      const _acc_0 = $3;
      if (_parts_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _head_0 = _parts_0["head"];
        const _rest_0 = _parts_0["tail"];
        const _x_0 = $$Bool_pick($$video_document_is_video(_head_0, _key_0), _replacement_0, $$video_document_part_raw(_head_0));
        $0 = _rest_0;
        $1 = _key_0;
        $2 = _replacement_0;
        $3 = (_acc_0 + _x_0);
        continue;
      }
    }
  }
}

function $video_document_masked(_source_0, _id_0) {
  return $video_document_without($$video_document_get_parts($$video_document_scan(_source_0)), _id_0, "");
}

function $certify_stable(_original_0, _id_0, _candidate_0, _proof_0, _stable_0) {
  if (_stable_0.$ === "None") {
    return {$: "CreationRefused", "message": "created video annotation does not own complete separators"};
  } else {
    const _e_0 = _stable_0["value"];
    return {$: "CreationReady", "source": _candidate_0, "proof": _proof_0, "stable": _e_0};
  }
}

function $certify(_original_0, _id_0, _candidate_0, _proof_0) {
  if (_proof_0.$ === "None") {
    return {$: "CreationRefused", "message": "created video annotation did not reparse/delete to the boundary-normalized source"};
  } else {
    const _e_0 = _proof_0["value"];
    return $certify_stable(_original_0, _id_0, _candidate_0, _e_0, $$evidence_same($$boundary_normalize(_candidate_0), _candidate_0));
  }
}

function $check_candidate(_original_0, _id_0, _candidate_0, _safe_0) {
  if (!_safe_0) {
    return {$: "CreationRefused", "message": "created video annotation is malformed, ambiguous, or in an unsafe context"};
  } else {
    return $certify(_original_0, _id_0, _candidate_0, $$evidence_same($$video_document_output($$video_document_delete(_candidate_0, _id_0)), $$boundary_normalize(_original_0)));
  }
}

function $create_allowed(_original_0, _id_0, _body_0, _allowed_0) {
  if (!_allowed_0) {
    return {$: "CreationRefused", "message": "unsafe document, duplicate ID, or invalid ID"};
  } else {
    const _x_0 = (_id_0 + "\n\n");
    const _x_1 = ("\n^" + _x_0);
    const _x_2 = (_body_0 + _x_1);
    const _x_3 = $$boundary_normalize(_original_0);
    const _x_4 = ("\n" + _x_2);
    const _candidate_0 = (_x_3 + _x_4);
    return $check_candidate(_original_0, _id_0, _candidate_0, $$video_document_safe($$video_document_scan(_candidate_0)));
  }
}

function $allowed(_id_0, _parsed_0) {
  const _parts_0 = _parsed_0["parts"];
  const _closed_0 = _parsed_0["closed"];
  return $Bool_and($$video_document_id_valid(_id_0), $$Bool_and(_closed_0, $$Bool_and($$Bool_not($$video_document_errors(_parts_0)), $$Bool_not($$video_document_has_id(_parts_0, _id_0)))));
}

function $create(_original_0, _id_0, _body_0) {
  return $create_allowed(_original_0, _id_0, _body_0, $$allowed(_id_0, $$video_document_scan(_original_0)));
}

function $succeeded(_result_0) {
  if (_result_0.$ === "CreationRefused") {
    return false;
  } else {
    return true;
  }
}

function $cycle_result(_original_0, _id_0, _result_0) {
  if (_result_0.$ === "CreationRefused") {
    return _original_0;
  } else {
    const _source_0 = _result_0["source"];
    return $video_document_output($$video_document_delete(_source_0, _id_0));
  }
}

function $cycle(_original_0, _id_0, _body_0) {
  return $cycle_result(_original_0, _id_0, $$create(_original_0, _id_0, _body_0));
}

function $result_source(_original_0, _id_0, _result_0) {
  if (_result_0.$ === "CreationRefused") {
    return _original_0;
  } else {
    const _source_0 = _result_0["source"];
    return _source_0;
  }
}

function $Char_is_eq(_a_0, _b_0) {
  const _x_0 = char_code(_a_0);
  const _y_0 = char_code(_b_0);
  return (_x_0 === _y_0);
}

function $String_reverse(_s_0) {
  return $String_reverse_go(_s_0, "");
}

function $List_reverse(_xs_0) {
  return $List_reverse_go(_xs_0, {$: "Nil"});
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

function $String_trim(_s_0) {
  return $String_trim_end($$String_trim_start(_s_0));
}

function $String_starts_with(_s_0, _p_0) {
  return $String_starts_with_go(_p_0, _s_0);
}

function $String_trim_start($0, $1, $2) {
  let $pc = 0;
  for (;;) switch ($pc) {
    case 0: {
      const _s_0 = $0;
      if (_s_0 === "") {
        return "";
      } else {
        const _h_0 = _s_0.slice(0, char_len(_s_0));
        const _t_0 = _s_0.slice(char_len(_s_0));
        $0 = _t_0;
        $1 = _h_0;
        $2 = $$Char_is_space(_h_0);
        $pc = 1; continue;
      }
    }
    case 1: {
      const _t_0 = $0;
      const _h_0 = $1;
      const _space_0 = $2;
      if (!_space_0) {
        return (_h_0 + _t_0);
      } else {
        $0 = _t_0;
        $pc = 0; continue;
      }
    }
  }
}

function $Char_is_space(_c_0) {
  const _x_0 = char_code(_c_0);
  const _x_1 = (_x_0 === 32);
  const _x_2 = $$Bool_and((_x_0 >= 9), (_x_0 <= 13));
  return (_x_1 || _x_2);
}

function $Bool_not(_b_0) {
  if (!_b_0) {
    return true;
  } else {
    return false;
  }
}

function $Bool_and(_a_0, _b_0) {
  if (!_a_0) {
    return false;
  } else {
    return _b_0;
  }
}

function $Char_is_alpha(_c_0) {
  const _x_0 = $$Char_is_upper(_c_0);
  const _x_1 = $$Char_is_lower(_c_0);
  return (_x_0 || _x_1);
}

function $Char_is_digit(_c_0) {
  const _x_0 = char_code(_c_0);
  return $Bool_and((_x_0 >= 48), (_x_0 <= 57));
}

function $String_is_empty(_s_0) {
  if (_s_0 === "") {
    return true;
  } else {
    return false;
  }
}

function $String_trim_end(_s_0) {
  return $String_reverse($$String_trim_start($$String_reverse(_s_0)));
}

function $String_ends_with(_s_0, _p_0) {
  return $String_starts_with($$String_reverse(_s_0), $$String_reverse(_p_0));
}

function $String_join(_xs_0, _sep_0) {
  if (_xs_0.$ === "Nil") {
    return "";
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    return $String_join_go(_t_0, _h_0, _sep_0);
  }
}

function $List_head(_xs_0) {
  if (_xs_0.$ === "Nil") {
    return {$: "None"};
  } else {
    const _h_0 = _xs_0["head"];
    return {$: "Some", "value": _h_0};
  }
}

function $List_drop($0, $1) {
  for (;;) {
    {
      const _xs_0 = $0;
      const _n_0 = $1;
      if (_xs_0.$ === "Nil") {
        return {$: "Nil"};
      } else {
        const _h_0 = _xs_0["head"];
        const _t_0 = _xs_0["tail"];
        if (_n_0 == 0) {
          return {$: "Con", "head": _h_0, "tail": _t_0};
        } else {
          const _p_0 = (_n_0 - 1);
          $0 = _t_0;
          $1 = _p_0;
          continue;
        }
      }
    }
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

function $List_is_empty(_xs_0) {
  if (_xs_0.$ === "Nil") {
    return true;
  } else {
    return false;
  }
}

function $Nat_is_le(_a_0, _b_0) {
  return $Cmp_is_le(cmp_new(_a_0, _b_0));
}

function $Nat_is_ge(_a_0, _b_0) {
  return $Cmp_is_ge(cmp_new(_a_0, _b_0));
}

function $String_drop($0, $1) {
  for (;;) {
    {
      const _s_0 = $0;
      const _n_0 = $1;
      if (_s_0 === "") {
        return "";
      } else {
        const _h_0 = _s_0.slice(0, char_len(_s_0));
        const _t_0 = _s_0.slice(char_len(_s_0));
        if (_n_0 == 0) {
          return (_h_0 + _t_0);
        } else {
          const _p_0 = (_n_0 - 1);
          $0 = _t_0;
          $1 = _p_0;
          continue;
        }
      }
    }
  }
}

function $Nat_is_eq(_a_0, _b_0) {
  return $Cmp_is_eq(cmp_new(_a_0, _b_0));
}

function $Equal_cong(_e_0) {
  return null;
}

function $Equal_trans(_ab_0, _bc_0) {
  return _ab_0;
}

function $Char_to_u32(_c_0) {
  const _x_0 = char_code(_c_0);
  return _x_0;
}

function $String_take(_s_0, _n_0) {
  if (_s_0 === "") {
    return "";
  } else {
    const _h_0 = _s_0.slice(0, char_len(_s_0));
    const _t_0 = _s_0.slice(char_len(_s_0));
    if (_n_0 == 0) {
      return "";
    } else {
      const _p_0 = (_n_0 - 1);
      return (_h_0 + $$String_take(_t_0, _p_0));
    }
  }
}

function $String_reverse_go($0, $1) {
  for (;;) {
    {
      const _s_0 = $0;
      const _acc_0 = $1;
      if (_s_0 === "") {
        return _acc_0;
      } else {
        const _h_0 = _s_0.slice(0, char_len(_s_0));
        const _t_0 = _s_0.slice(char_len(_s_0));
        $0 = _t_0;
        $1 = (_h_0 + _acc_0);
        continue;
      }
    }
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

function $String_starts_with_go($0, $1, $2) {
  let $pc = 0;
  for (;;) switch ($pc) {
    case 0: {
      const _p_0 = $0;
      const _s_0 = $1;
      if (_p_0 === "") {
        return true;
      } else {
        const _y_0 = _p_0.slice(0, char_len(_p_0));
        const _yt_0 = _p_0.slice(char_len(_p_0));
        if (_s_0 === "") {
          return false;
        } else {
          const _x_0 = _s_0.slice(0, char_len(_s_0));
          const _xt_0 = _s_0.slice(char_len(_s_0));
          $0 = _yt_0;
          $1 = _xt_0;
          $2 = $$Char_is_eq(_x_0, _y_0);
          $pc = 1; continue;
        }
      }
    }
    case 1: {
      const _pt_0 = $0;
      const _t_0 = $1;
      const _same_0 = $2;
      if (!_same_0) {
        return false;
      } else {
        $0 = _pt_0;
        $1 = _t_0;
        $pc = 0; continue;
      }
    }
  }
}

function $String_trim_start_if($0, $1, $2) {
  let $pc = 1;
  for (;;) switch ($pc) {
    case 0: {
      const _s_0 = $0;
      if (_s_0 === "") {
        return "";
      } else {
        const _h_0 = _s_0.slice(0, char_len(_s_0));
        const _t_0 = _s_0.slice(char_len(_s_0));
        $0 = _t_0;
        $1 = _h_0;
        $2 = $$Char_is_space(_h_0);
        $pc = 1; continue;
      }
    }
    case 1: {
      const _t_0 = $0;
      const _h_0 = $1;
      const _space_0 = $2;
      if (!_space_0) {
        return (_h_0 + _t_0);
      } else {
        $0 = _t_0;
        $pc = 0; continue;
      }
    }
  }
}

function $Char_is_upper(_c_0) {
  const _x_0 = char_code(_c_0);
  return $Bool_and((_x_0 >= 65), (_x_0 <= 90));
}

function $Char_is_lower(_c_0) {
  const _x_0 = char_code(_c_0);
  return $Bool_and((_x_0 >= 97), (_x_0 <= 122));
}

function $String_join_go(_xs_0, _h_0, _sep_0) {
  if (_xs_0.$ === "Nil") {
    return _h_0;
  } else {
    const _h2_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    const _x_0 = $$String_join_go(_t_0, _h2_0, _sep_0);
    const _x_1 = (_sep_0 + _x_0);
    return (_h_0 + _x_1);
  }
}

function $Cmp_is_le(_c_0) {
  if (_c_0.$ === "GT") {
    return false;
  } else {
    return true;
  }
}

function $Cmp_is_ge(_c_0) {
  if (_c_0.$ === "LT") {
    return false;
  } else {
    return true;
  }
}

function $String_contains_if($0, $1, $2) {
  let $pc = 0;
  for (;;) switch ($pc) {
    case 0: {
      const _t_0 = $0;
      const _p_0 = $1;
      const _here_0 = $2;
      if (!_here_0) {
        $0 = _t_0;
        $1 = _p_0;
        $pc = 1; continue;
      } else {
        return true;
      }
    }
    case 1: {
      const _s_0 = $0;
      const _p_0 = $1;
      if (_s_0 === "") {
        return $String_is_empty(_p_0);
      } else {
        const _h_0 = _s_0.slice(0, char_len(_s_0));
        const _t_0 = _s_0.slice(char_len(_s_0));
        $0 = _t_0;
        $1 = _p_0;
        $2 = $$String_starts_with((_h_0 + _t_0), _p_0);
        $pc = 0; continue;
      }
    }
  }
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

function $String_starts_with_go_if($0, $1, $2) {
  let $pc = 1;
  for (;;) switch ($pc) {
    case 0: {
      const _p_0 = $0;
      const _s_0 = $1;
      if (_p_0 === "") {
        return true;
      } else {
        const _y_0 = _p_0.slice(0, char_len(_p_0));
        const _yt_0 = _p_0.slice(char_len(_p_0));
        if (_s_0 === "") {
          return false;
        } else {
          const _x_0 = _s_0.slice(0, char_len(_s_0));
          const _xt_0 = _s_0.slice(char_len(_s_0));
          $0 = _yt_0;
          $1 = _xt_0;
          $2 = $$Char_is_eq(_x_0, _y_0);
          $pc = 1; continue;
        }
      }
    }
    case 1: {
      const _pt_0 = $0;
      const _t_0 = $1;
      const _same_0 = $2;
      if (!_same_0) {
        return false;
      } else {
        $0 = _pt_0;
        $1 = _t_0;
        $pc = 0; continue;
      }
    }
  }
}

const $$Char_is_eq = $Char_is_eq;
const $$boundary_classify = $boundary_classify;
const $$boundary_step = $boundary_step;
const $$boundary_run = $boundary_run;
const $$boundary_suffix = $boundary_suffix;
const $$document_ending_text = $document_ending_text;
const $$document_encode = $document_encode;
const $$document_push = $document_push;
const $$String_reverse = $String_reverse;
const $$document_lines_end = $document_lines_end;
const $$document_head_newline = $document_head_newline;
const $$recognizer_ends_cr = $recognizer_ends_cr;
const $$recognizer_optional_space = $recognizer_optional_space;
const $$recognizer_indent = $recognizer_indent;
const $$Bool_pick = $Bool_pick;
const $$String_trim = $String_trim;
const $$String_trim_start = $String_trim_start;
const $$String_starts_with = $String_starts_with;
const $$Char_is_space = $Char_is_space;
const $$recognizer_ends_blank = $recognizer_ends_blank;
const $$Bool_not = $Bool_not;
const $$recognizer_starts_trimmed = $recognizer_starts_trimmed;
const $$Char_is_alpha = $Char_is_alpha;
const $$Char_is_digit = $Char_is_digit;
const $$recognizer_identifier_chars = $recognizer_identifier_chars;
const $$String_is_empty = $String_is_empty;
const $$recognizer_identifier_nonempty = $recognizer_identifier_nonempty;
const $$String_trim_end = $String_trim_end;
const $$recognizer_split = $recognizer_split;
const $$recognizer_is_marker = $recognizer_is_marker;
const $$List_reverse = $List_reverse;
const $$String_join = $String_join;
const $$recognizer_ends_trimmed = $recognizer_ends_trimmed;
const $$recognizer_display_valid = $recognizer_display_valid;
const $$List_length = $List_length;
const $$List_drop = $List_drop;
const $$List_head = $List_head;
const $$List_is_empty = $List_is_empty;
const $$Bool_and = $Bool_and;
const $$recognizer_tags_suffix = $recognizer_tags_suffix;
const $$String_eq = $String_eq;
const $$recognizer_header_after = $recognizer_header_after;
const $$recognizer_count_headers = $recognizer_count_headers;
const $$Nat_is_le = $Nat_is_le;
const $$recognizer_count_prefix = $recognizer_count_prefix;
const $$Nat_is_ge = $Nat_is_ge;
const $$String_drop = $String_drop;
const $$recognizer_comment_state = $recognizer_comment_state;
const $$recognizer_mode_comment = $recognizer_mode_comment;
const $$recognizer_plain_comment_mode = $recognizer_plain_comment_mode;
const $$recognizer_fence_start = $recognizer_fence_start;
const $$recognizer_ordered_list = $recognizer_ordered_list;
const $$recognizer_unquote = $recognizer_unquote;
const $$recognizer_list_start = $recognizer_list_start;
const $$recognizer_quoted_marker = $recognizer_quoted_marker;
const $$recognizer_quoted_header = $recognizer_quoted_header;
const $$Nat_is_eq = $Nat_is_eq;
const $$recognizer_remove_bom = $recognizer_remove_bom;
const $$recognizer_body = $recognizer_body;
const $$recognizer_anchor = $recognizer_anchor;
const $$recognizer_header = $recognizer_header;
const $$recognizer_unquote_style = $recognizer_unquote_style;
const $$recognizer_close_kind = $recognizer_close_kind;
const $$recognizer_clean = $recognizer_clean;
const $$recognizer_step = $recognizer_step;
const $$recognizer_run = $recognizer_run;
const $$document_decode = $document_decode;
const $$recognizer_part_raw = $recognizer_part_raw;
const $$recognizer_has_id = $recognizer_has_id;
const $$recognizer_seen_chain = $recognizer_seen_chain;
const $$recognizer_seen_meets = $recognizer_seen_meets;
const $$recognizer_seen_joins = $recognizer_seen_joins;
const $$recognizer_seen_add_go = $recognizer_seen_add_go;
const $$recognizer_seen_add = $recognizer_seen_add;
const $$recognizer_seen_has = $recognizer_seen_has;
const $$recognizer_errors = $recognizer_errors;
const $$recognizer_without_id = $recognizer_without_id;
const $$recognizer_scan = $recognizer_scan;
const $$recognizer_safe = $recognizer_safe;
const $$recognizer_duplicate_diagnostic = $recognizer_duplicate_diagnostic;
const $$recognizer_lookup = $recognizer_lookup;
const $$recognizer_replacement_part = $recognizer_replacement_part;
const $$recognizer_replace_id = $recognizer_replace_id;
const $$codec_quote_line = $codec_quote_line;
const $$codec_quote_lines = $codec_quote_lines;
const $$codec_unquote_line = $codec_unquote_line;
const $$codec_unquote_lines = $codec_unquote_lines;
const $$Equal_cong = $Equal_cong;
const $$evidence_word = $evidence_word;
const $$Equal_trans = $Equal_trans;
const $$evidence_string_parts = $evidence_string_parts;
const $$evidence_char = $evidence_char;
const $$Char_to_u32 = $Char_to_u32;
const $$video_header_whitespace = $video_header_whitespace;
const $$String_take = $String_take;
const $$video_header_dot_go = $video_header_dot_go;
const $$video_header_spaces = (a0,a1) => run_loop($video_header_spaces(a0,a1));
const $$String_ends_with = $String_ends_with;
const $$video_header_closing_checked = $video_header_closing_checked;
const $$video_header_prefer = $video_header_prefer;
const $$video_header_render = $video_header_render;
const $$evidence_string = (a0,a1) => run_loop($evidence_string(a0,a1));
const $$video_header_raw_parse = $video_header_raw_parse;
const $$video_header_recognize = $video_header_recognize;
const $$video_header_with_title = $video_header_with_title;
const $$video_header_with_time = $video_header_with_time;
const $$video_header_parse = $video_header_parse;
const $$video_block_header = $video_block_header;
const $$video_document_part_raw = $video_document_part_raw;
const $$video_document_identifier = $video_document_identifier;
const $$video_document_id_valid = $video_document_id_valid;
const $$video_document_shadow_parts = $video_document_shadow_parts;
const $$video_block_comment_line_valid = $video_block_comment_line_valid;
const $$video_document_candidate = $video_document_candidate;
const $$video_document_anchor = $video_document_anchor;
const $$video_block_decode = $video_block_decode;
const $$video_document_append_blank = $video_document_append_blank;
const $$video_document_lf_line = $video_document_lf_line;
const $$video_document_context_allows = $video_document_context_allows;
const $$video_document_step = $video_document_step;
const $$recognizer_finish = $recognizer_finish;
const $$video_document_run = $video_document_run;
const $$video_document_part_id = $video_document_part_id;
const $$video_document_same_id = $video_document_same_id;
const $$video_document_has_id = $video_document_has_id;
const $$video_document_duplicate = $video_document_duplicate;
const $$video_document_errors_pairwise = $video_document_errors_pairwise;
const $$video_document_errors = $video_document_errors;
const $$video_document_is_video = $video_document_is_video;
const $$video_document_has_video = $video_document_has_video;
const $$video_document_without = $video_document_without;
const $$video_document_scan = $video_document_scan;
const $$video_document_safe = $video_document_safe;
const $$video_document_get_parts = $video_document_get_parts;
const $$video_document_lookup = $video_document_lookup;
const $$boundary_normalize = $boundary_normalize;
const $$evidence_same = $evidence_same;
const $$video_document_delete = $video_document_delete;
const $$video_document_output = $video_document_output;
const $$allowed = $allowed;
const $$create = $create;
const $$String_order = $String_order;
const $$Char_is_upper = $Char_is_upper;
const $$Char_is_lower = $Char_is_lower;
const $$String_join_go = $String_join_go;export default {
  "boundary:space": run_lib((a0) => run_loop($boundary_space(a0)), 1),
  "boundary:newline": run_lib((a0) => run_loop($boundary_newline(a0)), 1),
  "boundary:classify": run_lib((a0) => run_loop($boundary_classify(str_in(a0))), 1),
  "boundary:step_kind": run_lib((a0,a1) => run_loop($boundary_step_kind(a0,a1)), 2),
  "boundary:step": run_lib((a0,a1) => run_loop($boundary_step(a0,str_in(a1))), 2),
  "boundary:run": run_lib((a0,a1) => run_loop($boundary_run(str_in(a0),a1)), 2),
  "boundary:suffix": run_lib((a0) => str_out(run_loop($boundary_suffix(a0))), 1),
  "boundary:normalize": run_lib((a0) => str_out(run_loop($boundary_normalize(str_in(a0)))), 1),
  "document:ending_text": run_lib((a0) => str_out(run_loop($document_ending_text(a0))), 1),
  "document:encode": run_lib((a0) => str_out(run_loop($document_encode(a0))), 1),
  "document:push": run_lib((a0,a1,a2) => run_loop($document_push(a0,str_in(a1),a2)), 3),
  "document:decode_go": run_lib((a0,a1) => run_loop($document_decode_go(str_in(a0),a1)), 2),
  "document:decode_exact": run_lib((a0) => run_loop($document_decode_exact(str_in(a0))), 1),
  "document:lines_end": run_lib((a0,a1) => run_loop($document_lines_end(str_in(a0),a1)), 2),
  "document:head_newline": run_lib((a0) => run_loop($document_head_newline(str_in(a0))), 1),
  "document:lines_go": run_lib((a0,a1,a2,a3) => run_loop($document_lines_go(str_in(a0),str_in(a1),a2,a3)), 4),
  "document:decode": run_lib((a0) => run_loop($document_decode(str_in(a0))), 1),
  "document:ends_nl": run_lib((a0,a1) => run_loop($document_ends_nl(str_in(a0),a1)), 2),
  "recognizer:clean_reverse": run_lib((a0) => str_out(run_loop($recognizer_clean_reverse(str_in(a0)))), 1),
  "recognizer:clean_exact": run_lib((a0) => str_out(run_loop($recognizer_clean_exact(str_in(a0)))), 1),
  "recognizer:ends_cr": run_lib((a0,a1) => run_loop($recognizer_ends_cr(str_in(a0),a1)), 2),
  "recognizer:clean_checked": run_lib((a0,a1) => str_out(run_loop($recognizer_clean_checked(str_in(a0),a1))), 2),
  "recognizer:clean": run_lib((a0) => str_out(run_loop($recognizer_clean(str_in(a0)))), 1),
  "recognizer:indent": run_lib((a0,a1) => str_out(run_loop($recognizer_indent(str_in(a0),nat_in(a1)))), 2),
  "recognizer:optional_space": run_lib((a0) => str_out(run_loop($recognizer_optional_space(str_in(a0)))), 1),
  "recognizer:unquote_prefix": run_lib((a0) => run_loop($recognizer_unquote_prefix(str_in(a0))), 1),
  "recognizer:unquote": run_lib((a0) => run_loop($recognizer_unquote(str_in(a0))), 1),
  "recognizer:unquote_style_prefix": run_lib((a0,a1) => run_loop($recognizer_unquote_style_prefix(str_in(a0),a1)), 2),
  "recognizer:unquote_style": run_lib((a0,a1) => run_loop($recognizer_unquote_style(str_in(a0),a1)), 2),
  "recognizer:is_marker_exact": run_lib((a0,a1) => run_loop($recognizer_is_marker_exact(str_in(a0),str_in(a1))), 2),
  "recognizer:is_marker_checked": run_lib((a0,a1,a2) => run_loop($recognizer_is_marker_checked(str_in(a0),str_in(a1),a2)), 3),
  "recognizer:is_marker": run_lib((a0,a1) => run_loop($recognizer_is_marker(str_in(a0),str_in(a1))), 2),
  "recognizer:starts_trimmed_exact": run_lib((a0,a1) => run_loop($recognizer_starts_trimmed_exact(str_in(a0),str_in(a1))), 2),
  "recognizer:ends_blank": run_lib((a0,a1) => run_loop($recognizer_ends_blank(str_in(a0),a1)), 2),
  "recognizer:starts_trimmed_tight": run_lib((a0,a1,a2) => run_loop($recognizer_starts_trimmed_tight(str_in(a0),str_in(a1),a2)), 3),
  "recognizer:starts_trimmed_checked": run_lib((a0,a1,a2) => run_loop($recognizer_starts_trimmed_checked(str_in(a0),str_in(a1),a2)), 3),
  "recognizer:starts_trimmed": run_lib((a0,a1) => run_loop($recognizer_starts_trimmed(str_in(a0),str_in(a1))), 2),
  "recognizer:quoted_marker": run_lib((a0,a1) => run_loop($recognizer_quoted_marker(a0,str_in(a1))), 2),
  "recognizer:header_text": run_lib((a0) => run_loop($recognizer_header_text(str_in(a0))), 1),
  "recognizer:header": run_lib((a0) => run_loop($recognizer_header(a0)), 1),
  "recognizer:quoted_header": run_lib((a0) => run_loop($recognizer_quoted_header(a0)), 1),
  "recognizer:identifier_chars": run_lib((a0) => run_loop($recognizer_identifier_chars(str_in(a0))), 1),
  "recognizer:identifier_nonempty": run_lib((a0) => run_loop($recognizer_identifier_nonempty(str_in(a0))), 1),
  "recognizer:checked_identifier": run_lib((a0,a1) => run_loop($recognizer_checked_identifier(str_in(a0),a1)), 2),
  "recognizer:anchor_text": run_lib((a0) => run_loop($recognizer_anchor_text(str_in(a0))), 1),
  "recognizer:anchor": run_lib((a0) => run_loop($recognizer_anchor(str_in(a0))), 1),
  "recognizer:split_prepend": run_lib((a0,a1) => run_loop($recognizer_split_prepend(str_in(a0),a1)), 2),
  "recognizer:split_choose": run_lib((a0,a1,a2,a3) => run_loop($recognizer_split_choose(str_in(a0),a1,a2,a3)), 4),
  "recognizer:split": run_lib((a0,a1,a2) => run_loop($recognizer_split(a0,str_in(a1),a2)), 3),
  "recognizer:tags_choose": run_lib((a0,a1,a2,a3) => run_loop($recognizer_tags_choose(a0,str_in(a1),a2,a3)), 4),
  "recognizer:tags_suffix": run_lib((a0) => run_loop($recognizer_tags_suffix(a0)), 1),
  "recognizer:ends_trimmed_exact": run_lib((a0,a1) => run_loop($recognizer_ends_trimmed_exact(str_in(a0),str_in(a1))), 2),
  "recognizer:ends_trimmed": run_lib((a0,a1) => run_loop($recognizer_ends_trimmed(str_in(a0),str_in(a1))), 2),
  "recognizer:display_valid": run_lib((a0) => run_loop($recognizer_display_valid(a0)), 1),
  "recognizer:assemble": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($recognizer_assemble(str_in(a0),a1,a2,a3,a4,a5)), 6),
  "recognizer:sections_link": run_lib((a0,a1,a2,a3,a4) => run_loop($recognizer_sections_link(str_in(a0),a1,a2,a3,a4)), 5),
  "recognizer:sections_comment": run_lib((a0,a1,a2,a3) => run_loop($recognizer_sections_comment(str_in(a0),a1,a2,a3)), 4),
  "recognizer:sections": run_lib((a0,a1) => run_loop($recognizer_sections(str_in(a0),a1)), 2),
  "recognizer:after_json_marker": run_lib((a0,a1,a2) => run_loop($recognizer_after_json_marker(str_in(a0),a1,a2)), 3),
  "recognizer:after_json": run_lib((a0,a1) => run_loop($recognizer_after_json(str_in(a0),a1)), 2),
  "recognizer:json_split": run_lib((a0) => run_loop($recognizer_json_split(a0)), 1),
  "recognizer:parse_body_checked": run_lib((a0,a1) => run_loop($recognizer_parse_body_checked(a0,a1)), 2),
  "recognizer:parse_body": run_lib((a0) => run_loop($recognizer_parse_body(a0)), 1),
  "recognizer:header_after": run_lib((a0,a1) => run_loop($recognizer_header_after(a0,str_in(a1))), 2),
  "recognizer:count_headers": run_lib((a0,a1,a2) => run_loop($recognizer_count_headers(a0,a1,nat_in(a2))), 3),
  "recognizer:body_guard": run_lib((a0,a1) => run_loop($recognizer_body_guard(a0,a1)), 2),
  "recognizer:body": run_lib((a0) => run_loop($recognizer_body(a0)), 1),
  "recognizer:count_prefix": run_lib((a0,a1,a2,a3) => run_loop($recognizer_count_prefix(str_in(a0),str_in(a1),nat_in(a2),a3)), 4),
  "recognizer:fence_start": run_lib((a0) => run_loop($recognizer_fence_start(str_in(a0))), 1),
  "recognizer:fence_close": run_lib((a0,a1,a2) => run_loop($recognizer_fence_close(str_in(a0),str_in(a1),nat_in(a2))), 3),
  "recognizer:comment_state": run_lib((a0,a1) => run_loop($recognizer_comment_state(str_in(a0),a1)), 2),
  "recognizer:mode_comment": run_lib((a0) => run_loop($recognizer_mode_comment(a0)), 1),
  "recognizer:emit": run_lib((a0,a1,a2,a3) => run_loop($recognizer_emit(str_in(a0),a1,a2,nat_in(a3))), 4),
  "recognizer:plain_comment_mode": run_lib((a0) => run_loop($recognizer_plain_comment_mode(str_in(a0))), 1),
  "recognizer:raw_context": run_lib((a0,a1,a2,a3,a4) => run_loop($recognizer_raw_context(str_in(a0),str_in(a1),a2,nat_in(a3),a4)), 5),
  "recognizer:quoted_context": run_lib((a0,a1,a2,a3,a4) => run_loop($recognizer_quoted_context(str_in(a0),str_in(a1),a2,nat_in(a3),a4)), 5),
  "recognizer:normal_quote": run_lib((a0,a1,a2,a3,a4) => run_loop($recognizer_normal_quote(str_in(a0),str_in(a1),a2,nat_in(a3),a4)), 5),
  "recognizer:ordered_list": run_lib((a0,a1,a2) => run_loop($recognizer_ordered_list(str_in(a0),nat_in(a1),a2)), 3),
  "recognizer:list_start": run_lib((a0) => run_loop($recognizer_list_start(str_in(a0))), 1),
  "recognizer:normal_list": run_lib((a0,a1,a2,a3,a4) => run_loop($recognizer_normal_list(str_in(a0),str_in(a1),a2,nat_in(a3),a4)), 5),
  "recognizer:normal_fence": run_lib((a0,a1,a2,a3,a4) => run_loop($recognizer_normal_fence(str_in(a0),str_in(a1),a2,nat_in(a3),a4)), 5),
  "recognizer:normal_open": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($recognizer_normal_open(str_in(a0),str_in(a1),a2,nat_in(a3),a4,a5)), 6),
  "recognizer:normal_frontmatter": run_lib((a0,a1,a2,a3,a4) => run_loop($recognizer_normal_frontmatter(str_in(a0),str_in(a1),a2,nat_in(a3),a4)), 5),
  "recognizer:remove_bom": run_lib((a0) => str_out(run_loop($recognizer_remove_bom(str_in(a0)))), 1),
  "recognizer:normal": run_lib((a0,a1,a2,a3) => run_loop($recognizer_normal(str_in(a0),str_in(a1),a2,nat_in(a3))), 4),
  "recognizer:opening_next": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($recognizer_opening_next(str_in(a0),str_in(a1),str_in(a2),nat_in(a3),a4,nat_in(a5),a6)), 7),
  "recognizer:candidate_fields": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($recognizer_candidate_fields(str_in(a0),str_in(a1),nat_in(a2),a3,nat_in(a4),a5)), 6),
  "recognizer:candidate_anchor": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($recognizer_candidate_anchor(str_in(a0),a1,nat_in(a2),a3,nat_in(a4),a5)), 6),
  "recognizer:candidate_line": run_lib((a0,a1,a2,a3,a4,a5,a6,a7,a8) => run_loop($recognizer_candidate_line(str_in(a0),str_in(a1),str_in(a2),a3,nat_in(a4),a5,a6,nat_in(a7),a8)), 9),
  "recognizer:fence_line": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($recognizer_fence_line(str_in(a0),str_in(a1),nat_in(a2),a3,a4,nat_in(a5),a6)), 7),
  "recognizer:quoted_fence_close": run_lib((a0,a1,a2) => run_loop($recognizer_quoted_fence_close(a0,str_in(a1),nat_in(a2))), 3),
  "recognizer:close_kind": run_lib((a0,a1,a2,a3) => run_loop($recognizer_close_kind(str_in(a0),str_in(a1),nat_in(a2),a3)), 4),
  "recognizer:context_line": run_lib((a0,a1,a2,a3,a4) => run_loop($recognizer_context_line(str_in(a0),a1,a2,nat_in(a3),a4)), 5),
  "recognizer:list_line": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($recognizer_list_line(str_in(a0),str_in(a1),a2,nat_in(a3),a4,a5,a6)), 7),
  "recognizer:after_annotation": run_lib((a0,a1,a2,a3,a4) => run_loop($recognizer_after_annotation(str_in(a0),str_in(a1),a2,nat_in(a3),a4)), 5),
  "recognizer:step": run_lib((a0,a1,a2,a3,a4) => run_loop($recognizer_step(a0,str_in(a1),str_in(a2),a3,nat_in(a4))), 5),
  "recognizer:run": run_lib((a0,a1) => run_loop($recognizer_run(a0,a1)), 2),
  "recognizer:finish": run_lib((a0) => run_loop($recognizer_finish(a0)), 1),
  "recognizer:scan_lines": run_lib((a0) => run_loop($recognizer_scan_lines(a0)), 1),
  "recognizer:scan": run_lib((a0) => run_loop($recognizer_scan(str_in(a0))), 1),
  "recognizer:part_raw": run_lib((a0) => str_out(run_loop($recognizer_part_raw(a0))), 1),
  "recognizer:render_go": run_lib((a0,a1) => str_out(run_loop($recognizer_render_go(a0,str_in(a1)))), 2),
  "recognizer:render": run_lib((a0) => str_out(run_loop($recognizer_render(a0))), 1),
  "recognizer:has_id_go": run_lib((a0,a1,a2) => run_loop($recognizer_has_id_go(a0,str_in(a1),a2)), 3),
  "recognizer:has_id": run_lib((a0,a1) => run_loop($recognizer_has_id(a0,str_in(a1))), 2),
  "recognizer:errors_go": run_lib((a0,a1) => run_loop($recognizer_errors_go(a0,a1)), 2),
  "recognizer:errors_pairwise": run_lib((a0) => run_loop($recognizer_errors_pairwise(a0)), 1),
  "recognizer:seen_chain": run_lib((a0) => run_loop($recognizer_seen_chain(str_in(a0))), 1),
  "recognizer:seen_meets": run_lib((a0,a1) => run_loop($recognizer_seen_meets(a0,str_in(a1))), 2),
  "recognizer:seen_joins": run_lib((a0,a1) => run_loop($recognizer_seen_joins(a0,str_in(a1))), 2),
  "recognizer:seen_has_go": run_lib((a0,a1,a2) => run_loop($recognizer_seen_has_go(a0,str_in(a1),a2)), 3),
  "recognizer:seen_has": run_lib((a0,a1) => run_loop($recognizer_seen_has(a0,str_in(a1))), 2),
  "recognizer:seen_add_go": run_lib((a0,a1,a2) => run_loop($recognizer_seen_add_go(a0,str_in(a1),a2)), 3),
  "recognizer:seen_add": run_lib((a0,a1) => run_loop($recognizer_seen_add(a0,str_in(a1))), 2),
  "recognizer:errors_seen": run_lib((a0,a1,a2) => run_loop($recognizer_errors_seen(a0,a1,a2)), 3),
  "recognizer:errors": run_lib((a0) => run_loop($recognizer_errors(a0)), 1),
  "recognizer:safe": run_lib((a0) => run_loop($recognizer_safe(a0)), 1),
  "recognizer:without_id_go": run_lib((a0,a1,a2) => str_out(run_loop($recognizer_without_id_go(a0,str_in(a1),str_in(a2)))), 3),
  "recognizer:without_id": run_lib((a0,a1) => str_out(run_loop($recognizer_without_id(a0,str_in(a1)))), 2),
  "recognizer:delete_good": run_lib((a0,a1) => run_loop($recognizer_delete_good(a0,str_in(a1))), 2),
  "recognizer:delete_checked": run_lib((a0,a1,a2,a3) => run_loop($recognizer_delete_checked(str_in(a0),str_in(a1),a2,a3)), 4),
  "recognizer:delete": run_lib((a0,a1) => run_loop($recognizer_delete(str_in(a0),str_in(a1))), 2),
  "recognizer:output": run_lib((a0) => str_out(run_loop($recognizer_output(a0))), 1),
  "recognizer:duplicate_diagnostic": run_lib((a0,a1,a2,a3) => run_loop($recognizer_duplicate_diagnostic(str_in(a0),nat_in(a1),a2,a3)), 4),
  "recognizer:diagnostics_go": run_lib((a0,a1) => run_loop($recognizer_diagnostics_go(a0,a1)), 2),
  "recognizer:diagnostics_pairwise": run_lib((a0) => run_loop($recognizer_diagnostics_pairwise(a0)), 1),
  "recognizer:diagnostics_seen": run_lib((a0,a1,a2) => run_loop($recognizer_diagnostics_seen(a0,a1,a2)), 3),
  "recognizer:diagnostics": run_lib((a0) => run_loop($recognizer_diagnostics(a0)), 1),
  "recognizer:lookup": run_lib((a0,a1) => run_loop($recognizer_lookup(a0,str_in(a1))), 2),
  "recognizer:replacement_part": run_lib((a0,a1,a2) => str_out(run_loop($recognizer_replacement_part(a0,str_in(a1),str_in(a2)))), 3),
  "recognizer:replace_id": run_lib((a0,a1,a2) => str_out(run_loop($recognizer_replace_id(a0,str_in(a1),str_in(a2)))), 3),
  "codec:quote_line": run_lib((a0) => str_out(run_loop($codec_quote_line(str_in(a0)))), 1),
  "codec:unquote_line": run_lib((a0) => run_loop($codec_unquote_line(str_in(a0))), 1),
  "codec:quote_lines": run_lib((a0) => run_loop($codec_quote_lines(a0)), 1),
  "codec:prepend_result": run_lib((a0,a1) => run_loop($codec_prepend_result(a0,a1)), 2),
  "codec:unquote_lines": run_lib((a0) => run_loop($codec_unquote_lines(a0)), 1),
  "evidence:word_tail": run_lib((a0,a1,a2,a3) => run_loop($evidence_word_tail(a0,a1,a2,a3)), 4),
  "evidence:word": run_lib((a0,a1,a2) => run_loop($evidence_word(nat_in(a0),a1,a2)), 3),
  "evidence:char_words": run_lib((a0,a1,a2) => run_loop($evidence_char_words(a0,a1,a2)), 3),
  "evidence:char": run_lib((a0,a1) => run_loop($evidence_char(str_in(a0),str_in(a1))), 2),
  "evidence:string_parts": run_lib((a0,a1) => run_loop($evidence_string_parts(a0,a1)), 2),
  "evidence:continue_string": run_lib((a0,a1,a2) => run_loop($evidence_continue_string(a0,a1,a2)), 3),
  "evidence:string_go": run_lib((a0,a1,a2) => run_loop($evidence_string_go(str_in(a0),str_in(a1),a2)), 3),
  "evidence:string": run_lib((a0,a1) => run_loop($evidence_string(str_in(a0),str_in(a1))), 2),
  "evidence:same_checked": run_lib((a0,a1) => run_loop($evidence_same_checked(a0,a1)), 2),
  "evidence:same": run_lib((a0,a1) => run_loop($evidence_same(str_in(a0),str_in(a1))), 2),
  "video_header:render": run_lib((a0) => str_out(run_loop($video_header_render(a0))), 1),
  "video_header:whitespace": run_lib((a0) => run_loop($video_header_whitespace(str_in(a0))), 1),
  "video_header:count_choose": run_lib((a0,a1,a2) => run_loop($video_header_count_choose(nat_in(a0),a1,a2)), 3),
  "video_header:spaces": run_lib((a0,a1) => run_loop($video_header_spaces(str_in(a0),nat_in(a1))), 2),
  "video_header:dot_go": run_lib((a0,a1) => run_loop($video_header_dot_go(str_in(a0),a1)), 2),
  "video_header:finish_fields": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($video_header_finish_fields(str_in(a0),str_in(a1),str_in(a2),str_in(a3),str_in(a4),a5)), 6),
  "video_header:time_value": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($video_header_time_value(str_in(a0),str_in(a1),str_in(a2),str_in(a3),str_in(a4),nat_in(a5))), 6),
  "video_header:time_closed": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($video_header_time_closed(str_in(a0),str_in(a1),str_in(a2),str_in(a3),str_in(a4),a5)), 6),
  "video_header:time_parse": run_lib((a0,a1,a2,a3) => run_loop($video_header_time_parse(str_in(a0),str_in(a1),str_in(a2),str_in(a3))), 4),
  "video_header:marker_checked": run_lib((a0,a1,a2,a3,a4) => run_loop($video_header_marker_checked(str_in(a0),str_in(a1),str_in(a2),str_in(a3),a4)), 5),
  "video_header:closing_checked": run_lib((a0,a1,a2,a3) => run_loop($video_header_closing_checked(str_in(a0),str_in(a1),str_in(a2),a3)), 4),
  "video_header:prefer": run_lib((a0,a1) => run_loop($video_header_prefer(a0,a1)), 2),
  "video_header:search": run_lib((a0,a1,a2,a3) => run_loop($video_header_search(str_in(a0),str_in(a1),str_in(a2),a3)), 4),
  "video_header:opening_checked": run_lib((a0,a1,a2) => run_loop($video_header_opening_checked(str_in(a0),str_in(a1),a2)), 3),
  "video_header:raw_parse": run_lib((a0) => run_loop($video_header_raw_parse(str_in(a0))), 1),
  "video_header:certify": run_lib((a0,a1) => run_loop($video_header_certify(a0,a1)), 2),
  "video_header:checked": run_lib((a0,a1) => run_loop($video_header_checked(str_in(a0),a1)), 2),
  "video_header:recognize": run_lib((a0) => run_loop($video_header_recognize(str_in(a0))), 1),
  "video_header:projected": run_lib((a0) => run_loop($video_header_projected(a0)), 1),
  "video_header:parse": run_lib((a0) => run_loop($video_header_parse(str_in(a0))), 1),
  "video_header:with_title": run_lib((a0,a1) => run_loop($video_header_with_title(a0,str_in(a1))), 2),
  "video_header:with_time": run_lib((a0,a1) => run_loop($video_header_with_time(a0,str_in(a1))), 2),
  "video_header:rewritten": run_lib((a0,a1,a2) => run_loop($video_header_rewritten(a0,str_in(a1),str_in(a2))), 3),
  "video_header:rewrite": run_lib((a0,a1,a2) => run_loop($video_header_rewrite(str_in(a0),str_in(a1),str_in(a2))), 3),
  "video_header:get_title": run_lib((a0) => str_out(run_loop($video_header_get_title(a0))), 1),
  "video_header:get_time": run_lib((a0) => str_out(run_loop($video_header_get_time(a0))), 1),
  "video_header:layout": run_lib((a0) => run_loop($video_header_layout(a0)), 1),
  "video_header:reemitted": run_lib((a0,a1) => str_out(run_loop($video_header_reemitted(str_in(a0),a1))), 2),
  "video_block:header": run_lib((a0) => str_out(run_loop($video_block_header(a0))), 1),
  "video_block:encode": run_lib((a0) => run_loop($video_block_encode(a0)), 1),
  "video_block:from_header": run_lib((a0,a1) => run_loop($video_block_from_header(a0,a1)), 2),
  "video_block:unquoted": run_lib((a0) => run_loop($video_block_unquoted(a0)), 1),
  "video_block:decoded": run_lib((a0) => run_loop($video_block_decoded(a0)), 1),
  "video_block:decode": run_lib((a0) => run_loop($video_block_decode(a0)), 1),
  "video_block:get_title": run_lib((a0) => str_out(run_loop($video_block_get_title(a0))), 1),
  "video_block:get_time": run_lib((a0) => str_out(run_loop($video_block_get_time(a0))), 1),
  "video_block:get_comment": run_lib((a0) => run_loop($video_block_get_comment(a0)), 1),
  "video_block:with_comment": run_lib((a0,a1) => run_loop($video_block_with_comment(a0,a1)), 2),
  "video_block:with_title": run_lib((a0,a1) => run_loop($video_block_with_title(a0,str_in(a1))), 2),
  "video_block:comment_line_valid": run_lib((a0) => run_loop($video_block_comment_line_valid(str_in(a0))), 1),
  "video_document:part_raw": run_lib((a0) => str_out(run_loop($video_document_part_raw(a0))), 1),
  "video_document:render_go": run_lib((a0,a1) => str_out(run_loop($video_document_render_go(a0,str_in(a1)))), 2),
  "video_document:render": run_lib((a0) => str_out(run_loop($video_document_render(a0))), 1),
  "video_document:identifier": run_lib((a0) => run_loop($video_document_identifier(str_in(a0))), 1),
  "video_document:id_valid": run_lib((a0) => run_loop($video_document_id_valid(str_in(a0))), 1),
  "video_document:anchor": run_lib((a0) => run_loop($video_document_anchor(str_in(a0))), 1),
  "video_document:candidate": run_lib((a0) => run_loop($video_document_candidate(str_in(a0))), 1),
  "video_document:lf_line": run_lib((a0,a1) => run_loop($video_document_lf_line(str_in(a0),a1)), 2),
  "video_document:context_allows": run_lib((a0) => run_loop($video_document_context_allows(a0)), 1),
  "video_document:shadow_parts": run_lib((a0,a1) => run_loop($video_document_shadow_parts(a0,a1)), 2),
  "video_document:shadow_result": run_lib((a0,a1,a2) => run_loop($video_document_shadow_result(str_in(a0),a1,a2)), 3),
  "video_document:shadow": run_lib((a0,a1,a2,a3,a4) => run_loop($video_document_shadow(str_in(a0),str_in(a1),a2,nat_in(a3),a4)), 5),
  "video_document:start_leading": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($video_document_start_leading(str_in(a0),str_in(a1),a2,nat_in(a3),a4,str_in(a5),a6)), 7),
  "video_document:start_body": run_lib((a0,a1,a2,a3,a4) => run_loop($video_document_start_body(str_in(a0),str_in(a1),a2,nat_in(a3),a4)), 5),
  "video_document:watch": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($video_document_watch(str_in(a0),str_in(a1),a2,nat_in(a3),a4,a5,a6)), 7),
  "video_document:close_body": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($video_document_close_body(str_in(a0),a1,nat_in(a2),nat_in(a3),a4,a5,a6)), 7),
  "video_document:read_line": run_lib((a0,a1,a2,a3,a4,a5,a6,a7,a8,a9) => run_loop($video_document_read_line(str_in(a0),str_in(a1),str_in(a2),a3,nat_in(a4),a5,a6,nat_in(a7),a8,a9)), 10),
  "video_document:append_blank": run_lib((a0,a1) => run_loop($video_document_append_blank(a0,str_in(a1))), 2),
  "video_document:after": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($video_document_after(str_in(a0),str_in(a1),a2,nat_in(a3),a4,a5)), 6),
  "video_document:pending": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($video_document_pending(str_in(a0),str_in(a1),str_in(a2),a3,nat_in(a4),a5,a6)), 7),
  "video_document:step": run_lib((a0,a1,a2,a3) => run_loop($video_document_step(str_in(a0),str_in(a1),a2,a3)), 4),
  "video_document:run": run_lib((a0,a1) => run_loop($video_document_run(a0,a1)), 2),
  "video_document:finish_context": run_lib((a0,a1) => run_loop($video_document_finish_context(a0,a1)), 2),
  "video_document:finish": run_lib((a0) => run_loop($video_document_finish(a0)), 1),
  "video_document:scan": run_lib((a0) => run_loop($video_document_scan(str_in(a0))), 1),
  "video_document:part_id": run_lib((a0) => run_loop($video_document_part_id(a0)), 1),
  "video_document:same_id": run_lib((a0,a1) => run_loop($video_document_same_id(a0,str_in(a1))), 2),
  "video_document:has_id": run_lib((a0,a1) => run_loop($video_document_has_id(a0,str_in(a1))), 2),
  "video_document:duplicate": run_lib((a0,a1) => run_loop($video_document_duplicate(a0,a1)), 2),
  "video_document:errors_pairwise": run_lib((a0) => run_loop($video_document_errors_pairwise(a0)), 1),
  "video_document:errors_seen": run_lib((a0,a1,a2) => run_loop($video_document_errors_seen(a0,a1,a2)), 3),
  "video_document:errors": run_lib((a0) => run_loop($video_document_errors(a0)), 1),
  "video_document:safe": run_lib((a0) => run_loop($video_document_safe(a0)), 1),
  "video_document:is_video": run_lib((a0,a1) => run_loop($video_document_is_video(a0,str_in(a1))), 2),
  "video_document:without": run_lib((a0,a1,a2) => str_out(run_loop($video_document_without(a0,str_in(a1),str_in(a2)))), 3),
  "video_document:get_parts": run_lib((a0) => run_loop($video_document_get_parts(a0)), 1),
  "video_document:has_video": run_lib((a0,a1) => run_loop($video_document_has_video(a0,str_in(a1))), 2),
  "video_document:delete_good": run_lib((a0,a1) => run_loop($video_document_delete_good(a0,str_in(a1))), 2),
  "video_document:delete_checked": run_lib((a0,a1,a2,a3) => run_loop($video_document_delete_checked(str_in(a0),str_in(a1),a2,a3)), 4),
  "video_document:delete": run_lib((a0,a1) => run_loop($video_document_delete(str_in(a0),str_in(a1))), 2),
  "video_document:output": run_lib((a0) => str_out(run_loop($video_document_output(a0))), 1),
  "video_document:lookup": run_lib((a0,a1) => run_loop($video_document_lookup(a0,str_in(a1))), 2),
  "video_document:replace_go": run_lib((a0,a1,a2,a3) => str_out(run_loop($video_document_replace_go(a0,str_in(a1),str_in(a2),str_in(a3)))), 4),
  "video_document:masked": run_lib((a0,a1) => str_out(run_loop($video_document_masked(str_in(a0),str_in(a1)))), 2),
  "certify_stable": run_lib((a0,a1,a2,a3,a4) => run_loop($certify_stable(str_in(a0),str_in(a1),str_in(a2),a3,a4)), 5),
  "certify": run_lib((a0,a1,a2,a3) => run_loop($certify(str_in(a0),str_in(a1),str_in(a2),a3)), 4),
  "check_candidate": run_lib((a0,a1,a2,a3) => run_loop($check_candidate(str_in(a0),str_in(a1),str_in(a2),a3)), 4),
  "create_allowed": run_lib((a0,a1,a2,a3) => run_loop($create_allowed(str_in(a0),str_in(a1),str_in(a2),a3)), 4),
  "allowed": run_lib((a0,a1) => run_loop($allowed(str_in(a0),a1)), 2),
  "create": run_lib((a0,a1,a2) => run_loop($create(str_in(a0),str_in(a1),str_in(a2))), 3),
  "succeeded": run_lib((a0) => run_loop($succeeded(a0)), 1),
  "cycle_result": run_lib((a0,a1,a2) => str_out(run_loop($cycle_result(str_in(a0),str_in(a1),a2))), 3),
  "cycle": run_lib((a0,a1,a2) => str_out(run_loop($cycle(str_in(a0),str_in(a1),str_in(a2)))), 3),
  "result_source": run_lib((a0,a1,a2) => str_out(run_loop($result_source(str_in(a0),str_in(a1),a2))), 3),
};
