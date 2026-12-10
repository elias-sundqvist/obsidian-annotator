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
          $2 = run_clo($evidence_string_go_c0(_ha_0,_next_0,_hb_0));
          continue;
        } else {
          return run_tail(_next_0, {$: "None"});
        }
      }
    }
  }
}

function $evidence_string_go_c0(_ha_0,_next_0,_hb_0) {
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

function $header(_fields_0) {
  const _title_0 = _fields_0["title"];
  const _timestamp_0 = _fields_0["timestamp"];
  const _x_0 = (_timestamp_0 + "%%");
  const _x_1 = ("** %%TIMESTAMP: " + _x_0);
  const _x_2 = (_title_0 + _x_1);
  return (" **" + _x_2);
}

function $encode(_fields_0) {
  const _title_0 = _fields_0["title"];
  const _timestamp_0 = _fields_0["timestamp"];
  const _comment_0 = _fields_0["comment"];
  return $codec_quote_lines({$: "Con", "head": $$header({$: "Fields", "title": _title_0, "timestamp": _timestamp_0, "comment": {$: "Nil"}}), "tail": _comment_0});
}

function $from_header(_parsed_0, _comment_0) {
  if (_parsed_0.$ === "None") {
    return {$: "None"};
  } else {
    const _t_0 = _parsed_0["value"];
    const _title_0 = _t_0["title"];
    const _timestamp_0 = _t_0["timestamp"];
    return {$: "Some", "value": {$: "Fields", "title": _title_0, "timestamp": _timestamp_0, "comment": _comment_0}};
  }
}

function $unquoted(_lines_0) {
  if (_lines_0.$ === "Nil") {
    return {$: "None"};
  } else {
    const _first_0 = _lines_0["head"];
    const _comment_0 = _lines_0["tail"];
    return $from_header($$video_header_parse((">" + _first_0)), _comment_0);
  }
}

function $decoded(_lines_0) {
  if (_lines_0.$ === "None") {
    return {$: "None"};
  } else {
    const _body_0 = _lines_0["value"];
    return $unquoted(_body_0);
  }
}

function $decode(_lines_0) {
  return $decoded($$codec_unquote_lines(_lines_0));
}

function $get_title(_fields_0) {
  const _value_0 = _fields_0["title"];
  return _value_0;
}

function $get_time(_fields_0) {
  const _value_0 = _fields_0["timestamp"];
  return _value_0;
}

function $get_comment(_fields_0) {
  const _value_0 = _fields_0["comment"];
  return _value_0;
}

function $with_comment(_fields_0, _value_0) {
  const _title_0 = _fields_0["title"];
  const _timestamp_0 = _fields_0["timestamp"];
  return {$: "Fields", "title": _title_0, "timestamp": _timestamp_0, "comment": _value_0};
}

function $with_title(_fields_0, _value_0) {
  const _timestamp_0 = _fields_0["timestamp"];
  const _comment_0 = _fields_0["comment"];
  return {$: "Fields", "title": _value_0, "timestamp": _timestamp_0, "comment": _comment_0};
}

function $comment_line_valid(_text_0) {
  return $video_header_dot_go(_text_0, true);
}

function $Equal_cong(_e_0) {
  return null;
}

function $Equal_trans(_ab_0, _bc_0) {
  return _ab_0;
}

function $String_eq(_a_0, _b_0) {
  return $Cmp_is_eq($$String_order(_a_0, _b_0));
}

function $Char_to_u32(_c_0) {
  const _x_0 = char_code(_c_0);
  return _x_0;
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

function $Bool_pick(_c_0, _a_0, _b_0) {
  if (!_c_0) {
    return _b_0;
  } else {
    return _a_0;
  }
}

function $String_starts_with(_s_0, _p_0) {
  return $String_starts_with_go(_p_0, _s_0);
}

function $String_reverse(_s_0) {
  return $String_reverse_go(_s_0, "");
}

function $String_ends_with(_s_0, _p_0) {
  return $String_starts_with($$String_reverse(_s_0), $$String_reverse(_p_0));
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

function $Char_is_eq(_a_0, _b_0) {
  const _x_0 = char_code(_a_0);
  const _y_0 = char_code(_b_0);
  return (_x_0 === _y_0);
}

const $$codec_quote_line = $codec_quote_line;
const $$codec_quote_lines = $codec_quote_lines;
const $$codec_unquote_line = $codec_unquote_line;
const $$codec_unquote_lines = $codec_unquote_lines;
const $$Equal_cong = $Equal_cong;
const $$evidence_word = $evidence_word;
const $$Equal_trans = $Equal_trans;
const $$evidence_string_parts = $evidence_string_parts;
const $$evidence_char = $evidence_char;
const $$String_eq = $String_eq;
const $$Char_to_u32 = $Char_to_u32;
const $$Bool_and = $Bool_and;
const $$video_header_whitespace = $video_header_whitespace;
const $$Bool_not = $Bool_not;
const $$String_drop = $String_drop;
const $$String_take = $String_take;
const $$video_header_dot_go = $video_header_dot_go;
const $$String_starts_with = $String_starts_with;
const $$Bool_pick = $Bool_pick;
const $$String_reverse = $String_reverse;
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
const $$header = $header;
const $$String_order = $String_order;
const $$Char_is_eq = $Char_is_eq;export default {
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
  "header": run_lib((a0) => str_out(run_loop($header(a0))), 1),
  "encode": run_lib((a0) => run_loop($encode(a0)), 1),
  "from_header": run_lib((a0,a1) => run_loop($from_header(a0,a1)), 2),
  "unquoted": run_lib((a0) => run_loop($unquoted(a0)), 1),
  "decoded": run_lib((a0) => run_loop($decoded(a0)), 1),
  "decode": run_lib((a0) => run_loop($decode(a0)), 1),
  "get_title": run_lib((a0) => str_out(run_loop($get_title(a0))), 1),
  "get_time": run_lib((a0) => str_out(run_loop($get_time(a0))), 1),
  "get_comment": run_lib((a0) => run_loop($get_comment(a0)), 1),
  "with_comment": run_lib((a0,a1) => run_loop($with_comment(a0,a1)), 2),
  "with_title": run_lib((a0,a1) => run_loop($with_title(a0,str_in(a1))), 2),
  "comment_line_valid": run_lib((a0) => run_loop($comment_line_valid(str_in(a0))), 1),
};
