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

function $annotation_schema_member_exact(_fields_0, _key_0) {
  if (_fields_0.$ === "Nil") {
    return {$: "AbsentField"};
  } else {
    const _t_0 = _fields_0["head"];
    const _name_0 = _t_0["key"];
    const _value_0 = _t_0["value"];
    const _rest_0 = _fields_0["tail"];
    return $Bool_pick($$String_eq(_name_0, _key_0), {$: "PresentField", "value": _value_0}, $$annotation_schema_member_exact(_rest_0, _key_0));
  }
}

function $annotation_schema_head_named(_fields_0, _key_0) {
  if (_fields_0.$ === "Nil") {
    return false;
  } else {
    const _t_0 = _fields_0["head"];
    const _name_0 = _t_0["key"];
    return $String_eq(_name_0, _key_0);
  }
}

function $annotation_schema_member_go($0, $1, $2) {
  for (;;) {
    {
      const _fields_0 = $0;
      const _key_0 = $1;
      const _found_0 = $2;
      if (_fields_0.$ === "Nil") {
        return {$: "AbsentField"};
      } else {
        const _t_0 = _fields_0["head"];
        const _value_0 = _t_0["value"];
        const _rest_0 = _fields_0["tail"];
        if (_found_0) {
          return {$: "PresentField", "value": _value_0};
        } else {
          $0 = _rest_0;
          $1 = _key_0;
          $2 = $$annotation_schema_head_named(_rest_0, _key_0);
          continue;
        }
      }
    }
  }
}

function $annotation_schema_member(_fields_0, _key_0) {
  return $annotation_schema_member_go(_fields_0, _key_0, $$annotation_schema_head_named(_fields_0, _key_0));
}

function $annotation_schema_has(_fields_0, _key_0) {
  if (_fields_0.$ === "Nil") {
    return false;
  } else {
    const _t_0 = _fields_0["head"];
    const _name_0 = _t_0["key"];
    const _rest_0 = _fields_0["tail"];
    const _x_0 = $$String_eq(_name_0, _key_0);
    const _x_1 = $$annotation_schema_has(_rest_0, _key_0);
    return (_x_0 || _x_1);
  }
}

function $annotation_schema_unique(_fields_0) {
  if (_fields_0.$ === "Nil") {
    return true;
  } else {
    const _t_0 = _fields_0["head"];
    const _name_0 = _t_0["key"];
    const _rest_0 = _fields_0["tail"];
    return $Bool_and($$Bool_not($$annotation_schema_has(_rest_0, _name_0)), $$annotation_schema_unique(_rest_0));
  }
}

function $annotation_schema_object_checked(_fields_0, _valid_0) {
  if (_valid_0) {
    return {$: "Done", "value": _fields_0};
  } else {
    return {$: "Fail", "error": "duplicate object key"};
  }
}

function $annotation_schema_members_from_pairs(_pairs_0) {
  if (_pairs_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _pairs_0["head"];
    const _key_0 = _t_0["key"];
    const _value_0 = _t_0["value"];
    const _rest_0 = _pairs_0["tail"];
    return {$: "Con", "head": {$: "Member", "key": _key_0, "value": _value_0}, "tail": $$annotation_schema_members_from_pairs(_rest_0)};
  }
}

function $annotation_schema_pairs_object(_pairs_0) {
  const _fields_0 = $$annotation_schema_members_from_pairs(_pairs_0);
  return $annotation_schema_object_checked(_fields_0, $$annotation_schema_unique(_fields_0));
}

function $annotation_schema_object(_value_0) {
  if (_value_0.$ === "JObject") {
    const _pairs_0 = _value_0["members"];
    return $annotation_schema_pairs_object(_pairs_0);
  } else {
    return {$: "Fail", "error": "expected object"};
  }
}

function $annotation_schema_text(_value_0) {
  if (_value_0.$ === "JString") {
    const _s_0 = _value_0["value"];
    return {$: "Done", "value": _s_0};
  } else {
    return {$: "Fail", "error": "expected string"};
  }
}

function $annotation_schema_number(_value_0) {
  if (_value_0.$ === "JNumber") {
    const _n_0 = _value_0["value"];
    return {$: "Done", "value": _n_0};
  } else {
    return {$: "Fail", "error": "expected number"};
  }
}

function $annotation_schema_boolean(_value_0) {
  if (_value_0.$ === "JBool") {
    const _b_0 = _value_0["value"];
    return {$: "Done", "value": _b_0};
  } else {
    return {$: "Fail", "error": "expected boolean"};
  }
}

function $annotation_schema_strings(_value_0) {
  return $annotation_schema_array_0(_value_0);
}

function $annotation_schema_at_field(_key_0, _result_0) {
  if (_result_0.$ === "Done") {
    const _value_0 = _result_0["value"];
    return {$: "Done", "value": _value_0};
  } else {
    const _error_0 = _result_0["error"];
    const _x_0 = (": " + _error_0);
    return {$: "Fail", "error": (_key_0 + _x_0)};
  }
}

function $annotation_schema_nullable_text(_value_0) {
  return $annotation_schema_nullable_0(_value_0);
}

function $annotation_schema_known_exact(_names_0, _key_0) {
  if (_names_0.$ === "Nil") {
    return false;
  } else {
    const _name_0 = _names_0["head"];
    const _rest_0 = _names_0["tail"];
    const _x_0 = $$String_eq(_name_0, _key_0);
    const _x_1 = $$annotation_schema_known_exact(_rest_0, _key_0);
    return (_x_0 || _x_1);
  }
}

function $annotation_schema_head_is(_names_0, _key_0) {
  if (_names_0.$ === "Nil") {
    return false;
  } else {
    const _name_0 = _names_0["head"];
    return $String_eq(_name_0, _key_0);
  }
}

function $annotation_schema_known_go($0, $1, $2) {
  for (;;) {
    {
      const _names_0 = $0;
      const _key_0 = $1;
      const _found_0 = $2;
      if (_names_0.$ === "Nil") {
        return false;
      } else {
        const _rest_0 = _names_0["tail"];
        if (_found_0) {
          return true;
        } else {
          $0 = _rest_0;
          $1 = _key_0;
          $2 = $$annotation_schema_head_is(_rest_0, _key_0);
          continue;
        }
      }
    }
  }
}

function $annotation_schema_known(_names_0, _key_0) {
  return $annotation_schema_known_go(_names_0, _key_0, $$annotation_schema_head_is(_names_0, _key_0));
}

function $annotation_schema_keep_extension(_head_0, _tail_0, _is_known_0) {
  if (_is_known_0) {
    return _tail_0;
  } else {
    return {$: "Con", "head": _head_0, "tail": _tail_0};
  }
}

function $annotation_schema_extensions(_fields_0, _names_0) {
  if (_fields_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _fields_0["head"];
    const _key_0 = _t_0["key"];
    const _value_0 = _t_0["value"];
    const _rest_0 = _fields_0["tail"];
    return $annotation_schema_keep_extension({$: "Member", "key": _key_0, "value": _value_0}, $$annotation_schema_extensions(_rest_0, _names_0), $$annotation_schema_known(_names_0, _key_0));
  }
}

function $annotation_schema_offset(_value_0) {
  return $Result_bind($$annotation_schema_number(_value_0), run_clo($annotation_schema_offset_c0()));
}

function $annotation_schema_offset_c0() {
  return (_x_0) => {
    return $Result_pure({$: "Utf16Offset", "number": _x_0});
  }
}
function $annotation_schema_selector_dispatch(_fields_0, _kind_0, _is_quote_0, _is_position_0, _is_range_0) {
  if (_is_quote_0) {
    return $Result_bind($$annotation_schema_required_0(_fields_0, "exact"), run_clo($annotation_schema_selector_dispatch_c0(_fields_0)));
  } else {
    if (_is_position_0) {
      return $Result_bind($$annotation_schema_required_1(_fields_0, "start"), run_clo($annotation_schema_selector_dispatch_c3(_fields_0)));
    } else {
      if (_is_range_0) {
        return $Result_bind($$annotation_schema_required_0(_fields_0, "startContainer"), run_clo($annotation_schema_selector_dispatch_c5(_fields_0)));
      } else {
        return {$: "Done", "value": {$: "ExtensionSelector", "kind": _kind_0, "members": _fields_0}};
      }
    }
  }
}

function $annotation_schema_selector_dispatch_c0(_fields_0) {
  return (_x_0) => {
    return $Result_bind($$annotation_schema_field_0(_fields_0, "prefix"), run_clo($annotation_schema_selector_dispatch_c1(_fields_0,_x_0)));
  }
}
function $annotation_schema_selector_dispatch_c1(_fields_0,_x_0) {
  return (_x_1) => {
    return $Result_bind($$annotation_schema_field_0(_fields_0, "suffix"), run_clo($annotation_schema_selector_dispatch_c2(_x_1,_fields_0,_x_0)));
  }
}
function $annotation_schema_selector_dispatch_c2(_x_1,_fields_0,_x_0) {
  return (_x_2) => {
    return $Result_pure({$: "QuoteSelector", "exact": _x_0, "prefix": _x_1, "suffix": _x_2, "extensions": $$annotation_schema_extensions(_fields_0, {$: "Con", "head": "type", "tail": {$: "Con", "head": "exact", "tail": {$: "Con", "head": "prefix", "tail": {$: "Con", "head": "suffix", "tail": {$: "Nil"}}}}})});
  }
}
function $annotation_schema_selector_dispatch_c3(_fields_0) {
  return (_x_3) => {
    return $Result_bind($$annotation_schema_required_1(_fields_0, "end"), run_clo($annotation_schema_selector_dispatch_c4(_x_3,_fields_0)));
  }
}
function $annotation_schema_selector_dispatch_c4(_x_3,_fields_0) {
  return (_x_4) => {
    return $Result_pure({$: "PositionSelector", "start": _x_3, "end": _x_4, "extensions": $$annotation_schema_extensions(_fields_0, {$: "Con", "head": "type", "tail": {$: "Con", "head": "start", "tail": {$: "Con", "head": "end", "tail": {$: "Nil"}}}})});
  }
}
function $annotation_schema_selector_dispatch_c5(_fields_0) {
  return (_x_5) => {
    return $Result_bind($$annotation_schema_required_1(_fields_0, "startOffset"), run_clo($annotation_schema_selector_dispatch_c6(_fields_0,_x_5)));
  }
}
function $annotation_schema_selector_dispatch_c6(_fields_0,_x_5) {
  return (_x_6) => {
    return $Result_bind($$annotation_schema_required_0(_fields_0, "endContainer"), run_clo($annotation_schema_selector_dispatch_c7(_fields_0,_x_5,_x_6)));
  }
}
function $annotation_schema_selector_dispatch_c7(_fields_0,_x_5,_x_6) {
  return (_x_7) => {
    return $Result_bind($$annotation_schema_required_1(_fields_0, "endOffset"), run_clo($annotation_schema_selector_dispatch_c8(_x_7,_fields_0,_x_5,_x_6)));
  }
}
function $annotation_schema_selector_dispatch_c8(_x_7,_fields_0,_x_5,_x_6) {
  return (_x_8) => {
    return $Result_pure({$: "DomRangeSelector", "startContainer": _x_5, "startOffset": _x_6, "endContainer": _x_7, "endOffset": _x_8, "extensions": $$annotation_schema_extensions(_fields_0, {$: "Con", "head": "type", "tail": {$: "Con", "head": "startContainer", "tail": {$: "Con", "head": "startOffset", "tail": {$: "Con", "head": "endContainer", "tail": {$: "Con", "head": "endOffset", "tail": {$: "Nil"}}}}}})});
  }
}
function $annotation_schema_selector_kind(_fields_0, _kind_0) {
  return $annotation_schema_selector_dispatch(_fields_0, _kind_0, $$String_eq(_kind_0, "TextQuoteSelector"), $$String_eq(_kind_0, "TextPositionSelector"), $$String_eq(_kind_0, "RangeSelector"));
}

function $annotation_schema_selector(_value_0) {
  return $Result_bind($$annotation_schema_object(_value_0), run_clo($annotation_schema_selector_c0()));
}

function $annotation_schema_selector_c0() {
  return (_x_0) => {
    return $Result_bind($$annotation_schema_required_0(_x_0, "type"), run_clo($annotation_schema_selector_c1(_x_0)));
  }
}
function $annotation_schema_selector_c1(_x_0) {
  return (_x_1) => {
    return $annotation_schema_selector_kind(_x_0, _x_1);
  }
}
function $annotation_schema_selectors(_value_0) {
  return $annotation_schema_array_1(_value_0);
}

function $annotation_schema_target(_value_0) {
  return $Result_bind($$annotation_schema_object(_value_0), run_clo($annotation_schema_target_c0()));
}

function $annotation_schema_target_c0() {
  return (_x_0) => {
    return $Result_bind($$annotation_schema_required_0(_x_0, "source"), run_clo($annotation_schema_target_c1(_x_0)));
  }
}
function $annotation_schema_target_c1(_x_0) {
  return (_x_1) => {
    return $Result_bind($$annotation_schema_field_1(_x_0, "selector"), run_clo($annotation_schema_target_c2(_x_1,_x_0)));
  }
}
function $annotation_schema_target_c2(_x_1,_x_0) {
  return (_x_2) => {
    return $Result_pure({$: "Target", "source": _x_1, "selectors": _x_2, "extensions": $$annotation_schema_extensions(_x_0, {$: "Con", "head": "source", "tail": {$: "Con", "head": "selector", "tail": {$: "Nil"}}})});
  }
}
function $annotation_schema_targets(_value_0) {
  return $annotation_schema_array_2(_value_0);
}

function $annotation_schema_title(_value_0) {
  if (_value_0.$ === "JString") {
    const _s_0 = _value_0["value"];
    return {$: "Done", "value": {$: "TitleText", "value": _s_0}};
  } else {
    return $Result_bind($$annotation_schema_strings(_value_0), run_clo($annotation_schema_title_c0()));
  }
}

function $annotation_schema_title_c0() {
  return (_x_0) => {
    return $Result_pure({$: "TitleList", "values": _x_0});
  }
}
function $annotation_schema_document_link(_value_0) {
  return $Result_bind($$annotation_schema_object(_value_0), run_clo($annotation_schema_document_link_c0()));
}

function $annotation_schema_document_link_c0() {
  return (_x_0) => {
    return $Result_bind($$annotation_schema_required_0(_x_0, "href"), run_clo($annotation_schema_document_link_c1(_x_0)));
  }
}
function $annotation_schema_document_link_c1(_x_0) {
  return (_x_1) => {
    return $Result_bind($$annotation_schema_field_0(_x_0, "rel"), run_clo($annotation_schema_document_link_c2(_x_1,_x_0)));
  }
}
function $annotation_schema_document_link_c2(_x_1,_x_0) {
  return (_x_2) => {
    return $Result_bind($$annotation_schema_field_0(_x_0, "type"), run_clo($annotation_schema_document_link_c3(_x_1,_x_2,_x_0)));
  }
}
function $annotation_schema_document_link_c3(_x_1,_x_2,_x_0) {
  return (_x_3) => {
    return $Result_pure({$: "DocumentLink", "href": _x_1, "rel": _x_2, "mediaType": _x_3, "extensions": $$annotation_schema_extensions(_x_0, {$: "Con", "head": "href", "tail": {$: "Con", "head": "rel", "tail": {$: "Con", "head": "type", "tail": {$: "Nil"}}}})});
  }
}
function $annotation_schema_document_links(_value_0) {
  return $annotation_schema_array_3(_value_0);
}

function $annotation_schema_metadata_items(_fields_0) {
  if (_fields_0.$ === "Nil") {
    return {$: "Done", "value": {$: "Nil"}};
  } else {
    const _t_0 = _fields_0["head"];
    const _key_0 = _t_0["key"];
    const _value_0 = _t_0["value"];
    const _rest_0 = _fields_0["tail"];
    return $Result_bind($$annotation_schema_strings(_value_0), run_clo($annotation_schema_metadata_items_c0(_rest_0,_key_0)));
  }
}

function $annotation_schema_metadata_items_c0(_rest_0,_key_0) {
  return (_x_0) => {
    return $Result_bind($$annotation_schema_metadata_items(_rest_0), run_clo($annotation_schema_metadata_items_c1(_key_0,_x_0)));
  }
}
function $annotation_schema_metadata_items_c1(_key_0,_x_0) {
  return (_x_1) => {
    return $Result_pure({$: "Con", "head": {$: "MetadataEntry", "key": _key_0, "values": _x_0}, "tail": _x_1});
  }
}
function $annotation_schema_metadata(_value_0) {
  return $Result_bind($$annotation_schema_object(_value_0), run_clo($annotation_schema_metadata_c0()));
}

function $annotation_schema_metadata_c0() {
  return (_x_0) => {
    return $annotation_schema_metadata_items(_x_0);
  }
}
function $annotation_schema_web(_fields_0) {
  return $Result_bind($$annotation_schema_field_2(_fields_0, "dc"), run_clo($annotation_schema_web_c0(_fields_0)));
}

function $annotation_schema_web_c0(_fields_0) {
  return (_x_0) => {
    return $Result_bind($$annotation_schema_field_2(_fields_0, "eprints"), run_clo($annotation_schema_web_c1(_x_0,_fields_0)));
  }
}
function $annotation_schema_web_c1(_x_0,_fields_0) {
  return (_x_1) => {
    return $Result_bind($$annotation_schema_field_2(_fields_0, "facebook"), run_clo($annotation_schema_web_c2(_x_0,_x_1,_fields_0)));
  }
}
function $annotation_schema_web_c2(_x_0,_x_1,_fields_0) {
  return (_x_2) => {
    return $Result_bind($$annotation_schema_field_2(_fields_0, "highwire"), run_clo($annotation_schema_web_c3(_x_0,_x_2,_x_1,_fields_0)));
  }
}
function $annotation_schema_web_c3(_x_0,_x_2,_x_1,_fields_0) {
  return (_x_3) => {
    return $Result_bind($$annotation_schema_field_2(_fields_0, "prism"), run_clo($annotation_schema_web_c4(_x_0,_x_2,_x_1,_fields_0,_x_3)));
  }
}
function $annotation_schema_web_c4(_x_0,_x_2,_x_1,_fields_0,_x_3) {
  return (_x_4) => {
    return $Result_bind($$annotation_schema_field_2(_fields_0, "twitter"), run_clo($annotation_schema_web_c5(_x_0,_x_4,_x_2,_x_1,_x_3)));
  }
}
function $annotation_schema_web_c5(_x_0,_x_4,_x_2,_x_1,_x_3) {
  return (_x_5) => {
    return $Result_pure({$: "WebMetadata", "dc": _x_0, "eprints": _x_1, "facebook": _x_2, "highwire": _x_3, "prism": _x_4, "twitter": _x_5});
  }
}
function $annotation_schema_document(_value_0) {
  return $Result_bind($$annotation_schema_object(_value_0), run_clo($annotation_schema_document_c0()));
}

function $annotation_schema_document_c0() {
  return (_x_0) => {
    return $Result_bind($$annotation_schema_field_3(_x_0, "title"), run_clo($annotation_schema_document_c1(_x_0)));
  }
}
function $annotation_schema_document_c1(_x_0) {
  return (_x_1) => {
    return $Result_bind($$annotation_schema_field_4(_x_0, "link"), run_clo($annotation_schema_document_c2(_x_1,_x_0)));
  }
}
function $annotation_schema_document_c2(_x_1,_x_0) {
  return (_x_2) => {
    return $Result_bind($$annotation_schema_field_0(_x_0, "documentFingerprint"), run_clo($annotation_schema_document_c3(_x_1,_x_2,_x_0)));
  }
}
function $annotation_schema_document_c3(_x_1,_x_2,_x_0) {
  return (_x_3) => {
    return $Result_bind($$annotation_schema_field_0(_x_0, "favicon"), run_clo($annotation_schema_document_c4(_x_1,_x_3,_x_2,_x_0)));
  }
}
function $annotation_schema_document_c4(_x_1,_x_3,_x_2,_x_0) {
  return (_x_4) => {
    return $Result_bind($$annotation_schema_web(_x_0), run_clo($annotation_schema_document_c5(_x_1,_x_3,_x_2,_x_0,_x_4)));
  }
}
function $annotation_schema_document_c5(_x_1,_x_3,_x_2,_x_0,_x_4) {
  return (_x_5) => {
    return $Result_pure({$: "DocumentMetadata", "title": _x_1, "links": _x_2, "fingerprint": _x_3, "favicon": _x_4, "web": _x_5, "extensions": $$annotation_schema_extensions(_x_0, {$: "Con", "head": "title", "tail": {$: "Con", "head": "link", "tail": {$: "Con", "head": "documentFingerprint", "tail": {$: "Con", "head": "favicon", "tail": {$: "Con", "head": "dc", "tail": {$: "Con", "head": "eprints", "tail": {$: "Con", "head": "facebook", "tail": {$: "Con", "head": "highwire", "tail": {$: "Con", "head": "prism", "tail": {$: "Con", "head": "twitter", "tail": {$: "Nil"}}}}}}}}}}})});
  }
}
function $annotation_schema_permissions(_value_0) {
  return $Result_bind($$annotation_schema_object(_value_0), run_clo($annotation_schema_permissions_c0()));
}

function $annotation_schema_permissions_c0() {
  return (_x_0) => {
    return $Result_bind($$annotation_schema_field_5(_x_0, "read"), run_clo($annotation_schema_permissions_c1(_x_0)));
  }
}
function $annotation_schema_permissions_c1(_x_0) {
  return (_x_1) => {
    return $Result_bind($$annotation_schema_field_5(_x_0, "update"), run_clo($annotation_schema_permissions_c2(_x_0,_x_1)));
  }
}
function $annotation_schema_permissions_c2(_x_0,_x_1) {
  return (_x_2) => {
    return $Result_bind($$annotation_schema_field_5(_x_0, "delete"), run_clo($annotation_schema_permissions_c3(_x_0,_x_2,_x_1)));
  }
}
function $annotation_schema_permissions_c3(_x_0,_x_2,_x_1) {
  return (_x_3) => {
    return $Result_pure({$: "Permissions", "read": _x_1, "update": _x_2, "delete": _x_3, "extensions": $$annotation_schema_extensions(_x_0, {$: "Con", "head": "read", "tail": {$: "Con", "head": "update", "tail": {$: "Con", "head": "delete", "tail": {$: "Nil"}}}})});
  }
}
function $annotation_schema_user_info(_value_0) {
  return $Result_bind($$annotation_schema_object(_value_0), run_clo($annotation_schema_user_info_c0()));
}

function $annotation_schema_user_info_c0() {
  return (_x_0) => {
    return $Result_bind($$annotation_schema_field_6(_x_0, "display_name"), run_clo($annotation_schema_user_info_c1(_x_0)));
  }
}
function $annotation_schema_user_info_c1(_x_0) {
  return (_x_1) => {
    return $Result_pure({$: "UserInfo", "displayName": _x_1, "extensions": $$annotation_schema_extensions(_x_0, {$: "Con", "head": "display_name", "tail": {$: "Nil"}})});
  }
}
function $annotation_schema_nullable_user_info(_value_0) {
  return $annotation_schema_nullable_1(_value_0);
}

function $annotation_schema_links(_value_0) {
  return $Result_bind($$annotation_schema_object(_value_0), run_clo($annotation_schema_links_c0()));
}

function $annotation_schema_links_c0() {
  return (_x_0) => {
    return $Result_bind($$annotation_schema_field_0(_x_0, "html"), run_clo($annotation_schema_links_c1(_x_0)));
  }
}
function $annotation_schema_links_c1(_x_0) {
  return (_x_1) => {
    return $Result_bind($$annotation_schema_field_0(_x_0, "incontext"), run_clo($annotation_schema_links_c2(_x_0,_x_1)));
  }
}
function $annotation_schema_links_c2(_x_0,_x_1) {
  return (_x_2) => {
    return $Result_bind($$annotation_schema_field_0(_x_0, "json"), run_clo($annotation_schema_links_c3(_x_0,_x_2,_x_1)));
  }
}
function $annotation_schema_links_c3(_x_0,_x_2,_x_1) {
  return (_x_3) => {
    return $Result_pure({$: "Links", "html": _x_1, "incontext": _x_2, "json": _x_3, "extensions": $$annotation_schema_extensions(_x_0, {$: "Con", "head": "html", "tail": {$: "Con", "head": "incontext", "tail": {$: "Con", "head": "json", "tail": {$: "Nil"}}}})});
  }
}
function $annotation_schema_moderation(_value_0) {
  return $Result_bind($$annotation_schema_object(_value_0), run_clo($annotation_schema_moderation_c0()));
}

function $annotation_schema_moderation_c0() {
  return (_x_0) => {
    return $Result_bind($$annotation_schema_field_7(_x_0, "flagCount"), run_clo($annotation_schema_moderation_c1(_x_0)));
  }
}
function $annotation_schema_moderation_c1(_x_0) {
  return (_x_1) => {
    return $Result_pure({$: "Moderation", "flagCount": _x_1, "extensions": $$annotation_schema_extensions(_x_0, {$: "Con", "head": "flagCount", "tail": {$: "Nil"}})});
  }
}
function $annotation_schema_identity(_fields_0) {
  return $Result_bind($$annotation_schema_field_0(_fields_0, "id"), run_clo($annotation_schema_identity_c0(_fields_0)));
}

function $annotation_schema_identity_c0(_fields_0) {
  return (_x_0) => {
    return $Result_bind($$annotation_schema_field_0(_fields_0, "group"), run_clo($annotation_schema_identity_c1(_x_0,_fields_0)));
  }
}
function $annotation_schema_identity_c1(_x_0,_fields_0) {
  return (_x_1) => {
    return $Result_bind($$annotation_schema_field_0(_fields_0, "user"), run_clo($annotation_schema_identity_c2(_x_0,_fields_0,_x_1)));
  }
}
function $annotation_schema_identity_c2(_x_0,_fields_0,_x_1) {
  return (_x_2) => {
    return $Result_bind($$annotation_schema_field_8(_fields_0, "permissions"), run_clo($annotation_schema_identity_c3(_x_2,_x_0,_fields_0,_x_1)));
  }
}
function $annotation_schema_identity_c3(_x_2,_x_0,_fields_0,_x_1) {
  return (_x_3) => {
    return $Result_bind($$annotation_schema_field_9(_fields_0, "user_info"), run_clo($annotation_schema_identity_c4(_x_2,_x_0,_x_1,_x_3)));
  }
}
function $annotation_schema_identity_c4(_x_2,_x_0,_x_1,_x_3) {
  return (_x_4) => {
    return $Result_pure({$: "Identity", "id": _x_0, "group": _x_1, "user": _x_2, "permissions": _x_3, "userInfo": _x_4});
  }
}
function $annotation_schema_content(_fields_0) {
  return $Result_bind($$annotation_schema_field_0(_fields_0, "text"), run_clo($annotation_schema_content_c0(_fields_0)));
}

function $annotation_schema_content_c0(_fields_0) {
  return (_x_0) => {
    return $Result_bind($$annotation_schema_field_5(_fields_0, "tags"), run_clo($annotation_schema_content_c1(_x_0,_fields_0)));
  }
}
function $annotation_schema_content_c1(_x_0,_fields_0) {
  return (_x_1) => {
    return $Result_bind($$annotation_schema_field_10(_fields_0, "target"), run_clo($annotation_schema_content_c2(_x_0,_x_1,_fields_0)));
  }
}
function $annotation_schema_content_c2(_x_0,_x_1,_fields_0) {
  return (_x_2) => {
    return $Result_bind($$annotation_schema_field_5(_fields_0, "references"), run_clo($annotation_schema_content_c3(_x_2,_x_0,_x_1)));
  }
}
function $annotation_schema_content_c3(_x_2,_x_0,_x_1) {
  return (_x_3) => {
    return $Result_pure({$: "Content", "text": _x_0, "tags": _x_1, "targets": _x_2, "references": _x_3});
  }
}
function $annotation_schema_audit(_fields_0) {
  return $Result_bind($$annotation_schema_field_0(_fields_0, "created"), run_clo($annotation_schema_audit_c0(_fields_0)));
}

function $annotation_schema_audit_c0(_fields_0) {
  return (_x_0) => {
    return $Result_bind($$annotation_schema_field_0(_fields_0, "updated"), run_clo($annotation_schema_audit_c1(_fields_0,_x_0)));
  }
}
function $annotation_schema_audit_c1(_fields_0,_x_0) {
  return (_x_1) => {
    return $Result_bind($$annotation_schema_field_0(_fields_0, "uri"), run_clo($annotation_schema_audit_c2(_x_1,_x_0)));
  }
}
function $annotation_schema_audit_c2(_x_1,_x_0) {
  return (_x_2) => {
    return $Result_pure({$: "Audit", "created": _x_0, "updated": _x_1, "uri": _x_2});
  }
}
function $annotation_schema_visibility(_fields_0) {
  return $Result_bind($$annotation_schema_field_11(_fields_0, "hidden"), run_clo($annotation_schema_visibility_c0(_fields_0)));
}

function $annotation_schema_visibility_c0(_fields_0) {
  return (_x_0) => {
    return $Result_bind($$annotation_schema_field_11(_fields_0, "flagged"), run_clo($annotation_schema_visibility_c1(_fields_0,_x_0)));
  }
}
function $annotation_schema_visibility_c1(_fields_0,_x_0) {
  return (_x_1) => {
    return $Result_bind($$annotation_schema_field_12(_fields_0, "moderation"), run_clo($annotation_schema_visibility_c2(_x_1,_x_0)));
  }
}
function $annotation_schema_visibility_c2(_x_1,_x_0) {
  return (_x_2) => {
    return $Result_pure({$: "Visibility", "hidden": _x_0, "flagged": _x_1, "moderation": _x_2});
  }
}
function $annotation_schema_annotation(_value_0) {
  return $Result_bind($$annotation_schema_object(_value_0), run_clo($annotation_schema_annotation_c0()));
}

function $annotation_schema_annotation_c0() {
  return (_x_0) => {
    return $Result_bind($$annotation_schema_identity(_x_0), run_clo($annotation_schema_annotation_c1(_x_0)));
  }
}
function $annotation_schema_annotation_c1(_x_0) {
  return (_x_1) => {
    return $Result_bind($$annotation_schema_content(_x_0), run_clo($annotation_schema_annotation_c2(_x_1,_x_0)));
  }
}
function $annotation_schema_annotation_c2(_x_1,_x_0) {
  return (_x_2) => {
    return $Result_bind($$annotation_schema_field_13(_x_0, "document"), run_clo($annotation_schema_annotation_c3(_x_1,_x_2,_x_0)));
  }
}
function $annotation_schema_annotation_c3(_x_1,_x_2,_x_0) {
  return (_x_3) => {
    return $Result_bind($$annotation_schema_audit(_x_0), run_clo($annotation_schema_annotation_c4(_x_1,_x_3,_x_2,_x_0)));
  }
}
function $annotation_schema_annotation_c4(_x_1,_x_3,_x_2,_x_0) {
  return (_x_4) => {
    return $Result_bind($$annotation_schema_visibility(_x_0), run_clo($annotation_schema_annotation_c5(_x_1,_x_3,_x_2,_x_4,_x_0)));
  }
}
function $annotation_schema_annotation_c5(_x_1,_x_3,_x_2,_x_4,_x_0) {
  return (_x_5) => {
    return $Result_bind($$annotation_schema_field_14(_x_0, "links"), run_clo($annotation_schema_annotation_c6(_x_1,_x_3,_x_5,_x_2,_x_4,_x_0)));
  }
}
function $annotation_schema_annotation_c6(_x_1,_x_3,_x_5,_x_2,_x_4,_x_0) {
  return (_x_6) => {
    return $Result_pure({$: "AnnotationFields", "identity": _x_1, "content": _x_2, "document": _x_3, "audit": _x_4, "visibility": _x_5, "links": _x_6, "extensions": $$annotation_schema_extensions(_x_0, {$: "Con", "head": "id", "tail": {$: "Con", "head": "group", "tail": {$: "Con", "head": "user", "tail": {$: "Con", "head": "permissions", "tail": {$: "Con", "head": "user_info", "tail": {$: "Con", "head": "text", "tail": {$: "Con", "head": "tags", "tail": {$: "Con", "head": "target", "tail": {$: "Con", "head": "references", "tail": {$: "Con", "head": "document", "tail": {$: "Con", "head": "created", "tail": {$: "Con", "head": "updated", "tail": {$: "Con", "head": "uri", "tail": {$: "Con", "head": "hidden", "tail": {$: "Con", "head": "flagged", "tail": {$: "Con", "head": "moderation", "tail": {$: "Con", "head": "links", "tail": {$: "Nil"}}}}}}}}}}}}}}}}}})});
  }
}
function $annotation_json_pairs(_fields_0) {
  if (_fields_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _fields_0["head"];
    const _key_0 = _t_0["key"];
    const _value_0 = _t_0["value"];
    const _rest_0 = _fields_0["tail"];
    return {$: "Con", "head": {$: "JsonPair", "key": _key_0, "value": _value_0}, "tail": $$annotation_json_pairs(_rest_0)};
  }
}

function $annotation_json_object(_fields_0) {
  return {$: "JObject", "members": $$annotation_json_pairs(_fields_0)};
}

function $annotation_json_append(_xs_0, _ys_0) {
  return $List_append(_xs_0, _ys_0);
}

function $annotation_json_text(_value_0) {
  return {$: "JString", "value": _value_0};
}

function $annotation_json_number(_value_0) {
  return {$: "JNumber", "value": _value_0};
}

function $annotation_json_boolean(_value_0) {
  return {$: "JBool", "value": _value_0};
}

function $annotation_json_texts(_values_0) {
  if (_values_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _h_0 = _values_0["head"];
    const _t_0 = _values_0["tail"];
    return {$: "Con", "head": {$: "JString", "value": _h_0}, "tail": $$annotation_json_texts(_t_0)};
  }
}

function $annotation_json_strings(_values_0) {
  return {$: "JArray", "items": $$annotation_json_texts(_values_0)};
}

function $annotation_json_nullable_text(_value_0) {
  return $annotation_json_nullable_0(_value_0);
}

function $annotation_json_offset(_value_0) {
  const _n_0 = _value_0["number"];
  return {$: "JNumber", "value": _n_0};
}

function $annotation_json_selector(_value_0) {
  if (_value_0.$ === "QuoteSelector") {
    const _exact_0 = _value_0["exact"];
    const _prefix_0 = _value_0["prefix"];
    const _suffix_0 = _value_0["suffix"];
    const _extra_0 = _value_0["extensions"];
    return $annotation_json_object({$: "Con", "head": {$: "Member", "key": "type", "value": {$: "JString", "value": "TextQuoteSelector"}}, "tail": {$: "Con", "head": {$: "Member", "key": "exact", "value": {$: "JString", "value": _exact_0}}, "tail": $$annotation_json_field_0("prefix", _prefix_0, $$annotation_json_field_0("suffix", _suffix_0, _extra_0))}});
  } else if (_value_0.$ === "PositionSelector") {
    const _start_0 = _value_0["start"];
    const _end_0 = _value_0["end"];
    const _extra_1 = _value_0["extensions"];
    return $annotation_json_object({$: "Con", "head": {$: "Member", "key": "type", "value": {$: "JString", "value": "TextPositionSelector"}}, "tail": {$: "Con", "head": {$: "Member", "key": "start", "value": $$annotation_json_offset(_start_0)}, "tail": {$: "Con", "head": {$: "Member", "key": "end", "value": $$annotation_json_offset(_end_0)}, "tail": _extra_1}}});
  } else if (_value_0.$ === "DomRangeSelector") {
    const _sc_0 = _value_0["startContainer"];
    const _so_0 = _value_0["startOffset"];
    const _ec_0 = _value_0["endContainer"];
    const _eo_0 = _value_0["endOffset"];
    const _extra_2 = _value_0["extensions"];
    return $annotation_json_object({$: "Con", "head": {$: "Member", "key": "type", "value": {$: "JString", "value": "RangeSelector"}}, "tail": {$: "Con", "head": {$: "Member", "key": "startContainer", "value": {$: "JString", "value": _sc_0}}, "tail": {$: "Con", "head": {$: "Member", "key": "startOffset", "value": $$annotation_json_offset(_so_0)}, "tail": {$: "Con", "head": {$: "Member", "key": "endContainer", "value": {$: "JString", "value": _ec_0}}, "tail": {$: "Con", "head": {$: "Member", "key": "endOffset", "value": $$annotation_json_offset(_eo_0)}, "tail": _extra_2}}}}});
  } else {
    const _members_0 = _value_0["members"];
    return $annotation_json_object(_members_0);
  }
}

function $annotation_json_selector_items(_values_0) {
  if (_values_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _h_0 = _values_0["head"];
    const _rest_0 = _values_0["tail"];
    return {$: "Con", "head": $$annotation_json_selector(_h_0), "tail": $$annotation_json_selector_items(_rest_0)};
  }
}

function $annotation_json_selectors(_values_0) {
  return {$: "JArray", "items": $$annotation_json_selector_items(_values_0)};
}

function $annotation_json_target(_value_0) {
  const _source_0 = _value_0["source"];
  const _selected_0 = _value_0["selectors"];
  const _extra_0 = _value_0["extensions"];
  return $annotation_json_object({$: "Con", "head": {$: "Member", "key": "source", "value": {$: "JString", "value": _source_0}}, "tail": $$annotation_json_field_1("selector", _selected_0, _extra_0)});
}

function $annotation_json_target_items(_values_0) {
  if (_values_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _h_0 = _values_0["head"];
    const _rest_0 = _values_0["tail"];
    return {$: "Con", "head": $$annotation_json_target(_h_0), "tail": $$annotation_json_target_items(_rest_0)};
  }
}

function $annotation_json_targets(_values_0) {
  return {$: "JArray", "items": $$annotation_json_target_items(_values_0)};
}

function $annotation_json_title(_value_0) {
  if (_value_0.$ === "TitleText") {
    const _s_0 = _value_0["value"];
    return {$: "JString", "value": _s_0};
  } else {
    const _values_0 = _value_0["values"];
    return $annotation_json_strings(_values_0);
  }
}

function $annotation_json_document_link(_value_0) {
  const _href_0 = _value_0["href"];
  const _rel_0 = _value_0["rel"];
  const _mediaType_0 = _value_0["mediaType"];
  const _extra_0 = _value_0["extensions"];
  return $annotation_json_object({$: "Con", "head": {$: "Member", "key": "href", "value": {$: "JString", "value": _href_0}}, "tail": $$annotation_json_field_0("rel", _rel_0, $$annotation_json_field_0("type", _mediaType_0, _extra_0))});
}

function $annotation_json_link_items(_values_0) {
  if (_values_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _h_0 = _values_0["head"];
    const _rest_0 = _values_0["tail"];
    return {$: "Con", "head": $$annotation_json_document_link(_h_0), "tail": $$annotation_json_link_items(_rest_0)};
  }
}

function $annotation_json_document_links(_values_0) {
  return {$: "JArray", "items": $$annotation_json_link_items(_values_0)};
}

function $annotation_json_metadata_items(_values_0) {
  if (_values_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _values_0["head"];
    const _key_0 = _t_0["key"];
    const _values_1 = _t_0["values"];
    const _rest_0 = _values_0["tail"];
    return {$: "Con", "head": {$: "Member", "key": _key_0, "value": $$annotation_json_strings(_values_1)}, "tail": $$annotation_json_metadata_items(_rest_0)};
  }
}

function $annotation_json_metadata(_values_0) {
  return $annotation_json_object($$annotation_json_metadata_items(_values_0));
}

function $annotation_json_web(_value_0, _tail_0) {
  const _dc_0 = _value_0["dc"];
  const _eprints_0 = _value_0["eprints"];
  const _facebook_0 = _value_0["facebook"];
  const _highwire_0 = _value_0["highwire"];
  const _prism_0 = _value_0["prism"];
  const _twitter_0 = _value_0["twitter"];
  return $annotation_json_field_2("dc", _dc_0, $$annotation_json_field_2("eprints", _eprints_0, $$annotation_json_field_2("facebook", _facebook_0, $$annotation_json_field_2("highwire", _highwire_0, $$annotation_json_field_2("prism", _prism_0, $$annotation_json_field_2("twitter", _twitter_0, _tail_0))))));
}

function $annotation_json_document(_value_0) {
  const _heading_0 = _value_0["title"];
  const _docLinks_0 = _value_0["links"];
  const _fingerprint_0 = _value_0["fingerprint"];
  const _favicon_0 = _value_0["favicon"];
  const _namespaces_0 = _value_0["web"];
  const _extra_0 = _value_0["extensions"];
  return $annotation_json_object($$annotation_json_field_3("title", _heading_0, $$annotation_json_field_4("link", _docLinks_0, $$annotation_json_field_0("documentFingerprint", _fingerprint_0, $$annotation_json_field_0("favicon", _favicon_0, $$annotation_json_web(_namespaces_0, _extra_0))))));
}

function $annotation_json_permissions(_value_0) {
  const _readers_0 = _value_0["read"];
  const _editors_0 = _value_0["update"];
  const _deleters_0 = _value_0["delete"];
  const _extra_0 = _value_0["extensions"];
  return $annotation_json_object($$annotation_json_field_5("read", _readers_0, $$annotation_json_field_5("update", _editors_0, $$annotation_json_field_5("delete", _deleters_0, _extra_0))));
}

function $annotation_json_user_info(_value_0) {
  const _display_0 = _value_0["displayName"];
  const _extra_0 = _value_0["extensions"];
  return $annotation_json_object($$annotation_json_field_6("display_name", _display_0, _extra_0));
}

function $annotation_json_nullable_user_info(_value_0) {
  return $annotation_json_nullable_1(_value_0);
}

function $annotation_json_links(_value_0) {
  const _html_0 = _value_0["html"];
  const _context_0 = _value_0["incontext"];
  const _json_0 = _value_0["json"];
  const _extra_0 = _value_0["extensions"];
  return $annotation_json_object($$annotation_json_field_0("html", _html_0, $$annotation_json_field_0("incontext", _context_0, $$annotation_json_field_0("json", _json_0, _extra_0))));
}

function $annotation_json_moderation(_value_0) {
  const _count_0 = _value_0["flagCount"];
  const _extra_0 = _value_0["extensions"];
  return $annotation_json_object($$annotation_json_field_7("flagCount", _count_0, _extra_0));
}

function $annotation_json_identity(_value_0, _tail_0) {
  const _id_0 = _value_0["id"];
  const _group_0 = _value_0["group"];
  const _user_0 = _value_0["user"];
  const _perms_0 = _value_0["permissions"];
  const _info_0 = _value_0["userInfo"];
  return $annotation_json_field_0("id", _id_0, $$annotation_json_field_0("group", _group_0, $$annotation_json_field_0("user", _user_0, $$annotation_json_field_8("permissions", _perms_0, $$annotation_json_field_9("user_info", _info_0, _tail_0)))));
}

function $annotation_json_content(_value_0, _tail_0) {
  const _comment_0 = _value_0["text"];
  const _tags_0 = _value_0["tags"];
  const _selected_0 = _value_0["targets"];
  const _refs_0 = _value_0["references"];
  return $annotation_json_field_0("text", _comment_0, $$annotation_json_field_5("tags", _tags_0, $$annotation_json_field_10("target", _selected_0, $$annotation_json_field_5("references", _refs_0, _tail_0))));
}

function $annotation_json_audit(_value_0, _tail_0) {
  const _created_0 = _value_0["created"];
  const _updated_0 = _value_0["updated"];
  const _uri_0 = _value_0["uri"];
  return $annotation_json_field_0("created", _created_0, $$annotation_json_field_0("updated", _updated_0, $$annotation_json_field_0("uri", _uri_0, _tail_0)));
}

function $annotation_json_visibility(_value_0, _tail_0) {
  const _hidden_0 = _value_0["hidden"];
  const _flagged_0 = _value_0["flagged"];
  const _mod_0 = _value_0["moderation"];
  return $annotation_json_field_11("hidden", _hidden_0, $$annotation_json_field_11("flagged", _flagged_0, $$annotation_json_field_12("moderation", _mod_0, _tail_0)));
}

function $annotation_json_annotation(_value_0) {
  const _ident_0 = _value_0["identity"];
  const _data_0 = _value_0["content"];
  const _doc_0 = _value_0["document"];
  const _times_0 = _value_0["audit"];
  const _flags_0 = _value_0["visibility"];
  const _urls_0 = _value_0["links"];
  const _extra_0 = _value_0["extensions"];
  return $annotation_json_object($$annotation_json_identity(_ident_0, $$annotation_json_content(_data_0, $$annotation_json_field_13("document", _doc_0, $$annotation_json_audit(_times_0, $$annotation_json_visibility(_flags_0, $$annotation_json_field_14("links", _urls_0, _extra_0)))))));
}

function $annotation_contract_get(_field_0, _fallback_0) {
  if (_field_0.$ === "AbsentField") {
    return _fallback_0;
  } else {
    const _value_0 = _field_0["value"];
    return _value_0;
  }
}

function $annotation_contract_prefer(_overlay_0, _original_0) {
  if (_overlay_0.$ === "AbsentField") {
    return _original_0;
  } else {
    const _value_0 = _overlay_0["value"];
    return {$: "PresentField", "value": _value_0};
  }
}

function $annotation_contract_empty_links() {
  return {$: "Links", "html": {$: "AbsentField"}, "incontext": {$: "AbsentField"}, "json": {$: "AbsentField"}, "extensions": {$: "Nil"}};
}

function $annotation_contract_local_permissions() {
  return {$: "Permissions", "read": {$: "PresentField", "value": {$: "Con", "head": "Obsidian User", "tail": {$: "Nil"}}}, "update": {$: "PresentField", "value": {$: "Con", "head": "Obsidian User", "tail": {$: "Nil"}}}, "delete": {$: "PresentField", "value": {$: "Con", "head": "Obsidian User", "tail": {$: "Nil"}}}, "extensions": {$: "Nil"}};
}

function $annotation_contract_local_user_info() {
  return {$: "NonNullField", "value": {$: "UserInfo", "displayName": {$: "PresentField", "value": {$: "NonNullField", "value": "Obsidian User"}}, "extensions": {$: "Nil"}}};
}

function $annotation_contract_input(_request_0) {
  if (_request_0.$ === "CreateRequest") {
    const _fields_0 = _request_0["input"];
    return _fields_0;
  } else {
    const _fields_1 = _request_0["input"];
    return _fields_1;
  }
}

function $annotation_contract_id_field(_value_0, _fresh_0) {
  if (_value_0.$ === "AbsentField") {
    return _fresh_0;
  } else {
    const _t_0 = _value_0["value"];
    if (_t_0 === "") {
      return _fresh_0;
    } else {
      const _h_0 = _t_0.slice(0, char_len(_t_0));
      const _t_1 = _t_0.slice(char_len(_t_0));
      return (_h_0 + _t_1);
    }
  }
}

function $annotation_contract_effective_id(_fields_0, _fresh_0) {
  const _t_0 = _fields_0["identity"];
  const _id_0 = _t_0["id"];
  return $annotation_contract_id_field(_id_0, _fresh_0);
}

function $annotation_contract_normalize_write(_fields_0, _id_0) {
  const _t_0 = _fields_0["identity"];
  const _group_0 = _t_0["group"];
  const _user_0 = _t_0["user"];
  const _perms_0 = _t_0["permissions"];
  const _info_0 = _t_0["userInfo"];
  const _data_0 = _fields_0["content"];
  const _doc_0 = _fields_0["document"];
  const _audit_0 = _fields_0["audit"];
  const _t_1 = _fields_0["visibility"];
  const _hidden_0 = _t_1["hidden"];
  const _mod_0 = _t_1["moderation"];
  const _links_0 = _fields_0["links"];
  const _extra_0 = _fields_0["extensions"];
  return {$: "AnnotationFields", "identity": {$: "Identity", "id": {$: "PresentField", "value": _id_0}, "group": _group_0, "user": _user_0, "permissions": _perms_0, "userInfo": _info_0}, "content": _data_0, "document": _doc_0, "audit": _audit_0, "visibility": {$: "Visibility", "hidden": _hidden_0, "flagged": {$: "PresentField", "value": false}, "moderation": _mod_0}, "links": _links_0, "extensions": _extra_0};
}

function $annotation_contract_strip_text(_value_0) {
  if (_value_0.$ === "PresentField") {
    const _t_0 = _value_0["value"];
    if (_t_0 === "") {
      return {$: "AbsentField"};
    } else {
      return {$: "PresentField", "value": _t_0};
    }
  } else {
    return _value_0;
  }
}

function $annotation_contract_strip_list(_value_0) {
  if (_value_0.$ === "PresentField") {
    const _t_0 = _value_0["value"];
    if (_t_0.$ === "Nil") {
      return {$: "AbsentField"};
    } else {
      return {$: "PresentField", "value": _t_0};
    }
  } else {
    return _value_0;
  }
}

function $annotation_contract_strip_false(_value_0) {
  if (_value_0.$ === "PresentField") {
    const _t_0 = _value_0["value"];
    if (!_t_0) {
      return {$: "AbsentField"};
    } else {
      return {$: "PresentField", "value": _t_0};
    }
  } else {
    return _value_0;
  }
}

function $annotation_contract_strip_links(_value_0) {
  if (_value_0.$ === "PresentField") {
    const _t_0 = _value_0["value"];
    const _t_1 = _t_0["html"];
    if (_t_1.$ === "AbsentField") {
      const _t_2 = _t_0["incontext"];
      if (_t_2.$ === "AbsentField") {
        const _t_3 = _t_0["json"];
        if (_t_3.$ === "AbsentField") {
          const _t_4 = _t_0["extensions"];
          if (_t_4.$ === "Nil") {
            return {$: "AbsentField"};
          } else {
            return {$: "PresentField", "value": {$: "Links", "html": {$: "AbsentField"}, "incontext": {$: "AbsentField"}, "json": {$: "AbsentField"}, "extensions": _t_4}};
          }
        } else {
          const _7_0 = _t_0["extensions"];
          return {$: "PresentField", "value": {$: "Links", "html": {$: "AbsentField"}, "incontext": {$: "AbsentField"}, "json": _t_3, "extensions": _7_0}};
        }
      } else {
        const _6_0 = _t_0["json"];
        const _7_1 = _t_0["extensions"];
        return {$: "PresentField", "value": {$: "Links", "html": {$: "AbsentField"}, "incontext": _t_2, "json": _6_0, "extensions": _7_1}};
      }
    } else {
      const _5_0 = _t_0["incontext"];
      const _6_1 = _t_0["json"];
      const _7_2 = _t_0["extensions"];
      return {$: "PresentField", "value": {$: "Links", "html": _t_1, "incontext": _5_0, "json": _6_1, "extensions": _7_2}};
    }
  } else {
    return _value_0;
  }
}

function $annotation_contract_store(_fields_0) {
  const _t_0 = _fields_0["content"];
  const _comment_0 = _t_0["text"];
  const _targets_0 = _t_0["targets"];
  const _refs_0 = _t_0["references"];
  const _doc_0 = _fields_0["document"];
  const _audit_0 = _fields_0["audit"];
  const _t_1 = _fields_0["visibility"];
  const _hidden_0 = _t_1["hidden"];
  const _flagged_0 = _t_1["flagged"];
  const _mod_0 = _t_1["moderation"];
  const _links_0 = _fields_0["links"];
  const _extra_0 = _fields_0["extensions"];
  return {$: "StoredAnnotation", "fields": {$: "AnnotationFields", "identity": {$: "Identity", "id": {$: "AbsentField"}, "group": {$: "AbsentField"}, "user": {$: "AbsentField"}, "permissions": {$: "AbsentField"}, "userInfo": {$: "AbsentField"}}, "content": {$: "Content", "text": $$annotation_contract_strip_text(_comment_0), "tags": {$: "AbsentField"}, "targets": $$annotation_contract_strip_list(_targets_0), "references": _refs_0}, "document": _doc_0, "audit": _audit_0, "visibility": {$: "Visibility", "hidden": $$annotation_contract_strip_false(_hidden_0), "flagged": $$annotation_contract_strip_false(_flagged_0), "moderation": _mod_0}, "links": $$annotation_contract_strip_links(_links_0), "extensions": _extra_0}};
}

function $annotation_contract_plan(_request_0, _fresh_0) {
  const _id_0 = $$annotation_contract_effective_id($$annotation_contract_input(_request_0), _fresh_0);
  const _normalized_0 = $$annotation_contract_normalize_write($$annotation_contract_input(_request_0), _id_0);
  return {$: "WritePlan", "id": _id_0, "response": {$: "WriteResponse", "fields": _normalized_0}, "stored": $$annotation_contract_store(_normalized_0)};
}

function $annotation_contract_write_tags(_request_0, _present_0) {
  if (_present_0.$ === "AbsentField") {
    return {$: "Fail", "error": "write request requires tags array"};
  } else {
    return {$: "Done", "value": _request_0};
  }
}

function $annotation_contract_validate_fields(_request_0, _fields_0) {
  const _t_0 = _fields_0["content"];
  const _tags_0 = _t_0["tags"];
  return $annotation_contract_write_tags(_request_0, _tags_0);
}

function $annotation_contract_validate_write(_request_0) {
  return $annotation_contract_validate_fields(_request_0, $$annotation_contract_input(_request_0));
}

function $annotation_contract_internal_member(_head_0, _tail_0, _internal_0) {
  if (_internal_0) {
    return _tail_0;
  } else {
    return {$: "Con", "head": _head_0, "tail": _tail_0};
  }
}

function $annotation_contract_wire_members(_fields_0) {
  if (_fields_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _t_0 = _fields_0["head"];
    const _key_0 = _t_0["key"];
    const _value_0 = _t_0["value"];
    const _rest_0 = _fields_0["tail"];
    return $annotation_contract_internal_member({$: "JsonPair", "key": _key_0, "value": _value_0}, $$annotation_contract_wire_members(_rest_0), $$String_starts_with(_key_0, "$"));
  }
}

function $annotation_contract_wire(_value_0) {
  if (_value_0.$ === "JObject") {
    const _fields_0 = _value_0["members"];
    return {$: "JObject", "members": $$annotation_contract_wire_members(_fields_0)};
  } else {
    return _value_0;
  }
}

function $annotation_contract_decode_create(_value_0) {
  return $Result_bind($$annotation_schema_annotation($$annotation_contract_wire(_value_0)), run_clo($annotation_contract_decode_create_c0()));
}

function $annotation_contract_decode_create_c0() {
  return (_x_0) => {
    return $annotation_contract_validate_write({$: "CreateRequest", "input": _x_0});
  }
}
function $annotation_contract_decode_update(_path_0, _value_0) {
  return $Result_bind($$annotation_schema_annotation($$annotation_contract_wire(_value_0)), run_clo($annotation_contract_decode_update_c0(_path_0)));
}

function $annotation_contract_decode_update_c0(_path_0) {
  return (_x_0) => {
    return $annotation_contract_validate_write({$: "UpdateRequest", "pathId": _path_0, "input": _x_0});
  }
}
function $annotation_contract_quote(_selector_0, _visible_0) {
  if (_selector_0.$ === "QuoteSelector") {
    const _exact_0 = _selector_0["exact"];
    const _prefix_0 = _selector_0["prefix"];
    const _suffix_0 = _selector_0["suffix"];
    const _extra_0 = _selector_0["extensions"];
    const _pre_0 = _visible_0["prefix"];
    const _post_0 = _visible_0["suffix"];
    return {$: "QuoteSelector", "exact": _exact_0, "prefix": $$annotation_contract_prefer(_pre_0, _prefix_0), "suffix": $$annotation_contract_prefer(_post_0, _suffix_0), "extensions": _extra_0};
  } else {
    return _selector_0;
  }
}

function $annotation_contract_quote_list(_selectors_0, _visible_0) {
  if (_selectors_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _head_0 = _selectors_0["head"];
    const _rest_0 = _selectors_0["tail"];
    return {$: "Con", "head": $$annotation_contract_quote(_head_0, _visible_0), "tail": $$annotation_contract_quote_list(_rest_0, _visible_0)};
  }
}

function $annotation_contract_target_quote(_target_0, _visible_0) {
  const _source_0 = _target_0["source"];
  const _t_0 = _target_0["selectors"];
  if (_t_0.$ === "AbsentField") {
    const _extra_0 = _target_0["extensions"];
    return {$: "Target", "source": _source_0, "selectors": {$: "AbsentField"}, "extensions": _extra_0};
  } else {
    const _selectors_0 = _t_0["value"];
    const _extra_1 = _target_0["extensions"];
    return {$: "Target", "source": _source_0, "selectors": {$: "PresentField", "value": $$annotation_contract_quote_list(_selectors_0, _visible_0)}, "extensions": _extra_1};
  }
}

function $annotation_contract_first_target(_targets_0, _visible_0) {
  if (_targets_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _head_0 = _targets_0["head"];
    const _rest_0 = _targets_0["tail"];
    return {$: "Con", "head": $$annotation_contract_target_quote(_head_0, _visible_0), "tail": _rest_0};
  }
}

function $annotation_contract_load(_anchor_0, _stored_0, _visible_0) {
  const _t_0 = _stored_0["fields"];
  const _t_1 = _t_0["identity"];
  const _id_0 = _t_1["id"];
  const _user_0 = _t_1["user"];
  const _perms_0 = _t_1["permissions"];
  const _info_0 = _t_1["userInfo"];
  const _t_2 = _t_0["content"];
  const _comment_0 = _t_2["text"];
  const _tags_0 = _t_2["tags"];
  const _targets_0 = _t_2["targets"];
  const _refs_0 = _t_2["references"];
  const _doc_0 = _t_0["document"];
  const _audit_0 = _t_0["audit"];
  const _t_3 = _t_0["visibility"];
  const _hidden_0 = _t_3["hidden"];
  const _flagged_0 = _t_3["flagged"];
  const _mod_0 = _t_3["moderation"];
  const _links_0 = _t_0["links"];
  const _extra_0 = _t_0["extensions"];
  const _visible_comment_0 = _visible_0["comment"];
  const _visible_tags_0 = _visible_0["tags"];
  const _context_0 = _visible_0["quote"];
  return {$: "LoadedAnnotation", "id": $$annotation_contract_get(_id_0, _anchor_0), "text": $$annotation_contract_get($$annotation_contract_prefer(_visible_comment_0, _comment_0), ""), "tags": $$annotation_contract_get($$annotation_contract_prefer(_visible_tags_0, _tags_0), {$: "Nil"}), "targets": $$annotation_contract_first_target($$annotation_contract_get(_targets_0, {$: "Nil"}), _context_0), "group": "__world__", "user": $$annotation_contract_get(_user_0, "Obsidian User"), "permissions": $$annotation_contract_get(_perms_0, $$annotation_contract_local_permissions()), "userInfo": $$annotation_contract_get(_info_0, $$annotation_contract_local_user_info()), "hidden": $$annotation_contract_get(_hidden_0, false), "flagged": $$annotation_contract_get(_flagged_0, false), "links": $$annotation_contract_get(_links_0, $$annotation_contract_empty_links()), "document": _doc_0, "audit": _audit_0, "references": _refs_0, "moderation": _mod_0, "extensions": _extra_0};
}

function $annotation_contract_loaded_fields(_value_0) {
  const _id_0 = _value_0["id"];
  const _text_0 = _value_0["text"];
  const _tags_0 = _value_0["tags"];
  const _targets_0 = _value_0["targets"];
  const _group_0 = _value_0["group"];
  const _user_0 = _value_0["user"];
  const _perms_0 = _value_0["permissions"];
  const _info_0 = _value_0["userInfo"];
  const _hidden_0 = _value_0["hidden"];
  const _flagged_0 = _value_0["flagged"];
  const _links_0 = _value_0["links"];
  const _doc_0 = _value_0["document"];
  const _audit_0 = _value_0["audit"];
  const _refs_0 = _value_0["references"];
  const _mod_0 = _value_0["moderation"];
  const _extra_0 = _value_0["extensions"];
  return {$: "AnnotationFields", "identity": {$: "Identity", "id": {$: "PresentField", "value": _id_0}, "group": {$: "PresentField", "value": _group_0}, "user": {$: "PresentField", "value": _user_0}, "permissions": {$: "PresentField", "value": _perms_0}, "userInfo": {$: "PresentField", "value": _info_0}}, "content": {$: "Content", "text": {$: "PresentField", "value": _text_0}, "tags": {$: "PresentField", "value": _tags_0}, "targets": {$: "PresentField", "value": _targets_0}, "references": _refs_0}, "document": _doc_0, "audit": _audit_0, "visibility": {$: "Visibility", "hidden": {$: "PresentField", "value": _hidden_0}, "flagged": {$: "PresentField", "value": _flagged_0}, "moderation": _mod_0}, "links": {$: "PresentField", "value": _links_0}, "extensions": _extra_0};
}

function $annotation_visible_cut_go($0, $1, $2, $3) {
  for (;;) {
    {
      const _source_0 = $0;
      const _marker_0 = $1;
      const _before_0 = $2;
      const _matched_0 = $3;
      if (_source_0 === "") {
        if (_matched_0) {
          return {$: "Some", "value": {$: "Cut", "before": _before_0, "after": ""}};
        } else {
          return {$: "None"};
        }
      } else {
        const _h_0 = _source_0.slice(0, char_len(_source_0));
        const _rest_0 = _source_0.slice(char_len(_source_0));
        if (_matched_0) {
          return {$: "Some", "value": {$: "Cut", "before": _before_0, "after": $$String_drop((_h_0 + _rest_0), [...str_out(_marker_0)].length)}};
        } else {
          const _x_0 = (_h_0 + "");
          $0 = _rest_0;
          $1 = _marker_0;
          $2 = (_before_0 + _x_0);
          $3 = $$String_starts_with(_rest_0, _marker_0);
          continue;
        }
      }
    }
  }
}

function $annotation_visible_cut_exact(_source_0, _marker_0) {
  return $annotation_visible_cut_go(_source_0, _marker_0, "", $$String_starts_with(_source_0, _marker_0));
}

function $annotation_visible_cut_found(_source_0, _marker_0, _found_0) {
  if (!_found_0) {
    return {$: "None"};
  } else {
    return $annotation_visible_cut_exact(_source_0, _marker_0);
  }
}

function $annotation_visible_cut(_source_0, _marker_0) {
  return $annotation_visible_cut_found(_source_0, _marker_0, string_contains(_source_0, _marker_0));
}

function $annotation_visible_after(_result_0) {
  if (_result_0.$ === "None") {
    return {$: "AbsentField"};
  } else {
    const _t_0 = _result_0["value"];
    const _tail_0 = _t_0["after"];
    return {$: "PresentField", "value": _tail_0};
  }
}

function $annotation_visible_context_cut(_result_0) {
  if (_result_0.$ === "None") {
    return {$: "VisibleQuote", "prefix": {$: "AbsentField"}, "suffix": {$: "AbsentField"}};
  } else {
    const _t_0 = _result_0["value"];
    const _prefix_0 = _t_0["before"];
    const _highlight_0 = _t_0["after"];
    return {$: "VisibleQuote", "prefix": $$annotation_visible_after($$annotation_visible_cut(_prefix_0, "%%PREFIX%%")), "suffix": $$annotation_visible_after($$annotation_visible_cut(_highlight_0, "%%POSTFIX%%"))};
  }
}

function $annotation_visible_content_exact(_display_0) {
  const _trimmed_0 = $$String_trim(_display_0);
  return $String_reverse($$String_drop($$String_reverse($$String_drop(_trimmed_0, 1)), 1));
}

function $annotation_visible_context_cut_exact(_result_0) {
  if (_result_0.$ === "None") {
    return {$: "VisibleQuote", "prefix": {$: "AbsentField"}, "suffix": {$: "AbsentField"}};
  } else {
    const _t_0 = _result_0["value"];
    const _prefix_0 = _t_0["before"];
    const _highlight_0 = _t_0["after"];
    return {$: "VisibleQuote", "prefix": $$annotation_visible_after($$annotation_visible_cut_exact(_prefix_0, "%%PREFIX%%")), "suffix": $$annotation_visible_after($$annotation_visible_cut_exact(_highlight_0, "%%POSTFIX%%"))};
  }
}

function $annotation_visible_context_exact(_display_0) {
  return $annotation_visible_context_cut_exact($$annotation_visible_cut_exact($$annotation_visible_content_exact(_display_0), "%%HIGHLIGHT%%"));
}

function $annotation_visible_marks(_text_0, _marker_0) {
  if (_text_0 !== "") {
    const _t_0 = _text_0.slice(0, char_len(_text_0));
    const _t_1 = char_code(_t_0);
    if (_t_1 == 37) {
      const _t_2 = _text_0.slice(char_len(_text_0));
      return $String_starts_with(("%" + _t_2), _marker_0);
    } else {
      return false;
    }
  } else {
    return false;
  }
}

function $annotation_visible_cut_mark_go($0, $1, $2, $3) {
  for (;;) {
    {
      const _source_0 = $0;
      const _marker_0 = $1;
      const _before_0 = $2;
      const _matched_0 = $3;
      if (_source_0 === "") {
        if (_matched_0) {
          return {$: "Some", "value": {$: "Cut", "before": _before_0, "after": ""}};
        } else {
          return {$: "None"};
        }
      } else {
        const _h_0 = _source_0.slice(0, char_len(_source_0));
        const _rest_0 = _source_0.slice(char_len(_source_0));
        if (_matched_0) {
          return {$: "Some", "value": {$: "Cut", "before": _before_0, "after": $$String_drop((_h_0 + _rest_0), [...str_out(_marker_0)].length)}};
        } else {
          const _x_0 = (_h_0 + "");
          $0 = _rest_0;
          $1 = _marker_0;
          $2 = (_before_0 + _x_0);
          $3 = $$annotation_visible_marks(_rest_0, _marker_0);
          continue;
        }
      }
    }
  }
}

function $annotation_visible_cut_mark_found(_source_0, _marker_0, _found_0) {
  if (!_found_0) {
    return {$: "None"};
  } else {
    return $annotation_visible_cut_mark_go(_source_0, _marker_0, "", $$annotation_visible_marks(_source_0, _marker_0));
  }
}

function $annotation_visible_cut_mark(_source_0, _marker_0) {
  return $annotation_visible_cut_mark_found(_source_0, _marker_0, string_contains(_source_0, _marker_0));
}

function $annotation_visible_rest_go($0, $1, $2) {
  for (;;) {
    {
      const _source_0 = $0;
      const _marker_0 = $1;
      const _matched_0 = $2;
      if (_source_0 === "") {
        if (_matched_0) {
          return {$: "Some", "value": ""};
        } else {
          return {$: "None"};
        }
      } else {
        const _h_0 = _source_0.slice(0, char_len(_source_0));
        const _rest_0 = _source_0.slice(char_len(_source_0));
        if (_matched_0) {
          return {$: "Some", "value": $$String_drop((_h_0 + _rest_0), [...str_out(_marker_0)].length)};
        } else {
          $0 = _rest_0;
          $1 = _marker_0;
          $2 = $$annotation_visible_marks(_rest_0, _marker_0);
          continue;
        }
      }
    }
  }
}

function $annotation_visible_rest_found(_source_0, _marker_0, _found_0) {
  if (!_found_0) {
    return {$: "None"};
  } else {
    return $annotation_visible_rest_go(_source_0, _marker_0, $$annotation_visible_marks(_source_0, _marker_0));
  }
}

function $annotation_visible_rest_after(_source_0, _marker_0) {
  return $annotation_visible_rest_found(_source_0, _marker_0, string_contains(_source_0, _marker_0));
}

function $annotation_visible_present(_text_0) {
  if (_text_0.$ === "None") {
    return {$: "AbsentField"};
  } else {
    const _value_0 = _text_0["value"];
    return {$: "PresentField", "value": _value_0};
  }
}

function $annotation_visible_head_space(_text_0) {
  if (_text_0 !== "") {
    const _h_0 = _text_0.slice(0, char_len(_text_0));
    return $Char_is_space(_h_0);
  } else {
    return false;
  }
}

function $annotation_visible_blank_go($0, $1) {
  for (;;) {
    {
      const _text_0 = $0;
      const _space_0 = $1;
      if (_text_0 === "") {
        return true;
      } else {
        const _t_0 = _text_0.slice(char_len(_text_0));
        if (_space_0) {
          $0 = _t_0;
          $1 = $$annotation_visible_head_space(_t_0);
          continue;
        } else {
          return false;
        }
      }
    }
  }
}

function $annotation_visible_blank(_text_0) {
  return $annotation_visible_blank_go(_text_0, $$annotation_visible_head_space(_text_0));
}

function $annotation_visible_before_last(_text_0) {
  return $String_reverse($$String_drop($$String_trim_start($$String_reverse(_text_0)), 1));
}

function $annotation_visible_tail_checked(_tail_0, _empty_0) {
  if (_empty_0) {
    return {$: "None"};
  } else {
    return {$: "Some", "value": _tail_0};
  }
}

function $annotation_visible_tail_of(_result_0) {
  if (_result_0.$ === "None") {
    return {$: "None"};
  } else {
    const _tail_0 = _result_0["value"];
    return $annotation_visible_tail_checked(_tail_0, $$annotation_visible_blank(_tail_0));
  }
}

function $annotation_visible_suffix_of(_tail_0) {
  if (_tail_0.$ === "None") {
    return {$: "AbsentField"};
  } else {
    const _text_0 = _tail_0["value"];
    return {$: "PresentField", "value": $$annotation_visible_before_last(_text_0)};
  }
}

function $annotation_visible_context_tail(_prefix_0, _tail_0) {
  if (_tail_0.$ === "None") {
    return {$: "VisibleQuote", "prefix": {$: "AbsentField"}, "suffix": {$: "AbsentField"}};
  } else {
    const _highlight_0 = _tail_0["value"];
    return {$: "VisibleQuote", "prefix": $$annotation_visible_present($$annotation_visible_rest_after(_prefix_0, "%%PREFIX%%")), "suffix": $$annotation_visible_suffix_of($$annotation_visible_tail_of($$annotation_visible_rest_after(_highlight_0, "%%POSTFIX%%")))};
  }
}

function $annotation_visible_context_found(_result_0) {
  if (_result_0.$ === "None") {
    return {$: "VisibleQuote", "prefix": {$: "AbsentField"}, "suffix": {$: "AbsentField"}};
  } else {
    const _t_0 = _result_0["value"];
    const _prefix_0 = _t_0["before"];
    const _tail_0 = _t_0["after"];
    return $annotation_visible_context_tail(_prefix_0, $$annotation_visible_tail_checked(_tail_0, $$annotation_visible_blank(_tail_0)));
  }
}

function $annotation_visible_context_fast(_display_0) {
  return $annotation_visible_context_found($$annotation_visible_cut_mark($$String_drop($$String_trim_start(_display_0), 1), "%%HIGHLIGHT%%"));
}

function $annotation_visible_context(_display_0) {
  return $annotation_visible_context_exact(_display_0);
}

function $annotation_visible_tag_prepend(_value_0, _rest_0) {
  if (_value_0 === "") {
    return _rest_0;
  } else {
    return {$: "Con", "head": _value_0, "tail": _rest_0};
  }
}

function $annotation_visible_tag_items(_values_0) {
  if (_values_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _head_0 = _values_0["head"];
    const _rest_0 = _values_0["tail"];
    return $annotation_visible_tag_prepend($$String_drop($$String_trim(_head_0), 1), $$annotation_visible_tag_items(_rest_0));
  }
}

function $annotation_visible_tags(_raw_0) {
  if (_raw_0.$ === "AbsentField") {
    return {$: "AbsentField"};
  } else {
    const _text_0 = _raw_0["value"];
    return {$: "PresentField", "value": $$annotation_visible_tag_items($$String_split(_text_0, ","))};
  }
}

function $annotation_visible_fields(_display_0, _comment_0, _raw_tags_0) {
  return {$: "VisibleFields", "comment": _comment_0, "tags": $$annotation_visible_tags(_raw_tags_0), "quote": $$annotation_visible_context(_display_0)};
}

function $decode(_value_0) {
  return $annotation_schema_annotation(_value_0);
}

function $encode(_value_0) {
  return $annotation_json_annotation(_value_0);
}

function $create(_value_0) {
  return $annotation_contract_decode_create(_value_0);
}

function $update(_path_0, _value_0) {
  return $annotation_contract_decode_update(_path_0, _value_0);
}

function $plan(_value_0, _fresh_0) {
  return $annotation_contract_plan(_value_0, _fresh_0);
}

function $load(_anchor_0, _value_0, _visible_0) {
  return $annotation_contract_load(_anchor_0, _value_0, _visible_0);
}

function $loaded_fields(_value_0) {
  return $annotation_contract_loaded_fields(_value_0);
}

function $visible_fields(_display_0, _comment_0, _tags_0) {
  return $annotation_visible_fields(_display_0, _comment_0, _tags_0);
}

function $visible_tags(_value_0) {
  return $annotation_visible_tags(_value_0);
}

function $json_null() {
  return {$: "JNull"};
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

function $annotation_schema_array_0(_value_0) {
  if (_value_0.$ === "JArray") {
    const _values_0 = _value_0["items"];
    return $annotation_schema_items_0(_values_0);
  } else {
    return {$: "Fail", "error": "expected array"};
  }
}

function $annotation_schema_nullable_0(_value_0) {
  if (_value_0.$ === "JNull") {
    return {$: "Done", "value": {$: "NullField"}};
  } else {
    return $Result_bind($$annotation_schema_text(_value_0), run_clo($annotation_schema_nullable_0_c0()));
  }
}

function $annotation_schema_nullable_0_c0() {
  return (_x_0) => {
    return $Result_pure({$: "NonNullField", "value": _x_0});
  }
}
function $Result_bind(_r_0, _f_0) {
  if (_r_0.$ === "Fail") {
    const _e_0 = _r_0["error"];
    return {$: "Fail", "error": _e_0};
  } else {
    const _x_0 = _r_0["value"];
    return run_tail(_f_0, _x_0);
  }
}

function $Result_pure(_x_0) {
  return {$: "Done", "value": _x_0};
}

function $annotation_schema_required_0(_fields_0, _key_0) {
  return $annotation_schema_at_field(_key_0, $$annotation_schema_required_value_0($$annotation_schema_member(_fields_0, _key_0)));
}

function $annotation_schema_field_0(_fields_0, _key_0) {
  return $annotation_schema_at_field(_key_0, $$annotation_schema_optional_value_0($$annotation_schema_member(_fields_0, _key_0)));
}

function $annotation_schema_required_1(_fields_0, _key_0) {
  return $annotation_schema_at_field(_key_0, $$annotation_schema_required_value_1($$annotation_schema_member(_fields_0, _key_0)));
}

function $annotation_schema_array_1(_value_0) {
  if (_value_0.$ === "JArray") {
    const _values_0 = _value_0["items"];
    return $annotation_schema_items_1(_values_0);
  } else {
    return {$: "Fail", "error": "expected array"};
  }
}

function $annotation_schema_field_1(_fields_0, _key_0) {
  return $annotation_schema_at_field(_key_0, $$annotation_schema_optional_value_1($$annotation_schema_member(_fields_0, _key_0)));
}

function $annotation_schema_array_2(_value_0) {
  if (_value_0.$ === "JArray") {
    const _values_0 = _value_0["items"];
    return $annotation_schema_items_2(_values_0);
  } else {
    return {$: "Fail", "error": "expected array"};
  }
}

function $annotation_schema_array_3(_value_0) {
  if (_value_0.$ === "JArray") {
    const _values_0 = _value_0["items"];
    return $annotation_schema_items_3(_values_0);
  } else {
    return {$: "Fail", "error": "expected array"};
  }
}

function $annotation_schema_field_2(_fields_0, _key_0) {
  return $annotation_schema_at_field(_key_0, $$annotation_schema_optional_value_2($$annotation_schema_member(_fields_0, _key_0)));
}

function $annotation_schema_field_3(_fields_0, _key_0) {
  return $annotation_schema_at_field(_key_0, $$annotation_schema_optional_value_3($$annotation_schema_member(_fields_0, _key_0)));
}

function $annotation_schema_field_4(_fields_0, _key_0) {
  return $annotation_schema_at_field(_key_0, $$annotation_schema_optional_value_4($$annotation_schema_member(_fields_0, _key_0)));
}

function $annotation_schema_field_5(_fields_0, _key_0) {
  return $annotation_schema_at_field(_key_0, $$annotation_schema_optional_value_5($$annotation_schema_member(_fields_0, _key_0)));
}

function $annotation_schema_field_6(_fields_0, _key_0) {
  return $annotation_schema_at_field(_key_0, $$annotation_schema_optional_value_6($$annotation_schema_member(_fields_0, _key_0)));
}

function $annotation_schema_nullable_1(_value_0) {
  if (_value_0.$ === "JNull") {
    return {$: "Done", "value": {$: "NullField"}};
  } else {
    return $Result_bind($$annotation_schema_user_info(_value_0), run_clo($annotation_schema_nullable_1_c0()));
  }
}

function $annotation_schema_nullable_1_c0() {
  return (_x_0) => {
    return $Result_pure({$: "NonNullField", "value": _x_0});
  }
}
function $annotation_schema_field_7(_fields_0, _key_0) {
  return $annotation_schema_at_field(_key_0, $$annotation_schema_optional_value_7($$annotation_schema_member(_fields_0, _key_0)));
}

function $annotation_schema_field_8(_fields_0, _key_0) {
  return $annotation_schema_at_field(_key_0, $$annotation_schema_optional_value_8($$annotation_schema_member(_fields_0, _key_0)));
}

function $annotation_schema_field_9(_fields_0, _key_0) {
  return $annotation_schema_at_field(_key_0, $$annotation_schema_optional_value_9($$annotation_schema_member(_fields_0, _key_0)));
}

function $annotation_schema_field_10(_fields_0, _key_0) {
  return $annotation_schema_at_field(_key_0, $$annotation_schema_optional_value_10($$annotation_schema_member(_fields_0, _key_0)));
}

function $annotation_schema_field_11(_fields_0, _key_0) {
  return $annotation_schema_at_field(_key_0, $$annotation_schema_optional_value_11($$annotation_schema_member(_fields_0, _key_0)));
}

function $annotation_schema_field_12(_fields_0, _key_0) {
  return $annotation_schema_at_field(_key_0, $$annotation_schema_optional_value_12($$annotation_schema_member(_fields_0, _key_0)));
}

function $annotation_schema_field_13(_fields_0, _key_0) {
  return $annotation_schema_at_field(_key_0, $$annotation_schema_optional_value_13($$annotation_schema_member(_fields_0, _key_0)));
}

function $annotation_schema_field_14(_fields_0, _key_0) {
  return $annotation_schema_at_field(_key_0, $$annotation_schema_optional_value_14($$annotation_schema_member(_fields_0, _key_0)));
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

function $annotation_json_nullable_0(_value_0) {
  if (_value_0.$ === "NullField") {
    return {$: "JNull"};
  } else {
    const _data_0 = _value_0["value"];
    return $annotation_json_text(_data_0);
  }
}

function $annotation_json_field_0(_key_0, _value_0, _tail_0) {
  if (_value_0.$ === "AbsentField") {
    return _tail_0;
  } else {
    const _data_0 = _value_0["value"];
    return {$: "Con", "head": {$: "Member", "key": _key_0, "value": $$annotation_json_text(_data_0)}, "tail": _tail_0};
  }
}

function $annotation_json_field_1(_key_0, _value_0, _tail_0) {
  if (_value_0.$ === "AbsentField") {
    return _tail_0;
  } else {
    const _data_0 = _value_0["value"];
    return {$: "Con", "head": {$: "Member", "key": _key_0, "value": $$annotation_json_selectors(_data_0)}, "tail": _tail_0};
  }
}

function $annotation_json_field_2(_key_0, _value_0, _tail_0) {
  if (_value_0.$ === "AbsentField") {
    return _tail_0;
  } else {
    const _data_0 = _value_0["value"];
    return {$: "Con", "head": {$: "Member", "key": _key_0, "value": $$annotation_json_metadata(_data_0)}, "tail": _tail_0};
  }
}

function $annotation_json_field_3(_key_0, _value_0, _tail_0) {
  if (_value_0.$ === "AbsentField") {
    return _tail_0;
  } else {
    const _data_0 = _value_0["value"];
    return {$: "Con", "head": {$: "Member", "key": _key_0, "value": $$annotation_json_title(_data_0)}, "tail": _tail_0};
  }
}

function $annotation_json_field_4(_key_0, _value_0, _tail_0) {
  if (_value_0.$ === "AbsentField") {
    return _tail_0;
  } else {
    const _data_0 = _value_0["value"];
    return {$: "Con", "head": {$: "Member", "key": _key_0, "value": $$annotation_json_document_links(_data_0)}, "tail": _tail_0};
  }
}

function $annotation_json_field_5(_key_0, _value_0, _tail_0) {
  if (_value_0.$ === "AbsentField") {
    return _tail_0;
  } else {
    const _data_0 = _value_0["value"];
    return {$: "Con", "head": {$: "Member", "key": _key_0, "value": $$annotation_json_strings(_data_0)}, "tail": _tail_0};
  }
}

function $annotation_json_field_6(_key_0, _value_0, _tail_0) {
  if (_value_0.$ === "AbsentField") {
    return _tail_0;
  } else {
    const _data_0 = _value_0["value"];
    return {$: "Con", "head": {$: "Member", "key": _key_0, "value": $$annotation_json_nullable_text(_data_0)}, "tail": _tail_0};
  }
}

function $annotation_json_nullable_1(_value_0) {
  if (_value_0.$ === "NullField") {
    return {$: "JNull"};
  } else {
    const _data_0 = _value_0["value"];
    return $annotation_json_user_info(_data_0);
  }
}

function $annotation_json_field_7(_key_0, _value_0, _tail_0) {
  if (_value_0.$ === "AbsentField") {
    return _tail_0;
  } else {
    const _data_0 = _value_0["value"];
    return {$: "Con", "head": {$: "Member", "key": _key_0, "value": $$annotation_json_number(_data_0)}, "tail": _tail_0};
  }
}

function $annotation_json_field_8(_key_0, _value_0, _tail_0) {
  if (_value_0.$ === "AbsentField") {
    return _tail_0;
  } else {
    const _data_0 = _value_0["value"];
    return {$: "Con", "head": {$: "Member", "key": _key_0, "value": $$annotation_json_permissions(_data_0)}, "tail": _tail_0};
  }
}

function $annotation_json_field_9(_key_0, _value_0, _tail_0) {
  if (_value_0.$ === "AbsentField") {
    return _tail_0;
  } else {
    const _data_0 = _value_0["value"];
    return {$: "Con", "head": {$: "Member", "key": _key_0, "value": $$annotation_json_nullable_user_info(_data_0)}, "tail": _tail_0};
  }
}

function $annotation_json_field_10(_key_0, _value_0, _tail_0) {
  if (_value_0.$ === "AbsentField") {
    return _tail_0;
  } else {
    const _data_0 = _value_0["value"];
    return {$: "Con", "head": {$: "Member", "key": _key_0, "value": $$annotation_json_targets(_data_0)}, "tail": _tail_0};
  }
}

function $annotation_json_field_11(_key_0, _value_0, _tail_0) {
  if (_value_0.$ === "AbsentField") {
    return _tail_0;
  } else {
    const _data_0 = _value_0["value"];
    return {$: "Con", "head": {$: "Member", "key": _key_0, "value": $$annotation_json_boolean(_data_0)}, "tail": _tail_0};
  }
}

function $annotation_json_field_12(_key_0, _value_0, _tail_0) {
  if (_value_0.$ === "AbsentField") {
    return _tail_0;
  } else {
    const _data_0 = _value_0["value"];
    return {$: "Con", "head": {$: "Member", "key": _key_0, "value": $$annotation_json_moderation(_data_0)}, "tail": _tail_0};
  }
}

function $annotation_json_field_13(_key_0, _value_0, _tail_0) {
  if (_value_0.$ === "AbsentField") {
    return _tail_0;
  } else {
    const _data_0 = _value_0["value"];
    return {$: "Con", "head": {$: "Member", "key": _key_0, "value": $$annotation_json_document(_data_0)}, "tail": _tail_0};
  }
}

function $annotation_json_field_14(_key_0, _value_0, _tail_0) {
  if (_value_0.$ === "AbsentField") {
    return _tail_0;
  } else {
    const _data_0 = _value_0["value"];
    return {$: "Con", "head": {$: "Member", "key": _key_0, "value": $$annotation_json_links(_data_0)}, "tail": _tail_0};
  }
}

function $String_starts_with(_s_0, _p_0) {
  return $String_starts_with_go(_p_0, _s_0);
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

function $String_trim(_s_0) {
  return $String_trim_end($$String_trim_start(_s_0));
}

function $String_reverse(_s_0) {
  return $String_reverse_go(_s_0, "");
}

function $Char_is_space(_c_0) {
  const _x_0 = char_code(_c_0);
  const _x_1 = (_x_0 === 32);
  const _x_2 = $$Bool_and((_x_0 >= 9), (_x_0 <= 13));
  return (_x_1 || _x_2);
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

function $String_split(_s_0, _sep_0) {
  if (_s_0 === "") {
    return {$: "Con", "head": "", "tail": {$: "Nil"}};
  } else {
    const _h_0 = _s_0.slice(0, char_len(_s_0));
    const _t_0 = _s_0.slice(char_len(_s_0));
    return $String_split_fin(_h_0, $$String_split(_t_0, _sep_0), $$Char_is_eq(_h_0, _sep_0));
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

function $annotation_schema_items_0(_values_0) {
  if (_values_0.$ === "Nil") {
    return {$: "Done", "value": {$: "Nil"}};
  } else {
    const _h_0 = _values_0["head"];
    const _rest_0 = _values_0["tail"];
    return $Result_bind($$annotation_schema_text(_h_0), run_clo($annotation_schema_items_0_c0(_rest_0)));
  }
}

function $annotation_schema_items_0_c0(_rest_0) {
  return (_x_0) => {
    return $Result_bind($$annotation_schema_items_0(_rest_0), run_clo($annotation_schema_items_0_c1(_x_0)));
  }
}
function $annotation_schema_items_0_c1(_x_0) {
  return (_x_1) => {
    return $Result_pure({$: "Con", "head": _x_0, "tail": _x_1});
  }
}
function $annotation_schema_required_value_0(_value_0) {
  if (_value_0.$ === "AbsentField") {
    return {$: "Fail", "error": "missing required field"};
  } else {
    const _json_0 = _value_0["value"];
    return $annotation_schema_text(_json_0);
  }
}

function $annotation_schema_optional_value_0(_value_0) {
  if (_value_0.$ === "AbsentField") {
    return {$: "Done", "value": {$: "AbsentField"}};
  } else {
    const _json_0 = _value_0["value"];
    return $Result_bind($$annotation_schema_text(_json_0), run_clo($annotation_schema_optional_value_0_c0()));
  }
}

function $annotation_schema_optional_value_0_c0() {
  return (_x_0) => {
    return $Result_pure({$: "PresentField", "value": _x_0});
  }
}
function $annotation_schema_required_value_1(_value_0) {
  if (_value_0.$ === "AbsentField") {
    return {$: "Fail", "error": "missing required field"};
  } else {
    const _json_0 = _value_0["value"];
    return $annotation_schema_offset(_json_0);
  }
}

function $annotation_schema_items_1(_values_0) {
  if (_values_0.$ === "Nil") {
    return {$: "Done", "value": {$: "Nil"}};
  } else {
    const _h_0 = _values_0["head"];
    const _rest_0 = _values_0["tail"];
    return $Result_bind($$annotation_schema_selector(_h_0), run_clo($annotation_schema_items_1_c0(_rest_0)));
  }
}

function $annotation_schema_items_1_c0(_rest_0) {
  return (_x_0) => {
    return $Result_bind($$annotation_schema_items_1(_rest_0), run_clo($annotation_schema_items_1_c1(_x_0)));
  }
}
function $annotation_schema_items_1_c1(_x_0) {
  return (_x_1) => {
    return $Result_pure({$: "Con", "head": _x_0, "tail": _x_1});
  }
}
function $annotation_schema_optional_value_1(_value_0) {
  if (_value_0.$ === "AbsentField") {
    return {$: "Done", "value": {$: "AbsentField"}};
  } else {
    const _json_0 = _value_0["value"];
    return $Result_bind($$annotation_schema_selectors(_json_0), run_clo($annotation_schema_optional_value_1_c0()));
  }
}

function $annotation_schema_optional_value_1_c0() {
  return (_x_0) => {
    return $Result_pure({$: "PresentField", "value": _x_0});
  }
}
function $annotation_schema_items_2(_values_0) {
  if (_values_0.$ === "Nil") {
    return {$: "Done", "value": {$: "Nil"}};
  } else {
    const _h_0 = _values_0["head"];
    const _rest_0 = _values_0["tail"];
    return $Result_bind($$annotation_schema_target(_h_0), run_clo($annotation_schema_items_2_c0(_rest_0)));
  }
}

function $annotation_schema_items_2_c0(_rest_0) {
  return (_x_0) => {
    return $Result_bind($$annotation_schema_items_2(_rest_0), run_clo($annotation_schema_items_2_c1(_x_0)));
  }
}
function $annotation_schema_items_2_c1(_x_0) {
  return (_x_1) => {
    return $Result_pure({$: "Con", "head": _x_0, "tail": _x_1});
  }
}
function $annotation_schema_items_3(_values_0) {
  if (_values_0.$ === "Nil") {
    return {$: "Done", "value": {$: "Nil"}};
  } else {
    const _h_0 = _values_0["head"];
    const _rest_0 = _values_0["tail"];
    return $Result_bind($$annotation_schema_document_link(_h_0), run_clo($annotation_schema_items_3_c0(_rest_0)));
  }
}

function $annotation_schema_items_3_c0(_rest_0) {
  return (_x_0) => {
    return $Result_bind($$annotation_schema_items_3(_rest_0), run_clo($annotation_schema_items_3_c1(_x_0)));
  }
}
function $annotation_schema_items_3_c1(_x_0) {
  return (_x_1) => {
    return $Result_pure({$: "Con", "head": _x_0, "tail": _x_1});
  }
}
function $annotation_schema_optional_value_2(_value_0) {
  if (_value_0.$ === "AbsentField") {
    return {$: "Done", "value": {$: "AbsentField"}};
  } else {
    const _json_0 = _value_0["value"];
    return $Result_bind($$annotation_schema_metadata(_json_0), run_clo($annotation_schema_optional_value_2_c0()));
  }
}

function $annotation_schema_optional_value_2_c0() {
  return (_x_0) => {
    return $Result_pure({$: "PresentField", "value": _x_0});
  }
}
function $annotation_schema_optional_value_3(_value_0) {
  if (_value_0.$ === "AbsentField") {
    return {$: "Done", "value": {$: "AbsentField"}};
  } else {
    const _json_0 = _value_0["value"];
    return $Result_bind($$annotation_schema_title(_json_0), run_clo($annotation_schema_optional_value_3_c0()));
  }
}

function $annotation_schema_optional_value_3_c0() {
  return (_x_0) => {
    return $Result_pure({$: "PresentField", "value": _x_0});
  }
}
function $annotation_schema_optional_value_4(_value_0) {
  if (_value_0.$ === "AbsentField") {
    return {$: "Done", "value": {$: "AbsentField"}};
  } else {
    const _json_0 = _value_0["value"];
    return $Result_bind($$annotation_schema_document_links(_json_0), run_clo($annotation_schema_optional_value_4_c0()));
  }
}

function $annotation_schema_optional_value_4_c0() {
  return (_x_0) => {
    return $Result_pure({$: "PresentField", "value": _x_0});
  }
}
function $annotation_schema_optional_value_5(_value_0) {
  if (_value_0.$ === "AbsentField") {
    return {$: "Done", "value": {$: "AbsentField"}};
  } else {
    const _json_0 = _value_0["value"];
    return $Result_bind($$annotation_schema_strings(_json_0), run_clo($annotation_schema_optional_value_5_c0()));
  }
}

function $annotation_schema_optional_value_5_c0() {
  return (_x_0) => {
    return $Result_pure({$: "PresentField", "value": _x_0});
  }
}
function $annotation_schema_optional_value_6(_value_0) {
  if (_value_0.$ === "AbsentField") {
    return {$: "Done", "value": {$: "AbsentField"}};
  } else {
    const _json_0 = _value_0["value"];
    return $Result_bind($$annotation_schema_nullable_text(_json_0), run_clo($annotation_schema_optional_value_6_c0()));
  }
}

function $annotation_schema_optional_value_6_c0() {
  return (_x_0) => {
    return $Result_pure({$: "PresentField", "value": _x_0});
  }
}
function $annotation_schema_optional_value_7(_value_0) {
  if (_value_0.$ === "AbsentField") {
    return {$: "Done", "value": {$: "AbsentField"}};
  } else {
    const _json_0 = _value_0["value"];
    return $Result_bind($$annotation_schema_number(_json_0), run_clo($annotation_schema_optional_value_7_c0()));
  }
}

function $annotation_schema_optional_value_7_c0() {
  return (_x_0) => {
    return $Result_pure({$: "PresentField", "value": _x_0});
  }
}
function $annotation_schema_optional_value_8(_value_0) {
  if (_value_0.$ === "AbsentField") {
    return {$: "Done", "value": {$: "AbsentField"}};
  } else {
    const _json_0 = _value_0["value"];
    return $Result_bind($$annotation_schema_permissions(_json_0), run_clo($annotation_schema_optional_value_8_c0()));
  }
}

function $annotation_schema_optional_value_8_c0() {
  return (_x_0) => {
    return $Result_pure({$: "PresentField", "value": _x_0});
  }
}
function $annotation_schema_optional_value_9(_value_0) {
  if (_value_0.$ === "AbsentField") {
    return {$: "Done", "value": {$: "AbsentField"}};
  } else {
    const _json_0 = _value_0["value"];
    return $Result_bind($$annotation_schema_nullable_user_info(_json_0), run_clo($annotation_schema_optional_value_9_c0()));
  }
}

function $annotation_schema_optional_value_9_c0() {
  return (_x_0) => {
    return $Result_pure({$: "PresentField", "value": _x_0});
  }
}
function $annotation_schema_optional_value_10(_value_0) {
  if (_value_0.$ === "AbsentField") {
    return {$: "Done", "value": {$: "AbsentField"}};
  } else {
    const _json_0 = _value_0["value"];
    return $Result_bind($$annotation_schema_targets(_json_0), run_clo($annotation_schema_optional_value_10_c0()));
  }
}

function $annotation_schema_optional_value_10_c0() {
  return (_x_0) => {
    return $Result_pure({$: "PresentField", "value": _x_0});
  }
}
function $annotation_schema_optional_value_11(_value_0) {
  if (_value_0.$ === "AbsentField") {
    return {$: "Done", "value": {$: "AbsentField"}};
  } else {
    const _json_0 = _value_0["value"];
    return $Result_bind($$annotation_schema_boolean(_json_0), run_clo($annotation_schema_optional_value_11_c0()));
  }
}

function $annotation_schema_optional_value_11_c0() {
  return (_x_0) => {
    return $Result_pure({$: "PresentField", "value": _x_0});
  }
}
function $annotation_schema_optional_value_12(_value_0) {
  if (_value_0.$ === "AbsentField") {
    return {$: "Done", "value": {$: "AbsentField"}};
  } else {
    const _json_0 = _value_0["value"];
    return $Result_bind($$annotation_schema_moderation(_json_0), run_clo($annotation_schema_optional_value_12_c0()));
  }
}

function $annotation_schema_optional_value_12_c0() {
  return (_x_0) => {
    return $Result_pure({$: "PresentField", "value": _x_0});
  }
}
function $annotation_schema_optional_value_13(_value_0) {
  if (_value_0.$ === "AbsentField") {
    return {$: "Done", "value": {$: "AbsentField"}};
  } else {
    const _json_0 = _value_0["value"];
    return $Result_bind($$annotation_schema_document(_json_0), run_clo($annotation_schema_optional_value_13_c0()));
  }
}

function $annotation_schema_optional_value_13_c0() {
  return (_x_0) => {
    return $Result_pure({$: "PresentField", "value": _x_0});
  }
}
function $annotation_schema_optional_value_14(_value_0) {
  if (_value_0.$ === "AbsentField") {
    return {$: "Done", "value": {$: "AbsentField"}};
  } else {
    const _json_0 = _value_0["value"];
    return $Result_bind($$annotation_schema_links(_json_0), run_clo($annotation_schema_optional_value_14_c0()));
  }
}

function $annotation_schema_optional_value_14_c0() {
  return (_x_0) => {
    return $Result_pure({$: "PresentField", "value": _x_0});
  }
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

function $String_is_empty(_s_0) {
  if (_s_0 === "") {
    return true;
  } else {
    return false;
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

function $String_trim_end(_s_0) {
  return $String_reverse($$String_trim_start($$String_reverse(_s_0)));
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

function $String_split_fin(_c_0, _r_0, _cut_0) {
  if (!_cut_0) {
    return $String_split_push(_c_0, _r_0);
  } else {
    return {$: "Con", "head": "", "tail": _r_0};
  }
}

function $Char_is_eq(_a_0, _b_0) {
  const _x_0 = char_code(_a_0);
  const _y_0 = char_code(_b_0);
  return (_x_0 === _y_0);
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

function $String_split_push(_c_0, _ps_0) {
  if (_ps_0.$ === "Nil") {
    return {$: "Con", "head": (_c_0 + ""), "tail": {$: "Nil"}};
  } else {
    const _h_0 = _ps_0["head"];
    const _t_0 = _ps_0["tail"];
    return {$: "Con", "head": (_c_0 + _h_0), "tail": _t_0};
  }
}

const $$String_eq = $String_eq;
const $$annotation_schema_member_exact = $annotation_schema_member_exact;
const $$annotation_schema_head_named = $annotation_schema_head_named;
const $$annotation_schema_has = $annotation_schema_has;
const $$Bool_not = $Bool_not;
const $$annotation_schema_unique = $annotation_schema_unique;
const $$annotation_schema_members_from_pairs = $annotation_schema_members_from_pairs;
const $$annotation_schema_known_exact = $annotation_schema_known_exact;
const $$annotation_schema_head_is = $annotation_schema_head_is;
const $$annotation_schema_extensions = $annotation_schema_extensions;
const $$annotation_schema_known = $annotation_schema_known;
const $$annotation_schema_number = $annotation_schema_number;
const $$annotation_schema_required_0 = $annotation_schema_required_0;
const $$annotation_schema_field_0 = $annotation_schema_field_0;
const $$annotation_schema_required_1 = $annotation_schema_required_1;
const $$annotation_schema_object = $annotation_schema_object;
const $$annotation_schema_field_1 = $annotation_schema_field_1;
const $$annotation_schema_strings = (a0) => run_loop($annotation_schema_strings(a0));
const $$annotation_schema_metadata_items = (a0) => run_loop($annotation_schema_metadata_items(a0));
const $$annotation_schema_field_2 = $annotation_schema_field_2;
const $$annotation_schema_field_3 = $annotation_schema_field_3;
const $$annotation_schema_field_4 = $annotation_schema_field_4;
const $$annotation_schema_web = (a0) => run_loop($annotation_schema_web(a0));
const $$annotation_schema_field_5 = $annotation_schema_field_5;
const $$annotation_schema_field_6 = $annotation_schema_field_6;
const $$annotation_schema_field_7 = $annotation_schema_field_7;
const $$annotation_schema_field_8 = $annotation_schema_field_8;
const $$annotation_schema_field_9 = $annotation_schema_field_9;
const $$annotation_schema_field_10 = $annotation_schema_field_10;
const $$annotation_schema_field_11 = $annotation_schema_field_11;
const $$annotation_schema_field_12 = $annotation_schema_field_12;
const $$annotation_schema_identity = (a0) => run_loop($annotation_schema_identity(a0));
const $$annotation_schema_content = (a0) => run_loop($annotation_schema_content(a0));
const $$annotation_schema_field_13 = $annotation_schema_field_13;
const $$annotation_schema_audit = (a0) => run_loop($annotation_schema_audit(a0));
const $$annotation_schema_visibility = (a0) => run_loop($annotation_schema_visibility(a0));
const $$annotation_schema_field_14 = $annotation_schema_field_14;
const $$annotation_json_pairs = $annotation_json_pairs;
const $$annotation_json_texts = $annotation_json_texts;
const $$annotation_json_field_0 = $annotation_json_field_0;
const $$annotation_json_offset = $annotation_json_offset;
const $$annotation_json_selector = $annotation_json_selector;
const $$annotation_json_selector_items = $annotation_json_selector_items;
const $$annotation_json_field_1 = $annotation_json_field_1;
const $$annotation_json_target = $annotation_json_target;
const $$annotation_json_target_items = $annotation_json_target_items;
const $$annotation_json_document_link = $annotation_json_document_link;
const $$annotation_json_link_items = $annotation_json_link_items;
const $$annotation_json_strings = $annotation_json_strings;
const $$annotation_json_metadata_items = $annotation_json_metadata_items;
const $$annotation_json_field_2 = $annotation_json_field_2;
const $$annotation_json_web = $annotation_json_web;
const $$annotation_json_field_4 = $annotation_json_field_4;
const $$annotation_json_field_3 = $annotation_json_field_3;
const $$annotation_json_field_5 = $annotation_json_field_5;
const $$annotation_json_field_6 = $annotation_json_field_6;
const $$annotation_json_field_7 = $annotation_json_field_7;
const $$annotation_json_field_9 = $annotation_json_field_9;
const $$annotation_json_field_8 = $annotation_json_field_8;
const $$annotation_json_field_10 = $annotation_json_field_10;
const $$annotation_json_field_12 = $annotation_json_field_12;
const $$annotation_json_field_11 = $annotation_json_field_11;
const $$annotation_json_field_14 = $annotation_json_field_14;
const $$annotation_json_visibility = $annotation_json_visibility;
const $$annotation_json_audit = $annotation_json_audit;
const $$annotation_json_field_13 = $annotation_json_field_13;
const $$annotation_json_content = $annotation_json_content;
const $$annotation_json_identity = $annotation_json_identity;
const $$annotation_contract_strip_text = $annotation_contract_strip_text;
const $$annotation_contract_strip_list = $annotation_contract_strip_list;
const $$annotation_contract_strip_false = $annotation_contract_strip_false;
const $$annotation_contract_strip_links = $annotation_contract_strip_links;
const $$annotation_contract_input = $annotation_contract_input;
const $$annotation_contract_effective_id = $annotation_contract_effective_id;
const $$annotation_contract_normalize_write = $annotation_contract_normalize_write;
const $$annotation_contract_store = $annotation_contract_store;
const $$annotation_contract_wire_members = $annotation_contract_wire_members;
const $$String_starts_with = $String_starts_with;
const $$annotation_contract_wire = $annotation_contract_wire;
const $$annotation_schema_annotation = (a0) => run_loop($annotation_schema_annotation(a0));
const $$annotation_contract_prefer = $annotation_contract_prefer;
const $$annotation_contract_quote = $annotation_contract_quote;
const $$annotation_contract_quote_list = $annotation_contract_quote_list;
const $$annotation_contract_target_quote = $annotation_contract_target_quote;
const $$annotation_contract_get = $annotation_contract_get;
const $$annotation_contract_first_target = $annotation_contract_first_target;
const $$annotation_contract_local_permissions = $annotation_contract_local_permissions;
const $$annotation_contract_local_user_info = $annotation_contract_local_user_info;
const $$annotation_contract_empty_links = $annotation_contract_empty_links;
const $$String_drop = $String_drop;
const $$annotation_visible_cut = $annotation_visible_cut;
const $$annotation_visible_after = $annotation_visible_after;
const $$String_trim = $String_trim;
const $$String_reverse = $String_reverse;
const $$annotation_visible_cut_exact = $annotation_visible_cut_exact;
const $$annotation_visible_content_exact = $annotation_visible_content_exact;
const $$annotation_visible_marks = $annotation_visible_marks;
const $$annotation_visible_head_space = $annotation_visible_head_space;
const $$String_trim_start = $String_trim_start;
const $$annotation_visible_blank = $annotation_visible_blank;
const $$annotation_visible_before_last = $annotation_visible_before_last;
const $$annotation_visible_rest_after = $annotation_visible_rest_after;
const $$annotation_visible_present = $annotation_visible_present;
const $$annotation_visible_tail_of = $annotation_visible_tail_of;
const $$annotation_visible_suffix_of = $annotation_visible_suffix_of;
const $$annotation_visible_tail_checked = $annotation_visible_tail_checked;
const $$annotation_visible_cut_mark = $annotation_visible_cut_mark;
const $$annotation_visible_tag_items = $annotation_visible_tag_items;
const $$String_split = $String_split;
const $$annotation_visible_tags = $annotation_visible_tags;
const $$annotation_visible_context = $annotation_visible_context;
const $$String_order = $String_order;
const $$annotation_schema_text = $annotation_schema_text;
const $$annotation_schema_member = $annotation_schema_member;
const $$annotation_schema_required_value_0 = $annotation_schema_required_value_0;
const $$annotation_schema_optional_value_0 = (a0) => run_loop($annotation_schema_optional_value_0(a0));
const $$annotation_schema_required_value_1 = (a0) => run_loop($annotation_schema_required_value_1(a0));
const $$annotation_schema_optional_value_1 = (a0) => run_loop($annotation_schema_optional_value_1(a0));
const $$annotation_schema_optional_value_2 = (a0) => run_loop($annotation_schema_optional_value_2(a0));
const $$annotation_schema_optional_value_3 = (a0) => run_loop($annotation_schema_optional_value_3(a0));
const $$annotation_schema_optional_value_4 = (a0) => run_loop($annotation_schema_optional_value_4(a0));
const $$annotation_schema_optional_value_5 = (a0) => run_loop($annotation_schema_optional_value_5(a0));
const $$annotation_schema_optional_value_6 = (a0) => run_loop($annotation_schema_optional_value_6(a0));
const $$annotation_schema_user_info = (a0) => run_loop($annotation_schema_user_info(a0));
const $$annotation_schema_optional_value_7 = (a0) => run_loop($annotation_schema_optional_value_7(a0));
const $$annotation_schema_optional_value_8 = (a0) => run_loop($annotation_schema_optional_value_8(a0));
const $$annotation_schema_optional_value_9 = (a0) => run_loop($annotation_schema_optional_value_9(a0));
const $$annotation_schema_optional_value_10 = (a0) => run_loop($annotation_schema_optional_value_10(a0));
const $$annotation_schema_optional_value_11 = (a0) => run_loop($annotation_schema_optional_value_11(a0));
const $$annotation_schema_optional_value_12 = (a0) => run_loop($annotation_schema_optional_value_12(a0));
const $$annotation_schema_optional_value_13 = (a0) => run_loop($annotation_schema_optional_value_13(a0));
const $$annotation_schema_optional_value_14 = (a0) => run_loop($annotation_schema_optional_value_14(a0));
const $$List_append = $List_append;
const $$annotation_json_text = $annotation_json_text;
const $$annotation_json_selectors = $annotation_json_selectors;
const $$annotation_json_metadata = $annotation_json_metadata;
const $$annotation_json_title = $annotation_json_title;
const $$annotation_json_document_links = $annotation_json_document_links;
const $$annotation_json_nullable_text = $annotation_json_nullable_text;
const $$annotation_json_number = $annotation_json_number;
const $$annotation_json_permissions = $annotation_json_permissions;
const $$annotation_json_nullable_user_info = $annotation_json_nullable_user_info;
const $$annotation_json_targets = $annotation_json_targets;
const $$annotation_json_boolean = $annotation_json_boolean;
const $$annotation_json_moderation = $annotation_json_moderation;
const $$annotation_json_document = $annotation_json_document;
const $$annotation_json_links = $annotation_json_links;
const $$Bool_and = $Bool_and;
const $$Char_is_space = $Char_is_space;
const $$Char_is_eq = $Char_is_eq;
const $$annotation_schema_items_0 = (a0) => run_loop($annotation_schema_items_0(a0));
const $$annotation_schema_selector = (a0) => run_loop($annotation_schema_selector(a0));
const $$annotation_schema_items_1 = (a0) => run_loop($annotation_schema_items_1(a0));
const $$annotation_schema_selectors = (a0) => run_loop($annotation_schema_selectors(a0));
const $$annotation_schema_target = (a0) => run_loop($annotation_schema_target(a0));
const $$annotation_schema_items_2 = (a0) => run_loop($annotation_schema_items_2(a0));
const $$annotation_schema_document_link = (a0) => run_loop($annotation_schema_document_link(a0));
const $$annotation_schema_items_3 = (a0) => run_loop($annotation_schema_items_3(a0));
const $$annotation_schema_metadata = (a0) => run_loop($annotation_schema_metadata(a0));
const $$annotation_schema_title = (a0) => run_loop($annotation_schema_title(a0));
const $$annotation_schema_document_links = (a0) => run_loop($annotation_schema_document_links(a0));
const $$annotation_schema_nullable_text = (a0) => run_loop($annotation_schema_nullable_text(a0));
const $$annotation_schema_permissions = (a0) => run_loop($annotation_schema_permissions(a0));
const $$annotation_schema_nullable_user_info = (a0) => run_loop($annotation_schema_nullable_user_info(a0));
const $$annotation_schema_targets = (a0) => run_loop($annotation_schema_targets(a0));
const $$annotation_schema_boolean = $annotation_schema_boolean;
const $$annotation_schema_moderation = (a0) => run_loop($annotation_schema_moderation(a0));
const $$annotation_schema_document = (a0) => run_loop($annotation_schema_document(a0));
const $$annotation_schema_links = (a0) => run_loop($annotation_schema_links(a0));export default {
  "annotation_schema:member_exact": run_lib((a0,a1) => run_loop($annotation_schema_member_exact(a0,str_in(a1))), 2),
  "annotation_schema:head_named": run_lib((a0,a1) => run_loop($annotation_schema_head_named(a0,str_in(a1))), 2),
  "annotation_schema:member_go": run_lib((a0,a1,a2) => run_loop($annotation_schema_member_go(a0,str_in(a1),a2)), 3),
  "annotation_schema:member": run_lib((a0,a1) => run_loop($annotation_schema_member(a0,str_in(a1))), 2),
  "annotation_schema:has": run_lib((a0,a1) => run_loop($annotation_schema_has(a0,str_in(a1))), 2),
  "annotation_schema:unique": run_lib((a0) => run_loop($annotation_schema_unique(a0)), 1),
  "annotation_schema:object_checked": run_lib((a0,a1) => run_loop($annotation_schema_object_checked(a0,a1)), 2),
  "annotation_schema:members_from_pairs": run_lib((a0) => run_loop($annotation_schema_members_from_pairs(a0)), 1),
  "annotation_schema:pairs_object": run_lib((a0) => run_loop($annotation_schema_pairs_object(a0)), 1),
  "annotation_schema:object": run_lib((a0) => run_loop($annotation_schema_object(a0)), 1),
  "annotation_schema:text": run_lib((a0) => run_loop($annotation_schema_text(a0)), 1),
  "annotation_schema:number": run_lib((a0) => run_loop($annotation_schema_number(a0)), 1),
  "annotation_schema:boolean": run_lib((a0) => run_loop($annotation_schema_boolean(a0)), 1),
  "annotation_schema:strings": run_lib((a0) => run_loop($annotation_schema_strings(a0)), 1),
  "annotation_schema:at_field": run_lib((a0,a1) => run_loop($annotation_schema_at_field(str_in(a0),a1)), 2),
  "annotation_schema:nullable_text": run_lib((a0) => run_loop($annotation_schema_nullable_text(a0)), 1),
  "annotation_schema:known_exact": run_lib((a0,a1) => run_loop($annotation_schema_known_exact(a0,str_in(a1))), 2),
  "annotation_schema:head_is": run_lib((a0,a1) => run_loop($annotation_schema_head_is(a0,str_in(a1))), 2),
  "annotation_schema:known_go": run_lib((a0,a1,a2) => run_loop($annotation_schema_known_go(a0,str_in(a1),a2)), 3),
  "annotation_schema:known": run_lib((a0,a1) => run_loop($annotation_schema_known(a0,str_in(a1))), 2),
  "annotation_schema:keep_extension": run_lib((a0,a1,a2) => run_loop($annotation_schema_keep_extension(a0,a1,a2)), 3),
  "annotation_schema:extensions": run_lib((a0,a1) => run_loop($annotation_schema_extensions(a0,a1)), 2),
  "annotation_schema:offset": run_lib((a0) => run_loop($annotation_schema_offset(a0)), 1),
  "annotation_schema:selector_dispatch": run_lib((a0,a1,a2,a3,a4) => run_loop($annotation_schema_selector_dispatch(a0,str_in(a1),a2,a3,a4)), 5),
  "annotation_schema:selector_kind": run_lib((a0,a1) => run_loop($annotation_schema_selector_kind(a0,str_in(a1))), 2),
  "annotation_schema:selector": run_lib((a0) => run_loop($annotation_schema_selector(a0)), 1),
  "annotation_schema:selectors": run_lib((a0) => run_loop($annotation_schema_selectors(a0)), 1),
  "annotation_schema:target": run_lib((a0) => run_loop($annotation_schema_target(a0)), 1),
  "annotation_schema:targets": run_lib((a0) => run_loop($annotation_schema_targets(a0)), 1),
  "annotation_schema:title": run_lib((a0) => run_loop($annotation_schema_title(a0)), 1),
  "annotation_schema:document_link": run_lib((a0) => run_loop($annotation_schema_document_link(a0)), 1),
  "annotation_schema:document_links": run_lib((a0) => run_loop($annotation_schema_document_links(a0)), 1),
  "annotation_schema:metadata_items": run_lib((a0) => run_loop($annotation_schema_metadata_items(a0)), 1),
  "annotation_schema:metadata": run_lib((a0) => run_loop($annotation_schema_metadata(a0)), 1),
  "annotation_schema:web": run_lib((a0) => run_loop($annotation_schema_web(a0)), 1),
  "annotation_schema:document": run_lib((a0) => run_loop($annotation_schema_document(a0)), 1),
  "annotation_schema:permissions": run_lib((a0) => run_loop($annotation_schema_permissions(a0)), 1),
  "annotation_schema:user_info": run_lib((a0) => run_loop($annotation_schema_user_info(a0)), 1),
  "annotation_schema:nullable_user_info": run_lib((a0) => run_loop($annotation_schema_nullable_user_info(a0)), 1),
  "annotation_schema:links": run_lib((a0) => run_loop($annotation_schema_links(a0)), 1),
  "annotation_schema:moderation": run_lib((a0) => run_loop($annotation_schema_moderation(a0)), 1),
  "annotation_schema:identity": run_lib((a0) => run_loop($annotation_schema_identity(a0)), 1),
  "annotation_schema:content": run_lib((a0) => run_loop($annotation_schema_content(a0)), 1),
  "annotation_schema:audit": run_lib((a0) => run_loop($annotation_schema_audit(a0)), 1),
  "annotation_schema:visibility": run_lib((a0) => run_loop($annotation_schema_visibility(a0)), 1),
  "annotation_schema:annotation": run_lib((a0) => run_loop($annotation_schema_annotation(a0)), 1),
  "annotation_json:pairs": run_lib((a0) => run_loop($annotation_json_pairs(a0)), 1),
  "annotation_json:object": run_lib((a0) => run_loop($annotation_json_object(a0)), 1),
  "annotation_json:append": run_lib((a0,a1) => run_loop($annotation_json_append(a0,a1)), 2),
  "annotation_json:text": run_lib((a0) => run_loop($annotation_json_text(str_in(a0))), 1),
  "annotation_json:number": run_lib((a0) => run_loop($annotation_json_number(a0)), 1),
  "annotation_json:boolean": run_lib((a0) => run_loop($annotation_json_boolean(a0)), 1),
  "annotation_json:texts": run_lib((a0) => run_loop($annotation_json_texts(a0)), 1),
  "annotation_json:strings": run_lib((a0) => run_loop($annotation_json_strings(a0)), 1),
  "annotation_json:nullable_text": run_lib((a0) => run_loop($annotation_json_nullable_text(a0)), 1),
  "annotation_json:offset": run_lib((a0) => run_loop($annotation_json_offset(a0)), 1),
  "annotation_json:selector": run_lib((a0) => run_loop($annotation_json_selector(a0)), 1),
  "annotation_json:selector_items": run_lib((a0) => run_loop($annotation_json_selector_items(a0)), 1),
  "annotation_json:selectors": run_lib((a0) => run_loop($annotation_json_selectors(a0)), 1),
  "annotation_json:target": run_lib((a0) => run_loop($annotation_json_target(a0)), 1),
  "annotation_json:target_items": run_lib((a0) => run_loop($annotation_json_target_items(a0)), 1),
  "annotation_json:targets": run_lib((a0) => run_loop($annotation_json_targets(a0)), 1),
  "annotation_json:title": run_lib((a0) => run_loop($annotation_json_title(a0)), 1),
  "annotation_json:document_link": run_lib((a0) => run_loop($annotation_json_document_link(a0)), 1),
  "annotation_json:link_items": run_lib((a0) => run_loop($annotation_json_link_items(a0)), 1),
  "annotation_json:document_links": run_lib((a0) => run_loop($annotation_json_document_links(a0)), 1),
  "annotation_json:metadata_items": run_lib((a0) => run_loop($annotation_json_metadata_items(a0)), 1),
  "annotation_json:metadata": run_lib((a0) => run_loop($annotation_json_metadata(a0)), 1),
  "annotation_json:web": run_lib((a0,a1) => run_loop($annotation_json_web(a0,a1)), 2),
  "annotation_json:document": run_lib((a0) => run_loop($annotation_json_document(a0)), 1),
  "annotation_json:permissions": run_lib((a0) => run_loop($annotation_json_permissions(a0)), 1),
  "annotation_json:user_info": run_lib((a0) => run_loop($annotation_json_user_info(a0)), 1),
  "annotation_json:nullable_user_info": run_lib((a0) => run_loop($annotation_json_nullable_user_info(a0)), 1),
  "annotation_json:links": run_lib((a0) => run_loop($annotation_json_links(a0)), 1),
  "annotation_json:moderation": run_lib((a0) => run_loop($annotation_json_moderation(a0)), 1),
  "annotation_json:identity": run_lib((a0,a1) => run_loop($annotation_json_identity(a0,a1)), 2),
  "annotation_json:content": run_lib((a0,a1) => run_loop($annotation_json_content(a0,a1)), 2),
  "annotation_json:audit": run_lib((a0,a1) => run_loop($annotation_json_audit(a0,a1)), 2),
  "annotation_json:visibility": run_lib((a0,a1) => run_loop($annotation_json_visibility(a0,a1)), 2),
  "annotation_json:annotation": run_lib((a0) => run_loop($annotation_json_annotation(a0)), 1),
  "annotation_contract:get": run_lib((a0,a1) => run_loop($annotation_contract_get(a0,a1)), 2),
  "annotation_contract:prefer": run_lib((a0,a1) => run_loop($annotation_contract_prefer(a0,a1)), 2),
  "annotation_contract:empty_links": run_lib(() => run_loop($annotation_contract_empty_links()), 0),
  "annotation_contract:local_permissions": run_lib(() => run_loop($annotation_contract_local_permissions()), 0),
  "annotation_contract:local_user_info": run_lib(() => run_loop($annotation_contract_local_user_info()), 0),
  "annotation_contract:input": run_lib((a0) => run_loop($annotation_contract_input(a0)), 1),
  "annotation_contract:id_field": run_lib((a0,a1) => str_out(run_loop($annotation_contract_id_field(a0,str_in(a1)))), 2),
  "annotation_contract:effective_id": run_lib((a0,a1) => str_out(run_loop($annotation_contract_effective_id(a0,str_in(a1)))), 2),
  "annotation_contract:normalize_write": run_lib((a0,a1) => run_loop($annotation_contract_normalize_write(a0,str_in(a1))), 2),
  "annotation_contract:strip_text": run_lib((a0) => run_loop($annotation_contract_strip_text(a0)), 1),
  "annotation_contract:strip_list": run_lib((a0) => run_loop($annotation_contract_strip_list(a0)), 1),
  "annotation_contract:strip_false": run_lib((a0) => run_loop($annotation_contract_strip_false(a0)), 1),
  "annotation_contract:strip_links": run_lib((a0) => run_loop($annotation_contract_strip_links(a0)), 1),
  "annotation_contract:store": run_lib((a0) => run_loop($annotation_contract_store(a0)), 1),
  "annotation_contract:plan": run_lib((a0,a1) => run_loop($annotation_contract_plan(a0,str_in(a1))), 2),
  "annotation_contract:write_tags": run_lib((a0,a1) => run_loop($annotation_contract_write_tags(a0,a1)), 2),
  "annotation_contract:validate_fields": run_lib((a0,a1) => run_loop($annotation_contract_validate_fields(a0,a1)), 2),
  "annotation_contract:validate_write": run_lib((a0) => run_loop($annotation_contract_validate_write(a0)), 1),
  "annotation_contract:internal_member": run_lib((a0,a1,a2) => run_loop($annotation_contract_internal_member(a0,a1,a2)), 3),
  "annotation_contract:wire_members": run_lib((a0) => run_loop($annotation_contract_wire_members(a0)), 1),
  "annotation_contract:wire": run_lib((a0) => run_loop($annotation_contract_wire(a0)), 1),
  "annotation_contract:decode_create": run_lib((a0) => run_loop($annotation_contract_decode_create(a0)), 1),
  "annotation_contract:decode_update": run_lib((a0,a1) => run_loop($annotation_contract_decode_update(str_in(a0),a1)), 2),
  "annotation_contract:quote": run_lib((a0,a1) => run_loop($annotation_contract_quote(a0,a1)), 2),
  "annotation_contract:quote_list": run_lib((a0,a1) => run_loop($annotation_contract_quote_list(a0,a1)), 2),
  "annotation_contract:target_quote": run_lib((a0,a1) => run_loop($annotation_contract_target_quote(a0,a1)), 2),
  "annotation_contract:first_target": run_lib((a0,a1) => run_loop($annotation_contract_first_target(a0,a1)), 2),
  "annotation_contract:load": run_lib((a0,a1,a2) => run_loop($annotation_contract_load(str_in(a0),a1,a2)), 3),
  "annotation_contract:loaded_fields": run_lib((a0) => run_loop($annotation_contract_loaded_fields(a0)), 1),
  "annotation_visible:cut_go": run_lib((a0,a1,a2,a3) => run_loop($annotation_visible_cut_go(str_in(a0),str_in(a1),str_in(a2),a3)), 4),
  "annotation_visible:cut_exact": run_lib((a0,a1) => run_loop($annotation_visible_cut_exact(str_in(a0),str_in(a1))), 2),
  "annotation_visible:cut_found": run_lib((a0,a1,a2) => run_loop($annotation_visible_cut_found(str_in(a0),str_in(a1),a2)), 3),
  "annotation_visible:cut": run_lib((a0,a1) => run_loop($annotation_visible_cut(str_in(a0),str_in(a1))), 2),
  "annotation_visible:after": run_lib((a0) => run_loop($annotation_visible_after(a0)), 1),
  "annotation_visible:context_cut": run_lib((a0) => run_loop($annotation_visible_context_cut(a0)), 1),
  "annotation_visible:content_exact": run_lib((a0) => str_out(run_loop($annotation_visible_content_exact(str_in(a0)))), 1),
  "annotation_visible:context_cut_exact": run_lib((a0) => run_loop($annotation_visible_context_cut_exact(a0)), 1),
  "annotation_visible:context_exact": run_lib((a0) => run_loop($annotation_visible_context_exact(str_in(a0))), 1),
  "annotation_visible:marks": run_lib((a0,a1) => run_loop($annotation_visible_marks(str_in(a0),str_in(a1))), 2),
  "annotation_visible:cut_mark_go": run_lib((a0,a1,a2,a3) => run_loop($annotation_visible_cut_mark_go(str_in(a0),str_in(a1),str_in(a2),a3)), 4),
  "annotation_visible:cut_mark_found": run_lib((a0,a1,a2) => run_loop($annotation_visible_cut_mark_found(str_in(a0),str_in(a1),a2)), 3),
  "annotation_visible:cut_mark": run_lib((a0,a1) => run_loop($annotation_visible_cut_mark(str_in(a0),str_in(a1))), 2),
  "annotation_visible:rest_go": run_lib((a0,a1,a2) => run_loop($annotation_visible_rest_go(str_in(a0),str_in(a1),a2)), 3),
  "annotation_visible:rest_found": run_lib((a0,a1,a2) => run_loop($annotation_visible_rest_found(str_in(a0),str_in(a1),a2)), 3),
  "annotation_visible:rest_after": run_lib((a0,a1) => run_loop($annotation_visible_rest_after(str_in(a0),str_in(a1))), 2),
  "annotation_visible:present": run_lib((a0) => run_loop($annotation_visible_present(a0)), 1),
  "annotation_visible:head_space": run_lib((a0) => run_loop($annotation_visible_head_space(str_in(a0))), 1),
  "annotation_visible:blank_go": run_lib((a0,a1) => run_loop($annotation_visible_blank_go(str_in(a0),a1)), 2),
  "annotation_visible:blank": run_lib((a0) => run_loop($annotation_visible_blank(str_in(a0))), 1),
  "annotation_visible:before_last": run_lib((a0) => str_out(run_loop($annotation_visible_before_last(str_in(a0)))), 1),
  "annotation_visible:tail_checked": run_lib((a0,a1) => run_loop($annotation_visible_tail_checked(str_in(a0),a1)), 2),
  "annotation_visible:tail_of": run_lib((a0) => run_loop($annotation_visible_tail_of(a0)), 1),
  "annotation_visible:suffix_of": run_lib((a0) => run_loop($annotation_visible_suffix_of(a0)), 1),
  "annotation_visible:context_tail": run_lib((a0,a1) => run_loop($annotation_visible_context_tail(str_in(a0),a1)), 2),
  "annotation_visible:context_found": run_lib((a0) => run_loop($annotation_visible_context_found(a0)), 1),
  "annotation_visible:context_fast": run_lib((a0) => run_loop($annotation_visible_context_fast(str_in(a0))), 1),
  "annotation_visible:context": run_lib((a0) => run_loop($annotation_visible_context(str_in(a0))), 1),
  "annotation_visible:tag_prepend": run_lib((a0,a1) => run_loop($annotation_visible_tag_prepend(str_in(a0),a1)), 2),
  "annotation_visible:tag_items": run_lib((a0) => run_loop($annotation_visible_tag_items(a0)), 1),
  "annotation_visible:tags": run_lib((a0) => run_loop($annotation_visible_tags(a0)), 1),
  "annotation_visible:fields": run_lib((a0,a1,a2) => run_loop($annotation_visible_fields(str_in(a0),a1,a2)), 3),
  "decode": run_lib((a0) => run_loop($decode(a0)), 1),
  "encode": run_lib((a0) => run_loop($encode(a0)), 1),
  "create": run_lib((a0) => run_loop($create(a0)), 1),
  "update": run_lib((a0,a1) => run_loop($update(str_in(a0),a1)), 2),
  "plan": run_lib((a0,a1) => run_loop($plan(a0,str_in(a1))), 2),
  "load": run_lib((a0,a1,a2) => run_loop($load(str_in(a0),a1,a2)), 3),
  "loaded_fields": run_lib((a0) => run_loop($loaded_fields(a0)), 1),
  "visible_fields": run_lib((a0,a1,a2) => run_loop($visible_fields(str_in(a0),a1,a2)), 3),
  "visible_tags": run_lib((a0) => run_loop($visible_tags(a0)), 1),
  "json_null": run_lib(() => run_loop($json_null()), 0),
};
