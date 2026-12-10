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

function $clean_reverse(_text_0) {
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

function $clean_exact(_text_0) {
  return $clean_reverse($$String_reverse(_text_0));
}

function $ends_cr($0, $1) {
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

function $clean_checked(_text_0, _cr_0) {
  if (!_cr_0) {
    return _text_0;
  } else {
    return $clean_exact(_text_0);
  }
}

function $clean(_text_0) {
  return $clean_checked(_text_0, $$ends_cr(_text_0, false));
}

function $indent($0, $1) {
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

function $optional_space(_text_0) {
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

function $unquote_prefix(_text_0) {
  if (_text_0 !== "") {
    const _t_0 = _text_0.slice(0, char_len(_text_0));
    const _t_1 = char_code(_t_0);
    if (_t_1 == 62) {
      const _rest_0 = _text_0.slice(char_len(_text_0));
      return {$: "Some", "value": $$optional_space(_rest_0)};
    } else {
      return {$: "None"};
    }
  } else {
    return {$: "None"};
  }
}

function $unquote(_text_0) {
  return $unquote_prefix($$indent(_text_0, 3));
}

function $unquote_style_prefix(_text_0, _formatted_0) {
  if (_text_0 !== "") {
    const _t_0 = _text_0.slice(0, char_len(_text_0));
    const _t_1 = char_code(_t_0);
    if (_t_1 == 62) {
      const _rest_0 = _text_0.slice(char_len(_text_0));
      return {$: "Some", "value": $$Bool_pick(_formatted_0, $$optional_space(_rest_0), _rest_0)};
    } else {
      return {$: "None"};
    }
  } else {
    return {$: "None"};
  }
}

function $unquote_style(_text_0, _formatted_0) {
  return $unquote_style_prefix($$indent(_text_0, 3), _formatted_0);
}

function $is_marker_exact(_text_0, _marker_0) {
  return $String_eq($$String_trim(_text_0), _marker_0);
}

function $is_marker_checked(_text_0, _marker_0, _possible_0) {
  if (!_possible_0) {
    return false;
  } else {
    return $is_marker_exact(_text_0, _marker_0);
  }
}

function $is_marker(_text_0, _marker_0) {
  return $is_marker_checked(_text_0, _marker_0, $$String_starts_with($$String_trim_start(_text_0), _marker_0));
}

function $starts_trimmed_exact(_text_0, _prefix_0) {
  return $String_starts_with($$String_trim(_text_0), _prefix_0);
}

function $ends_blank($0, $1) {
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

function $starts_trimmed_tight(_text_0, _prefix_0, _tight_0) {
  if (!_tight_0) {
    return $starts_trimmed_exact(_text_0, _prefix_0);
  } else {
    return true;
  }
}

function $starts_trimmed_checked(_text_0, _prefix_0, _possible_0) {
  if (!_possible_0) {
    return false;
  } else {
    return $starts_trimmed_tight(_text_0, _prefix_0, $$Bool_not($$ends_blank(_prefix_0, false)));
  }
}

function $starts_trimmed(_text_0, _prefix_0) {
  return $starts_trimmed_checked(_text_0, _prefix_0, $$String_starts_with($$String_trim_start(_text_0), _prefix_0));
}

function $quoted_marker(_text_0, _marker_0) {
  if (_text_0.$ === "None") {
    return false;
  } else {
    const _x_0 = _text_0["value"];
    return $is_marker(_x_0, _marker_0);
  }
}

function $header_text(_text_0) {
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

function $header(_text_0) {
  if (_text_0.$ === "None") {
    return false;
  } else {
    const _q_0 = _text_0["value"];
    return $header_text($$String_trim(_q_0));
  }
}

function $quoted_header(_text_0) {
  if (_text_0.$ === "None") {
    return false;
  } else {
    const _q_0 = _text_0["value"];
    const _x_0 = $$starts_trimmed(_q_0, "```annotation-json");
    const _x_1 = $$starts_trimmed(_q_0, "``` annotation-json");
    return (_x_0 || _x_1);
  }
}

function $identifier_chars(_text_0) {
  if (_text_0 === "") {
    return true;
  } else {
    const _h_0 = _text_0.slice(0, char_len(_text_0));
    const _t_0 = _text_0.slice(char_len(_text_0));
    const _x_0 = $$Char_is_digit(_h_0);
    const _x_1 = $$Char_is_eq(_h_0, "-");
    const _x_2 = $$Char_is_alpha(_h_0);
    const _x_3 = (_x_0 || _x_1);
    return $Bool_and((_x_2 || _x_3), $$identifier_chars(_t_0));
  }
}

function $identifier_nonempty(_text_0) {
  return $Bool_and($$Bool_not($$String_is_empty(_text_0)), $$identifier_chars(_text_0));
}

function $checked_identifier(_text_0, _valid_0) {
  if (_valid_0) {
    return {$: "Some", "value": _text_0};
  } else {
    return {$: "None"};
  }
}

function $anchor_text(_text_0) {
  if (_text_0 !== "") {
    const _t_0 = _text_0.slice(0, char_len(_text_0));
    const _t_1 = char_code(_t_0);
    if (_t_1 == 94) {
      const _id_0 = _text_0.slice(char_len(_text_0));
      return $checked_identifier(_id_0, $$identifier_nonempty(_id_0));
    } else {
      return {$: "None"};
    }
  } else {
    return {$: "None"};
  }
}

function $anchor(_text_0) {
  return $anchor_text($$String_trim_end($$indent(_text_0, 3)));
}

function $split_prepend(_head_0, _result_0) {
  if (_result_0.$ === "Absent") {
    return {$: "Absent"};
  } else {
    const _before_0 = _result_0["before"];
    const _after_0 = _result_0["after"];
    return {$: "Found", "before": {$: "Con", "head": _head_0, "tail": _before_0}, "after": _after_0};
  }
}

function $split_choose(_head_0, _tail_0, _result_0, _here_0) {
  if (_here_0) {
    return {$: "Found", "before": {$: "Nil"}, "after": _tail_0};
  } else {
    return $split_prepend(_head_0, _result_0);
  }
}

function $split(_lines_0, _marker_0, _prefix_0) {
  if (_lines_0.$ === "Nil") {
    return {$: "Absent"};
  } else {
    const _h_0 = _lines_0["head"];
    const _t_0 = _lines_0["tail"];
    return $split_choose(_h_0, _t_0, $$split(_t_0, _marker_0, _prefix_0), $$Bool_pick(_prefix_0, $$starts_trimmed(_h_0, _marker_0), $$is_marker(_h_0, _marker_0)));
  }
}

function $tags_choose(_reversed_0, _tags_0, _rest_0, _found_0) {
  if (_found_0) {
    return {$: "Tuple", "fst": $$List_reverse(_rest_0), "snd": {$: "Some", "value": _tags_0}};
  } else {
    return {$: "Tuple", "fst": $$List_reverse(_reversed_0), "snd": {$: "None"}};
  }
}

function $tags_suffix(_reversed_0) {
  if (_reversed_0.$ === "Con") {
    const _tags_0 = _reversed_0["head"];
    const _t_0 = _reversed_0["tail"];
    if (_t_0.$ === "Con") {
      const _marker_0 = _t_0["head"];
      const _rest_0 = _t_0["tail"];
      return $tags_choose({$: "Con", "head": _tags_0, "tail": {$: "Con", "head": _marker_0, "tail": _rest_0}}, _tags_0, _rest_0, $$is_marker(_marker_0, "%%TAGS%%"));
    } else {
      return {$: "Tuple", "fst": $$List_reverse({$: "Con", "head": _tags_0, "tail": _t_0}), "snd": {$: "None"}};
    }
  } else {
    return {$: "Tuple", "fst": $$List_reverse(_reversed_0), "snd": {$: "None"}};
  }
}

function $ends_trimmed_exact(_text_0, _suffix_0) {
  return $String_ends_with($$String_trim(_text_0), _suffix_0);
}

function $ends_trimmed(_text_0, _suffix_0) {
  return $String_starts_with($$String_trim_start($$String_reverse($$String_trim_start(_text_0))), $$String_reverse(_suffix_0));
}

function $display_valid(_lines_0) {
  if (_lines_0.$ === "Nil") {
    return true;
  } else {
    const _h_0 = _lines_0["head"];
    const _t_0 = _lines_0["tail"];
    return $Bool_and($$starts_trimmed(_h_0, "*"), $$ends_trimmed($$String_join({$: "Con", "head": _h_0, "tail": _t_0}, "\n"), "*"));
  }
}

function $assemble(_json_0, _display_0, _link_0, _comment_0, _tags_0, _valid_0) {
  if (_valid_0) {
    return {$: "Some", "value": {$: "Legacy", "json": _json_0, "display": _display_0, "link": _link_0, "comment": _comment_0, "tags": _tags_0}};
  } else {
    return {$: "None"};
  }
}

function $sections_link(_json_0, _pre_0, _comment_0, _tags_0, _found_0) {
  if (_found_0.$ === "Absent") {
    return $assemble(_json_0, _pre_0, {$: "None"}, _comment_0, _tags_0, $$display_valid(_pre_0));
  } else {
    const _display_0 = _found_0["before"];
    const _after_0 = _found_0["after"];
    return $assemble(_json_0, _display_0, $$List_head($$List_drop(_pre_0, $$List_length(_display_0))), _comment_0, _tags_0, $$Bool_and($$display_valid(_display_0), $$List_is_empty(_after_0)));
  }
}

function $sections_comment(_json_0, _lines_0, _tags_0, _found_0) {
  if (_found_0.$ === "Absent") {
    return $sections_link(_json_0, _lines_0, {$: "None"}, _tags_0, $$split(_lines_0, "%%LINK%%", true));
  } else {
    const _pre_0 = _found_0["before"];
    const _comment_0 = _found_0["after"];
    return $sections_link(_json_0, _pre_0, {$: "Some", "value": _comment_0}, _tags_0, $$split(_pre_0, "%%LINK%%", true));
  }
}

function $sections(_json_0, _tail_0) {
  const _lines_0 = _tail_0["fst"];
  const _tags_0 = _tail_0["snd"];
  return $sections_comment(_json_0, _lines_0, _tags_0, $$split(_lines_0, "%%COMMENT%%", false));
}

function $after_json_marker(_json_0, _rest_0, _valid_0) {
  if (_valid_0) {
    return $sections(_json_0, $$tags_suffix($$List_reverse(_rest_0)));
  } else {
    return {$: "None"};
  }
}

function $after_json(_json_0, _lines_0) {
  if (_lines_0.$ === "Con") {
    const _head_0 = _lines_0["head"];
    const _rest_0 = _lines_0["tail"];
    return $after_json_marker(_json_0, _rest_0, $$is_marker(_head_0, "%%"));
  } else {
    return {$: "None"};
  }
}

function $json_split(_result_0) {
  if (_result_0.$ === "Absent") {
    return {$: "None"};
  } else {
    const _json_0 = _result_0["before"];
    const _rest_0 = _result_0["after"];
    return $after_json($$String_join(_json_0, "\n"), _rest_0);
  }
}

function $parse_body_checked(_rest_0, _valid_0) {
  if (_valid_0) {
    return $json_split($$split(_rest_0, "```", false));
  } else {
    return {$: "None"};
  }
}

function $parse_body(_lines_0) {
  if (_lines_0.$ === "Con") {
    const _opening_0 = _lines_0["head"];
    const _t_0 = _lines_0["tail"];
    if (_t_0.$ === "Con") {
      const _header_line_0 = _t_0["head"];
      const _rest_0 = _t_0["tail"];
      return $parse_body_checked(_rest_0, $$Bool_and($$String_eq(_opening_0, "%%"), $$String_eq(_header_line_0, "```annotation-json")));
    } else {
      return {$: "None"};
    }
  } else {
    return {$: "None"};
  }
}

function $header_after(_previous_0, _text_0) {
  if (!_previous_0) {
    return false;
  } else {
    return $header_text($$String_trim(_text_0));
  }
}

function $count_headers($0, $1, $2) {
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
        $1 = $$is_marker(_h_0, "%%");
        $2 = $$Bool_pick($$header_after(_previous_0, _h_0), nat_chk(_count_0 + 1), _count_0);
        continue;
      }
    }
  }
}

function $body_guard(_lines_0, _unambiguous_0) {
  if (_unambiguous_0) {
    return $parse_body(_lines_0);
  } else {
    return {$: "None"};
  }
}

function $body(_lines_0) {
  return $body_guard(_lines_0, $$Nat_is_le($$count_headers(_lines_0, false, 0), 1));
}

function $count_prefix($0, $1, $2, $3) {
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

function $fence_start(_text_0) {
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
              return {$: "Some", "value": {$: "Fence", "char": "`", "size": $$count_prefix(_rest_0, "`", 3, true), "quoted": false}};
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
              return {$: "Some", "value": {$: "Fence", "char": "~", "size": $$count_prefix(_rest_2, "~", 3, true), "quoted": false}};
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

function $fence_close(_text_0, _char_0, _size_0) {
  const _count_0 = $$count_prefix(_text_0, _char_0, 0, true);
  return $Bool_and($$Nat_is_ge(_count_0, _size_0), $$String_is_empty($$String_trim($$String_drop(_text_0, _count_0))));
}

function $comment_state($0, $1) {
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

function $mode_comment(_mode_0) {
  if (_mode_0) {
    return {$: "HtmlComment"};
  } else {
    return {$: "Neutral"};
  }
}

function $emit(_raw_0, _mode_0, _reversed_0, _line_0) {
  return {$: "ScanState", "mode": _mode_0, "reversed": {$: "Con", "head": {$: "RawPart", "raw": _raw_0}, "tail": _reversed_0}, "line": nat_chk(_line_0 + 1)};
}

function $plain_comment_mode(_text_0) {
  return $Bool_pick($$is_marker(_text_0, "%%"), {$: "ObsidianComment"}, $$mode_comment($$comment_state(_text_0, false)));
}

function $raw_context(_raw_0, _text_0, _reversed_0, _line_0, _unsupported_0) {
  if (_unsupported_0) {
    return {$: "ScanState", "mode": {$: "OpaqueHtml"}, "reversed": {$: "Con", "head": {$: "CandidateError", "raw": _raw_0, "message": "unsupported raw HTML context", "line": _line_0}, "tail": _reversed_0}, "line": nat_chk(_line_0 + 1)};
  } else {
    return $emit(_raw_0, $$plain_comment_mode(_text_0), _reversed_0, _line_0);
  }
}

function $quoted_context(_raw_0, _text_0, _reversed_0, _line_0, _fence_0) {
  if (_fence_0.$ === "Some") {
    const _t_0 = _fence_0["value"];
    if (_t_0.$ === "Fence") {
      const _char_0 = _t_0["char"];
      const _size_0 = _t_0["size"];
      return $emit(_raw_0, {$: "Fence", "char": _char_0, "size": _size_0, "quoted": true}, _reversed_0, _line_0);
    } else {
      return $raw_context(_raw_0, _text_0, _reversed_0, _line_0, $$Bool_and($$starts_trimmed(_text_0, "<"), $$Bool_not($$starts_trimmed(_text_0, "<!--"))));
    }
  } else {
    return $raw_context(_raw_0, _text_0, _reversed_0, _line_0, $$Bool_and($$starts_trimmed(_text_0, "<"), $$Bool_not($$starts_trimmed(_text_0, "<!--"))));
  }
}

function $normal_quote(_raw_0, _text_0, _reversed_0, _line_0, _quoted_0) {
  if (_quoted_0.$ === "None") {
    return $raw_context(_raw_0, _text_0, _reversed_0, _line_0, $$Bool_and($$starts_trimmed(_text_0, "<"), $$Bool_not($$starts_trimmed(_text_0, "<!--"))));
  } else {
    const _q_0 = _quoted_0["value"];
    return $quoted_context(_raw_0, _q_0, _reversed_0, _line_0, $$fence_start(_q_0));
  }
}

function $ordered_list(_text_0, _fuel_0, _seen_0) {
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
      const _x_3 = $$Bool_and($$Char_is_digit(_h_0), $$ordered_list(_rest_0, _p_0, true));
      return (_x_2 || _x_3);
    }
  } else {
    return false;
  }
}

function $list_start(_text_0) {
  const _x_0 = $$String_starts_with(_text_0, "+ ");
  const _x_1 = $$String_starts_with(_text_0, "* ");
  const _x_2 = $$String_starts_with(_text_0, "- ");
  const _x_3 = (_x_0 || _x_1);
  const _x_4 = $$ordered_list(_text_0, 10, false);
  const _x_5 = (_x_2 || _x_3);
  return (_x_4 || _x_5);
}

function $normal_list(_raw_0, _text_0, _reversed_0, _line_0, _listed_0) {
  if (_listed_0) {
    return $emit(_raw_0, {$: "ListBody"}, _reversed_0, _line_0);
  } else {
    return $normal_quote(_raw_0, _text_0, _reversed_0, _line_0, $$unquote(_text_0));
  }
}

function $normal_fence(_raw_0, _text_0, _reversed_0, _line_0, _fence_0) {
  if (_fence_0.$ === "Some") {
    const _mode_0 = _fence_0["value"];
    return $emit(_raw_0, _mode_0, _reversed_0, _line_0);
  } else {
    return $normal_list(_raw_0, _text_0, _reversed_0, _line_0, $$list_start($$indent(_text_0, 3)));
  }
}

function $normal_open(_raw_0, _text_0, _reversed_0, _line_0, _opening_0, _orphan_0) {
  if (_opening_0) {
    return {$: "ScanState", "mode": {$: "Opening", "raw": _raw_0, "line": _line_0}, "reversed": _reversed_0, "line": nat_chk(_line_0 + 1)};
  } else {
    if (_orphan_0) {
      return {$: "ScanState", "mode": {$: "Neutral"}, "reversed": {$: "Con", "head": {$: "CandidateError", "raw": _raw_0, "message": "annotation fence without opening marker", "line": _line_0}, "tail": _reversed_0}, "line": nat_chk(_line_0 + 1)};
    } else {
      return $normal_fence(_raw_0, _text_0, _reversed_0, _line_0, $$fence_start($$indent(_text_0, 3)));
    }
  }
}

function $normal_frontmatter(_raw_0, _text_0, _reversed_0, _line_0, _front_0) {
  if (_front_0) {
    return $emit(_raw_0, {$: "Frontmatter"}, _reversed_0, _line_0);
  } else {
    return $normal_open(_raw_0, _text_0, _reversed_0, _line_0, $$quoted_marker($$unquote(_text_0), "%%"), $$quoted_header($$unquote(_text_0)));
  }
}

function $remove_bom(_text_0) {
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

function $normal(_raw_0, _text_0, _reversed_0, _line_0) {
  return $normal_frontmatter(_raw_0, $$Bool_pick($$Nat_is_eq(_line_0, 0), $$remove_bom(_text_0), _text_0), _reversed_0, _line_0, $$Bool_and($$Nat_is_eq(_line_0, 0), $$is_marker($$remove_bom(_text_0), "---")));
}

function $opening_next(_raw_0, _text_0, _first_0, _start_0, _reversed_0, _line_0, _header_0) {
  if (_header_0) {
    return {$: "ScanState", "mode": {$: "Candidate", "raw": (_first_0 + _raw_0), "reversed": {$: "Con", "head": "```annotation-json", "tail": {$: "Con", "head": "%%", "tail": {$: "Nil"}}}, "line": _start_0, "formatted": $$starts_trimmed(_first_0, "> ")}, "reversed": _reversed_0, "line": nat_chk(_line_0 + 1)};
  } else {
    return $normal(_raw_0, _text_0, {$: "Con", "head": {$: "RawPart", "raw": _first_0}, "tail": _reversed_0}, _line_0);
  }
}

function $candidate_fields(_raw_0, _id_0, _start_0, _reversed_0, _line_0, _fields_0) {
  if (_fields_0.$ === "Some") {
    const _data_0 = _fields_0["value"];
    return {$: "ScanState", "mode": {$: "AfterAnnotation"}, "reversed": {$: "Con", "head": {$: "AnnotationPart", "id": _id_0, "raw": _raw_0, "fields": _data_0, "line": _start_0}, "tail": _reversed_0}, "line": nat_chk(_line_0 + 1)};
  } else {
    return {$: "ScanState", "mode": {$: "Neutral"}, "reversed": {$: "Con", "head": {$: "CandidateError", "raw": _raw_0, "message": "malformed or unsupported annotation body", "line": _start_0}, "tail": _reversed_0}, "line": nat_chk(_line_0 + 1)};
  }
}

function $candidate_anchor(_raw_0, _lines_0, _start_0, _reversed_0, _line_0, _id_0) {
  if (_id_0.$ === "Some") {
    const _x_0 = _id_0["value"];
    return $candidate_fields(_raw_0, _x_0, _start_0, _reversed_0, _line_0, $$body($$List_reverse(_lines_0)));
  } else {
    return {$: "ScanState", "mode": {$: "Neutral"}, "reversed": {$: "Con", "head": {$: "CandidateError", "raw": _raw_0, "message": "missing or unsupported annotation block ID", "line": _start_0}, "tail": _reversed_0}, "line": nat_chk(_line_0 + 1)};
  }
}

function $candidate_line(_raw_0, _text_0, _first_0, _lines_0, _start_0, _formatted_0, _reversed_0, _line_0, _quoted_0) {
  if (_quoted_0.$ === "Some") {
    const _q_0 = _quoted_0["value"];
    return {$: "ScanState", "mode": {$: "Candidate", "raw": (_first_0 + _raw_0), "reversed": {$: "Con", "head": _q_0, "tail": _lines_0}, "line": _start_0, "formatted": _formatted_0}, "reversed": _reversed_0, "line": nat_chk(_line_0 + 1)};
  } else {
    return $candidate_anchor((_first_0 + _raw_0), _lines_0, _start_0, _reversed_0, _line_0, $$anchor(_text_0));
  }
}

function $fence_line(_raw_0, _char_0, _size_0, _quoted_0, _reversed_0, _line_0, _closed_0) {
  if (_closed_0) {
    return $emit(_raw_0, {$: "Neutral"}, _reversed_0, _line_0);
  } else {
    return $emit(_raw_0, {$: "Fence", "char": _char_0, "size": _size_0, "quoted": _quoted_0}, _reversed_0, _line_0);
  }
}

function $quoted_fence_close(_text_0, _char_0, _size_0) {
  if (_text_0.$ === "None") {
    return false;
  } else {
    const _q_0 = _text_0["value"];
    return $fence_close($$indent(_q_0, 3), _char_0, _size_0);
  }
}

function $close_kind(_text_0, _char_0, _size_0, _quoted_0) {
  if (_quoted_0) {
    return $quoted_fence_close($$unquote(_text_0), _char_0, _size_0);
  } else {
    return $fence_close($$indent(_text_0, 3), _char_0, _size_0);
  }
}

function $context_line(_raw_0, _mode_0, _reversed_0, _line_0, _closed_0) {
  if (_closed_0) {
    return $emit(_raw_0, {$: "Neutral"}, _reversed_0, _line_0);
  } else {
    return $emit(_raw_0, _mode_0, _reversed_0, _line_0);
  }
}

function $list_line(_raw_0, _text_0, _reversed_0, _line_0, _blank_0, _indented_0, _candidate_0) {
  if (_blank_0) {
    return $emit(_raw_0, {$: "ListBody"}, _reversed_0, _line_0);
  } else {
    if (_indented_0) {
      if (_candidate_0) {
        return {$: "ScanState", "mode": {$: "ListBody"}, "reversed": {$: "Con", "head": {$: "CandidateError", "raw": _raw_0, "message": "nested annotation candidate inside list is unsupported", "line": _line_0}, "tail": _reversed_0}, "line": nat_chk(_line_0 + 1)};
      } else {
        return $emit(_raw_0, {$: "ListBody"}, _reversed_0, _line_0);
      }
    } else {
      return $normal(_raw_0, _text_0, _reversed_0, _line_0);
    }
  }
}

function $after_annotation(_raw_0, _text_0, _reversed_0, _line_0, _blank_0) {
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
        return $normal(_raw_0, _text_0, {$: "Con", "head": {$: "AnnotationPart", "id": _id_0, "raw": _previous_0, "fields": _fields_0, "line": _start_0}, "tail": _rest_0}, _line_0);
      }
    } else {
      const _rest_1 = _reversed_0["tail"];
      return $normal(_raw_0, _text_0, {$: "Con", "head": _t_0, "tail": _rest_1}, _line_0);
    }
  } else {
    return $normal(_raw_0, _text_0, _reversed_0, _line_0);
  }
}

function $step(_mode_0, _raw_0, _text_0, _reversed_0, _line_0) {
  if (_mode_0.$ === "Neutral") {
    return $normal(_raw_0, _text_0, _reversed_0, _line_0);
  } else if (_mode_0.$ === "AfterAnnotation") {
    return $after_annotation(_raw_0, _text_0, _reversed_0, _line_0, $$String_is_empty(_text_0));
  } else if (_mode_0.$ === "Opening") {
    const _first_0 = _mode_0["raw"];
    const _start_0 = _mode_0["line"];
    return $opening_next(_raw_0, _text_0, _first_0, _start_0, _reversed_0, _line_0, $$header($$unquote(_text_0)));
  } else if (_mode_0.$ === "Candidate") {
    const _first_1 = _mode_0["raw"];
    const _lines_0 = _mode_0["reversed"];
    const _start_1 = _mode_0["line"];
    const _formatted_0 = _mode_0["formatted"];
    return $candidate_line(_raw_0, _text_0, _first_1, _lines_0, _start_1, _formatted_0, _reversed_0, _line_0, $$unquote_style(_text_0, _formatted_0));
  } else if (_mode_0.$ === "Fence") {
    const _char_0 = _mode_0["char"];
    const _size_0 = _mode_0["size"];
    const _quoted_0 = _mode_0["quoted"];
    return $fence_line(_raw_0, _char_0, _size_0, _quoted_0, _reversed_0, _line_0, $$close_kind(_text_0, _char_0, _size_0, _quoted_0));
  } else if (_mode_0.$ === "HtmlComment") {
    return $emit(_raw_0, $$mode_comment($$comment_state(_text_0, true)), _reversed_0, _line_0);
  } else if (_mode_0.$ === "ObsidianComment") {
    return $context_line(_raw_0, {$: "ObsidianComment"}, _reversed_0, _line_0, $$is_marker(_text_0, "%%"));
  } else if (_mode_0.$ === "Frontmatter") {
    const _x_0 = $$is_marker(_text_0, "---");
    const _x_1 = $$is_marker(_text_0, "...");
    return $context_line(_raw_0, {$: "Frontmatter"}, _reversed_0, _line_0, (_x_0 || _x_1));
  } else if (_mode_0.$ === "OpaqueHtml") {
    return $context_line(_raw_0, {$: "OpaqueHtml"}, _reversed_0, _line_0, $$String_is_empty($$String_trim(_text_0)));
  } else {
    const _x_2 = $$String_starts_with(_text_0, " ");
    const _x_3 = $$String_starts_with(_text_0, "\t");
    const _x_4 = $$quoted_marker($$unquote(_text_0), "%%");
    const _x_5 = $$quoted_header($$unquote(_text_0));
    return $list_line(_raw_0, _text_0, _reversed_0, _line_0, $$String_is_empty($$String_trim(_text_0)), (_x_2 || _x_3), (_x_4 || _x_5));
  }
}

function $run($0, $1) {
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
        $1 = $$step(_mode_0, $$document_encode({$: "Con", "head": {$: "Line", "body": _text_0, "ending": _ending_0}, "tail": {$: "Nil"}}), $$clean(_text_0), _reversed_0, _line_0);
        continue;
      }
    }
  }
}

function $finish(_state_0) {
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

function $scan_lines(_lines_0) {
  return $finish($$run(_lines_0, {$: "ScanState", "mode": {$: "Neutral"}, "reversed": {$: "Nil"}, "line": 0}));
}

function $scan(_source_0) {
  return $scan_lines($$document_decode(_source_0));
}

function $part_raw(_part_0) {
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

function $render_go($0, $1) {
  for (;;) {
    {
      const _parts_0 = $0;
      const _acc_0 = $1;
      if (_parts_0.$ === "Nil") {
        return _acc_0;
      } else {
        const _h_0 = _parts_0["head"];
        const _t_0 = _parts_0["tail"];
        const _x_0 = $$part_raw(_h_0);
        $0 = _t_0;
        $1 = (_acc_0 + _x_0);
        continue;
      }
    }
  }
}

function $render(_parts_0) {
  return $render_go(_parts_0, "");
}

function $has_id_go($0, $1, $2) {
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

function $has_id(_parts_0, _id_0) {
  return $has_id_go(_parts_0, _id_0, false);
}

function $errors_go($0, $1) {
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
          const _x_0 = $$has_id(_rest_1, _id_0);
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

function $errors_pairwise(_parts_0) {
  return $errors_go(_parts_0, false);
}

function $seen_chain(_key_0) {
  if (_key_0 === "") {
    return {$: "SeenEnd", "next": {$: "SeenNone"}};
  } else {
    const _h_0 = _key_0.slice(0, char_len(_key_0));
    const _t_0 = _key_0.slice(char_len(_key_0));
    return {$: "SeenChar", "char": _h_0, "down": $$seen_chain(_t_0), "next": {$: "SeenNone"}};
  }
}

function $seen_meets(_seen_0, _key_0) {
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

function $seen_joins(_seen_0, _key_0) {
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

function $seen_has_go($0, $1, $2) {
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
          $2 = $$seen_meets(_next_0, (_h_0 + _t_0));
          continue;
        }
      } else {
        const _down_0 = _seen_0["down"];
        const _next_1 = _seen_0["next"];
        if (_key_0 === "") {
          $0 = _next_1;
          $1 = "";
          $2 = $$seen_meets(_next_1, "");
          continue;
        } else {
          const _h_1 = _key_0.slice(0, char_len(_key_0));
          const _t_1 = _key_0.slice(char_len(_key_0));
          if (_same_0) {
            $0 = _down_0;
            $1 = _t_1;
            $2 = $$seen_meets(_down_0, _t_1);
            continue;
          } else {
            $0 = _next_1;
            $1 = (_h_1 + _t_1);
            $2 = $$seen_meets(_next_1, (_h_1 + _t_1));
            continue;
          }
        }
      }
    }
  }
}

function $seen_has(_seen_0, _key_0) {
  return $seen_has_go(_seen_0, _key_0, $$seen_meets(_seen_0, _key_0));
}

function $seen_add_go(_seen_0, _key_0, _same_0) {
  if (_seen_0.$ === "SeenNone") {
    if (_key_0 === "") {
      return {$: "SeenEnd", "next": {$: "SeenNone"}};
    } else {
      const _h_0 = _key_0.slice(0, char_len(_key_0));
      const _t_0 = _key_0.slice(char_len(_key_0));
      return {$: "SeenChar", "char": _h_0, "down": $$seen_chain(_t_0), "next": {$: "SeenNone"}};
    }
  } else if (_seen_0.$ === "SeenEnd") {
    const _next_0 = _seen_0["next"];
    if (_key_0 === "") {
      return {$: "SeenEnd", "next": _next_0};
    } else {
      const _h_1 = _key_0.slice(0, char_len(_key_0));
      const _t_1 = _key_0.slice(char_len(_key_0));
      return {$: "SeenEnd", "next": $$seen_add_go(_next_0, (_h_1 + _t_1), $$seen_joins(_next_0, (_h_1 + _t_1)))};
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
        return {$: "SeenChar", "char": _c_0, "down": $$seen_add_go(_down_0, _t_2, $$seen_joins(_down_0, _t_2)), "next": _next_1};
      } else {
        return {$: "SeenChar", "char": _c_0, "down": _down_0, "next": $$seen_add_go(_next_1, (_h_2 + _t_2), $$seen_joins(_next_1, (_h_2 + _t_2)))};
      }
    }
  }
}

function $seen_add(_seen_0, _key_0) {
  return $seen_add_go(_seen_0, _key_0, $$seen_joins(_seen_0, _key_0));
}

function $errors_seen($0, $1, $2) {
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
          const _x_0 = $$seen_has(_seen_0, _id_0);
          $0 = _rest_1;
          $1 = $$seen_add(_seen_0, _id_0);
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

function $errors(_parts_0) {
  return $errors_seen($$List_reverse(_parts_0), {$: "SeenNone"}, false);
}

function $safe(_result_0) {
  const _parts_0 = _result_0["parts"];
  const _closed_0 = _result_0["closed"];
  return $Bool_and(_closed_0, $$Bool_not($$errors(_parts_0)));
}

function $without_id_go($0, $1, $2) {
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
        const _skip_0 = $$has_id({$: "Con", "head": _part_0, "tail": {$: "Nil"}}, _id_0);
        const _x_0 = $$Bool_pick(_skip_0, "", $$part_raw(_part_0));
        $0 = _rest_0;
        $1 = _id_0;
        $2 = (_acc_0 + _x_0);
        continue;
      }
    }
  }
}

function $without_id(_parts_0, _id_0) {
  return $without_id_go(_parts_0, _id_0, "");
}

function $delete_good(_parsed_0, _id_0) {
  const _parts_0 = _parsed_0["parts"];
  return {$: "SourceEdit", "source": $$without_id(_parts_0, _id_0), "error": {$: "None"}};
}

function $delete_checked(_source_0, _id_0, _parsed_0, _valid_0) {
  if (!_valid_0) {
    return {$: "SourceEdit", "source": _source_0, "error": {$: "Some", "value": "unsafe annotation document"}};
  } else {
    return $delete_good(_parsed_0, _id_0);
  }
}

function $delete(_source_0, _id_0) {
  const _parsed_0 = $$scan(_source_0);
  return $delete_checked(_source_0, _id_0, _parsed_0, $$safe(_parsed_0));
}

function $output(_edit_0) {
  const _source_0 = _edit_0["source"];
  return _source_0;
}

function $duplicate_diagnostic(_id_0, _line_0, _rest_0, _duplicate_0) {
  if (_duplicate_0) {
    return {$: "Con", "head": {$: "Diagnostic", "line": _line_0, "message": ("duplicate annotation ID: " + _id_0)}, "tail": _rest_0};
  } else {
    return _rest_0;
  }
}

function $diagnostics_go($0, $1) {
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
          $1 = $$duplicate_diagnostic(_id_0, _line_1, _acc_0, $$has_id(_rest_1, _id_0));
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

function $diagnostics_pairwise(_parts_0) {
  return $diagnostics_go(_parts_0, {$: "Nil"});
}

function $diagnostics_seen($0, $1, $2) {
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
          $1 = $$seen_add(_seen_0, _id_0);
          $2 = $$duplicate_diagnostic(_id_0, _line_1, _acc_0, $$seen_has(_seen_0, _id_0));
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

function $diagnostics(_parts_0) {
  return $diagnostics_seen($$List_reverse(_parts_0), {$: "SeenNone"}, {$: "Nil"});
}

function $lookup(_parts_0, _id_0) {
  if (_parts_0.$ === "Nil") {
    return {$: "None"};
  } else {
    const _head_0 = _parts_0["head"];
    const _rest_0 = _parts_0["tail"];
    return $Bool_pick($$has_id({$: "Con", "head": _head_0, "tail": {$: "Nil"}}, _id_0), {$: "Some", "value": _head_0}, $$lookup(_rest_0, _id_0));
  }
}

function $replacement_part(_part_0, _id_0, _replacement_0) {
  const _matches_0 = $$has_id({$: "Con", "head": _part_0, "tail": {$: "Nil"}}, _id_0);
  return $Bool_pick(_matches_0, _replacement_0, $$part_raw(_part_0));
}

function $replace_id(_parts_0, _id_0, _replacement_0) {
  if (_parts_0.$ === "Nil") {
    return "";
  } else {
    const _h_0 = _parts_0["head"];
    const _rest_0 = _parts_0["tail"];
    const _x_0 = $$replacement_part(_h_0, _id_0, _replacement_0);
    const _x_1 = $$replace_id(_rest_0, _id_0, _replacement_0);
    return (_x_0 + _x_1);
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

const $$document_ending_text = $document_ending_text;
const $$document_encode = $document_encode;
const $$Char_is_eq = $Char_is_eq;
const $$document_push = $document_push;
const $$String_reverse = $String_reverse;
const $$document_lines_end = $document_lines_end;
const $$document_head_newline = $document_head_newline;
const $$ends_cr = $ends_cr;
const $$optional_space = $optional_space;
const $$indent = $indent;
const $$Bool_pick = $Bool_pick;
const $$String_trim = $String_trim;
const $$String_trim_start = $String_trim_start;
const $$String_starts_with = $String_starts_with;
const $$Char_is_space = $Char_is_space;
const $$ends_blank = $ends_blank;
const $$Bool_not = $Bool_not;
const $$starts_trimmed = $starts_trimmed;
const $$Char_is_alpha = $Char_is_alpha;
const $$Char_is_digit = $Char_is_digit;
const $$identifier_chars = $identifier_chars;
const $$String_is_empty = $String_is_empty;
const $$identifier_nonempty = $identifier_nonempty;
const $$String_trim_end = $String_trim_end;
const $$split = $split;
const $$is_marker = $is_marker;
const $$List_reverse = $List_reverse;
const $$String_join = $String_join;
const $$ends_trimmed = $ends_trimmed;
const $$display_valid = $display_valid;
const $$List_length = $List_length;
const $$List_drop = $List_drop;
const $$List_head = $List_head;
const $$List_is_empty = $List_is_empty;
const $$Bool_and = $Bool_and;
const $$tags_suffix = $tags_suffix;
const $$String_eq = $String_eq;
const $$header_after = $header_after;
const $$count_headers = $count_headers;
const $$Nat_is_le = $Nat_is_le;
const $$count_prefix = $count_prefix;
const $$Nat_is_ge = $Nat_is_ge;
const $$String_drop = $String_drop;
const $$comment_state = $comment_state;
const $$mode_comment = $mode_comment;
const $$plain_comment_mode = $plain_comment_mode;
const $$fence_start = $fence_start;
const $$ordered_list = $ordered_list;
const $$unquote = $unquote;
const $$list_start = $list_start;
const $$quoted_marker = $quoted_marker;
const $$quoted_header = $quoted_header;
const $$Nat_is_eq = $Nat_is_eq;
const $$remove_bom = $remove_bom;
const $$body = $body;
const $$anchor = $anchor;
const $$header = $header;
const $$unquote_style = $unquote_style;
const $$close_kind = $close_kind;
const $$clean = $clean;
const $$step = $step;
const $$run = $run;
const $$document_decode = $document_decode;
const $$part_raw = $part_raw;
const $$has_id = $has_id;
const $$seen_chain = $seen_chain;
const $$seen_meets = $seen_meets;
const $$seen_joins = $seen_joins;
const $$seen_add_go = $seen_add_go;
const $$seen_add = $seen_add;
const $$seen_has = $seen_has;
const $$errors = $errors;
const $$without_id = $without_id;
const $$scan = $scan;
const $$safe = $safe;
const $$duplicate_diagnostic = $duplicate_diagnostic;
const $$lookup = $lookup;
const $$replacement_part = $replacement_part;
const $$replace_id = $replace_id;
const $$String_order = $String_order;
const $$Char_is_upper = $Char_is_upper;
const $$Char_is_lower = $Char_is_lower;
const $$String_join_go = $String_join_go;export default {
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
  "clean_reverse": run_lib((a0) => str_out(run_loop($clean_reverse(str_in(a0)))), 1),
  "clean_exact": run_lib((a0) => str_out(run_loop($clean_exact(str_in(a0)))), 1),
  "ends_cr": run_lib((a0,a1) => run_loop($ends_cr(str_in(a0),a1)), 2),
  "clean_checked": run_lib((a0,a1) => str_out(run_loop($clean_checked(str_in(a0),a1))), 2),
  "clean": run_lib((a0) => str_out(run_loop($clean(str_in(a0)))), 1),
  "indent": run_lib((a0,a1) => str_out(run_loop($indent(str_in(a0),nat_in(a1)))), 2),
  "optional_space": run_lib((a0) => str_out(run_loop($optional_space(str_in(a0)))), 1),
  "unquote_prefix": run_lib((a0) => run_loop($unquote_prefix(str_in(a0))), 1),
  "unquote": run_lib((a0) => run_loop($unquote(str_in(a0))), 1),
  "unquote_style_prefix": run_lib((a0,a1) => run_loop($unquote_style_prefix(str_in(a0),a1)), 2),
  "unquote_style": run_lib((a0,a1) => run_loop($unquote_style(str_in(a0),a1)), 2),
  "is_marker_exact": run_lib((a0,a1) => run_loop($is_marker_exact(str_in(a0),str_in(a1))), 2),
  "is_marker_checked": run_lib((a0,a1,a2) => run_loop($is_marker_checked(str_in(a0),str_in(a1),a2)), 3),
  "is_marker": run_lib((a0,a1) => run_loop($is_marker(str_in(a0),str_in(a1))), 2),
  "starts_trimmed_exact": run_lib((a0,a1) => run_loop($starts_trimmed_exact(str_in(a0),str_in(a1))), 2),
  "ends_blank": run_lib((a0,a1) => run_loop($ends_blank(str_in(a0),a1)), 2),
  "starts_trimmed_tight": run_lib((a0,a1,a2) => run_loop($starts_trimmed_tight(str_in(a0),str_in(a1),a2)), 3),
  "starts_trimmed_checked": run_lib((a0,a1,a2) => run_loop($starts_trimmed_checked(str_in(a0),str_in(a1),a2)), 3),
  "starts_trimmed": run_lib((a0,a1) => run_loop($starts_trimmed(str_in(a0),str_in(a1))), 2),
  "quoted_marker": run_lib((a0,a1) => run_loop($quoted_marker(a0,str_in(a1))), 2),
  "header_text": run_lib((a0) => run_loop($header_text(str_in(a0))), 1),
  "header": run_lib((a0) => run_loop($header(a0)), 1),
  "quoted_header": run_lib((a0) => run_loop($quoted_header(a0)), 1),
  "identifier_chars": run_lib((a0) => run_loop($identifier_chars(str_in(a0))), 1),
  "identifier_nonempty": run_lib((a0) => run_loop($identifier_nonempty(str_in(a0))), 1),
  "checked_identifier": run_lib((a0,a1) => run_loop($checked_identifier(str_in(a0),a1)), 2),
  "anchor_text": run_lib((a0) => run_loop($anchor_text(str_in(a0))), 1),
  "anchor": run_lib((a0) => run_loop($anchor(str_in(a0))), 1),
  "split_prepend": run_lib((a0,a1) => run_loop($split_prepend(str_in(a0),a1)), 2),
  "split_choose": run_lib((a0,a1,a2,a3) => run_loop($split_choose(str_in(a0),a1,a2,a3)), 4),
  "split": run_lib((a0,a1,a2) => run_loop($split(a0,str_in(a1),a2)), 3),
  "tags_choose": run_lib((a0,a1,a2,a3) => run_loop($tags_choose(a0,str_in(a1),a2,a3)), 4),
  "tags_suffix": run_lib((a0) => run_loop($tags_suffix(a0)), 1),
  "ends_trimmed_exact": run_lib((a0,a1) => run_loop($ends_trimmed_exact(str_in(a0),str_in(a1))), 2),
  "ends_trimmed": run_lib((a0,a1) => run_loop($ends_trimmed(str_in(a0),str_in(a1))), 2),
  "display_valid": run_lib((a0) => run_loop($display_valid(a0)), 1),
  "assemble": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($assemble(str_in(a0),a1,a2,a3,a4,a5)), 6),
  "sections_link": run_lib((a0,a1,a2,a3,a4) => run_loop($sections_link(str_in(a0),a1,a2,a3,a4)), 5),
  "sections_comment": run_lib((a0,a1,a2,a3) => run_loop($sections_comment(str_in(a0),a1,a2,a3)), 4),
  "sections": run_lib((a0,a1) => run_loop($sections(str_in(a0),a1)), 2),
  "after_json_marker": run_lib((a0,a1,a2) => run_loop($after_json_marker(str_in(a0),a1,a2)), 3),
  "after_json": run_lib((a0,a1) => run_loop($after_json(str_in(a0),a1)), 2),
  "json_split": run_lib((a0) => run_loop($json_split(a0)), 1),
  "parse_body_checked": run_lib((a0,a1) => run_loop($parse_body_checked(a0,a1)), 2),
  "parse_body": run_lib((a0) => run_loop($parse_body(a0)), 1),
  "header_after": run_lib((a0,a1) => run_loop($header_after(a0,str_in(a1))), 2),
  "count_headers": run_lib((a0,a1,a2) => run_loop($count_headers(a0,a1,nat_in(a2))), 3),
  "body_guard": run_lib((a0,a1) => run_loop($body_guard(a0,a1)), 2),
  "body": run_lib((a0) => run_loop($body(a0)), 1),
  "count_prefix": run_lib((a0,a1,a2,a3) => run_loop($count_prefix(str_in(a0),str_in(a1),nat_in(a2),a3)), 4),
  "fence_start": run_lib((a0) => run_loop($fence_start(str_in(a0))), 1),
  "fence_close": run_lib((a0,a1,a2) => run_loop($fence_close(str_in(a0),str_in(a1),nat_in(a2))), 3),
  "comment_state": run_lib((a0,a1) => run_loop($comment_state(str_in(a0),a1)), 2),
  "mode_comment": run_lib((a0) => run_loop($mode_comment(a0)), 1),
  "emit": run_lib((a0,a1,a2,a3) => run_loop($emit(str_in(a0),a1,a2,nat_in(a3))), 4),
  "plain_comment_mode": run_lib((a0) => run_loop($plain_comment_mode(str_in(a0))), 1),
  "raw_context": run_lib((a0,a1,a2,a3,a4) => run_loop($raw_context(str_in(a0),str_in(a1),a2,nat_in(a3),a4)), 5),
  "quoted_context": run_lib((a0,a1,a2,a3,a4) => run_loop($quoted_context(str_in(a0),str_in(a1),a2,nat_in(a3),a4)), 5),
  "normal_quote": run_lib((a0,a1,a2,a3,a4) => run_loop($normal_quote(str_in(a0),str_in(a1),a2,nat_in(a3),a4)), 5),
  "ordered_list": run_lib((a0,a1,a2) => run_loop($ordered_list(str_in(a0),nat_in(a1),a2)), 3),
  "list_start": run_lib((a0) => run_loop($list_start(str_in(a0))), 1),
  "normal_list": run_lib((a0,a1,a2,a3,a4) => run_loop($normal_list(str_in(a0),str_in(a1),a2,nat_in(a3),a4)), 5),
  "normal_fence": run_lib((a0,a1,a2,a3,a4) => run_loop($normal_fence(str_in(a0),str_in(a1),a2,nat_in(a3),a4)), 5),
  "normal_open": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($normal_open(str_in(a0),str_in(a1),a2,nat_in(a3),a4,a5)), 6),
  "normal_frontmatter": run_lib((a0,a1,a2,a3,a4) => run_loop($normal_frontmatter(str_in(a0),str_in(a1),a2,nat_in(a3),a4)), 5),
  "remove_bom": run_lib((a0) => str_out(run_loop($remove_bom(str_in(a0)))), 1),
  "normal": run_lib((a0,a1,a2,a3) => run_loop($normal(str_in(a0),str_in(a1),a2,nat_in(a3))), 4),
  "opening_next": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($opening_next(str_in(a0),str_in(a1),str_in(a2),nat_in(a3),a4,nat_in(a5),a6)), 7),
  "candidate_fields": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($candidate_fields(str_in(a0),str_in(a1),nat_in(a2),a3,nat_in(a4),a5)), 6),
  "candidate_anchor": run_lib((a0,a1,a2,a3,a4,a5) => run_loop($candidate_anchor(str_in(a0),a1,nat_in(a2),a3,nat_in(a4),a5)), 6),
  "candidate_line": run_lib((a0,a1,a2,a3,a4,a5,a6,a7,a8) => run_loop($candidate_line(str_in(a0),str_in(a1),str_in(a2),a3,nat_in(a4),a5,a6,nat_in(a7),a8)), 9),
  "fence_line": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($fence_line(str_in(a0),str_in(a1),nat_in(a2),a3,a4,nat_in(a5),a6)), 7),
  "quoted_fence_close": run_lib((a0,a1,a2) => run_loop($quoted_fence_close(a0,str_in(a1),nat_in(a2))), 3),
  "close_kind": run_lib((a0,a1,a2,a3) => run_loop($close_kind(str_in(a0),str_in(a1),nat_in(a2),a3)), 4),
  "context_line": run_lib((a0,a1,a2,a3,a4) => run_loop($context_line(str_in(a0),a1,a2,nat_in(a3),a4)), 5),
  "list_line": run_lib((a0,a1,a2,a3,a4,a5,a6) => run_loop($list_line(str_in(a0),str_in(a1),a2,nat_in(a3),a4,a5,a6)), 7),
  "after_annotation": run_lib((a0,a1,a2,a3,a4) => run_loop($after_annotation(str_in(a0),str_in(a1),a2,nat_in(a3),a4)), 5),
  "step": run_lib((a0,a1,a2,a3,a4) => run_loop($step(a0,str_in(a1),str_in(a2),a3,nat_in(a4))), 5),
  "run": run_lib((a0,a1) => run_loop($run(a0,a1)), 2),
  "finish": run_lib((a0) => run_loop($finish(a0)), 1),
  "scan_lines": run_lib((a0) => run_loop($scan_lines(a0)), 1),
  "scan": run_lib((a0) => run_loop($scan(str_in(a0))), 1),
  "part_raw": run_lib((a0) => str_out(run_loop($part_raw(a0))), 1),
  "render_go": run_lib((a0,a1) => str_out(run_loop($render_go(a0,str_in(a1)))), 2),
  "render": run_lib((a0) => str_out(run_loop($render(a0))), 1),
  "has_id_go": run_lib((a0,a1,a2) => run_loop($has_id_go(a0,str_in(a1),a2)), 3),
  "has_id": run_lib((a0,a1) => run_loop($has_id(a0,str_in(a1))), 2),
  "errors_go": run_lib((a0,a1) => run_loop($errors_go(a0,a1)), 2),
  "errors_pairwise": run_lib((a0) => run_loop($errors_pairwise(a0)), 1),
  "seen_chain": run_lib((a0) => run_loop($seen_chain(str_in(a0))), 1),
  "seen_meets": run_lib((a0,a1) => run_loop($seen_meets(a0,str_in(a1))), 2),
  "seen_joins": run_lib((a0,a1) => run_loop($seen_joins(a0,str_in(a1))), 2),
  "seen_has_go": run_lib((a0,a1,a2) => run_loop($seen_has_go(a0,str_in(a1),a2)), 3),
  "seen_has": run_lib((a0,a1) => run_loop($seen_has(a0,str_in(a1))), 2),
  "seen_add_go": run_lib((a0,a1,a2) => run_loop($seen_add_go(a0,str_in(a1),a2)), 3),
  "seen_add": run_lib((a0,a1) => run_loop($seen_add(a0,str_in(a1))), 2),
  "errors_seen": run_lib((a0,a1,a2) => run_loop($errors_seen(a0,a1,a2)), 3),
  "errors": run_lib((a0) => run_loop($errors(a0)), 1),
  "safe": run_lib((a0) => run_loop($safe(a0)), 1),
  "without_id_go": run_lib((a0,a1,a2) => str_out(run_loop($without_id_go(a0,str_in(a1),str_in(a2)))), 3),
  "without_id": run_lib((a0,a1) => str_out(run_loop($without_id(a0,str_in(a1)))), 2),
  "delete_good": run_lib((a0,a1) => run_loop($delete_good(a0,str_in(a1))), 2),
  "delete_checked": run_lib((a0,a1,a2,a3) => run_loop($delete_checked(str_in(a0),str_in(a1),a2,a3)), 4),
  "delete": run_lib((a0,a1) => run_loop($delete(str_in(a0),str_in(a1))), 2),
  "output": run_lib((a0) => str_out(run_loop($output(a0))), 1),
  "duplicate_diagnostic": run_lib((a0,a1,a2,a3) => run_loop($duplicate_diagnostic(str_in(a0),nat_in(a1),a2,a3)), 4),
  "diagnostics_go": run_lib((a0,a1) => run_loop($diagnostics_go(a0,a1)), 2),
  "diagnostics_pairwise": run_lib((a0) => run_loop($diagnostics_pairwise(a0)), 1),
  "diagnostics_seen": run_lib((a0,a1,a2) => run_loop($diagnostics_seen(a0,a1,a2)), 3),
  "diagnostics": run_lib((a0) => run_loop($diagnostics(a0)), 1),
  "lookup": run_lib((a0,a1) => run_loop($lookup(a0,str_in(a1))), 2),
  "replacement_part": run_lib((a0,a1,a2) => str_out(run_loop($replacement_part(a0,str_in(a1),str_in(a2)))), 3),
  "replace_id": run_lib((a0,a1,a2) => str_out(run_loop($replace_id(a0,str_in(a1),str_in(a2)))), 3),
};
