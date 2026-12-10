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

function $storage_replace(_segment_0, _lines_0) {
  if (_segment_0.$ === "Raw") {
    const _text_0 = _segment_0["text"];
    return {$: "Raw", "text": _text_0};
  } else {
    const _id_0 = _segment_0["id"];
    return {$: "Annotation", "id": _id_0, "lines": _lines_0};
  }
}

function $storage_edit_at(_segments_0, _index_0, _lines_0) {
  if (_segments_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _h_0 = _segments_0["head"];
    const _t_0 = _segments_0["tail"];
    if (_index_0 == 0) {
      return {$: "Con", "head": $$storage_replace(_h_0, _lines_0), "tail": _t_0};
    } else {
      const _p_0 = (_index_0 - 1);
      return {$: "Con", "head": _h_0, "tail": $$storage_edit_at(_t_0, _p_0, _lines_0)};
    }
  }
}

function $storage_outline_segment(_segment_0) {
  if (_segment_0.$ === "Raw") {
    const _text_0 = _segment_0["text"];
    return {$: "Prose", "text": _text_0};
  } else {
    const _id_0 = _segment_0["id"];
    return {$: "AnnotationKey", "id": _id_0};
  }
}

function $storage_outline(_segments_0) {
  if (_segments_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _h_0 = _segments_0["head"];
    const _t_0 = _segments_0["tail"];
    return {$: "Con", "head": $$storage_outline_segment(_h_0), "tail": $$storage_outline(_t_0)};
  }
}

function $storage_append_segments(_xs_0, _ys_0) {
  if (_xs_0.$ === "Nil") {
    return _ys_0;
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    return {$: "Con", "head": _h_0, "tail": $$storage_append_segments(_t_0, _ys_0)};
  }
}

function $storage_length(_xs_0) {
  if (_xs_0.$ === "Nil") {
    return 0;
  } else {
    const _t_0 = _xs_0["tail"];
    return nat_chk($$storage_length(_t_0) + 1);
  }
}

function $insert_at(_index_0, _xs_0, _segment_0) {
  if (_index_0 == 0) {
    return {$: "Con", "head": _segment_0, "tail": _xs_0};
  } else {
    const _p_0 = (_index_0 - 1);
    if (_xs_0.$ === "Nil") {
      return {$: "Nil"};
    } else {
      const _h_0 = _xs_0["head"];
      const _t_0 = _xs_0["tail"];
      return {$: "Con", "head": _h_0, "tail": $$insert_at(_p_0, _t_0, _segment_0)};
    }
  }
}

function $remove_at(_xs_0, _index_0) {
  if (_xs_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    if (_index_0 == 0) {
      return _t_0;
    } else {
      const _p_0 = (_index_0 - 1);
      return {$: "Con", "head": _h_0, "tail": $$remove_at(_t_0, _p_0)};
    }
  }
}

function $restore_at(_xs_0, _index_0, _original_0) {
  if (_xs_0.$ === "Nil") {
    return {$: "Nil"};
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    if (_index_0 == 0) {
      return {$: "Con", "head": _original_0, "tail": _t_0};
    } else {
      const _p_0 = (_index_0 - 1);
      return {$: "Con", "head": _h_0, "tail": $$restore_at(_t_0, _p_0, _original_0)};
    }
  }
}

function $undo(_document_0, _receipt_0) {
  if (_receipt_0.$ === "Created") {
    const _index_0 = _receipt_0["index"];
    return $remove_at(_document_0, _index_0);
  } else if (_receipt_0.$ === "Updated") {
    const _index_1 = _receipt_0["index"];
    const _original_0 = _receipt_0["original"];
    return $restore_at(_document_0, _index_1, _original_0);
  } else if (_receipt_0.$ === "Deleted") {
    const _index_2 = _receipt_0["index"];
    const _original_1 = _receipt_0["original"];
    return $insert_at(_index_2, _document_0, _original_1);
  } else {
    return _document_0;
  }
}

function $shift(_receipt_0) {
  if (_receipt_0.$ === "Created") {
    const _index_0 = _receipt_0["index"];
    return {$: "Created", "index": nat_chk(_index_0 + 1)};
  } else if (_receipt_0.$ === "Updated") {
    const _index_1 = _receipt_0["index"];
    const _original_0 = _receipt_0["original"];
    return {$: "Updated", "index": nat_chk(_index_1 + 1), "original": _original_0};
  } else if (_receipt_0.$ === "Deleted") {
    const _index_2 = _receipt_0["index"];
    const _original_1 = _receipt_0["original"];
    return {$: "Deleted", "index": nat_chk(_index_2 + 1), "original": _original_1};
  } else {
    return {$: "Unchanged"};
  }
}

function $lift(_head_0, _outcome_0) {
  if (_outcome_0.$ === "Rejected") {
    const _document_0 = _outcome_0["document"];
    const _error_0 = _outcome_0["error"];
    return {$: "Rejected", "document": {$: "Con", "head": _head_0, "tail": _document_0}, "error": _error_0};
  } else {
    const _document_1 = _outcome_0["document"];
    const _receipt_0 = _outcome_0["receipt"];
    const _observed_0 = _outcome_0["observed"];
    return {$: "Applied", "document": {$: "Con", "head": _head_0, "tail": _document_1}, "receipt": $$shift(_receipt_0), "observed": _observed_0};
  }
}

function $at_head(_head_0, _tail_0, _command_0) {
  if (_head_0.$ === "Raw") {
    const _text_0 = _head_0["text"];
    if (_command_0.$ === "Create") {
      const _id_0 = _command_0["id"];
      const _lines_0 = _command_0["lines"];
      return {$: "Applied", "document": {$: "Con", "head": {$: "Annotation", "id": _id_0, "lines": _lines_0}, "tail": {$: "Con", "head": {$: "Raw", "text": _text_0}, "tail": _tail_0}}, "receipt": {$: "Created", "index": 0}, "observed": {$: "None"}};
    } else if (_command_0.$ === "Read") {
      return {$: "Rejected", "document": {$: "Con", "head": {$: "Raw", "text": _text_0}, "tail": _tail_0}, "error": {$: "NotAnnotation"}};
    } else if (_command_0.$ === "Update") {
      return {$: "Rejected", "document": {$: "Con", "head": {$: "Raw", "text": _text_0}, "tail": _tail_0}, "error": {$: "NotAnnotation"}};
    } else {
      return {$: "Rejected", "document": {$: "Con", "head": {$: "Raw", "text": _text_0}, "tail": _tail_0}, "error": {$: "NotAnnotation"}};
    }
  } else {
    const _oldid_0 = _head_0["id"];
    const _old_0 = _head_0["lines"];
    if (_command_0.$ === "Create") {
      const _id_1 = _command_0["id"];
      const _lines_2 = _command_0["lines"];
      return {$: "Applied", "document": {$: "Con", "head": {$: "Annotation", "id": _id_1, "lines": _lines_2}, "tail": {$: "Con", "head": {$: "Annotation", "id": _oldid_0, "lines": _old_0}, "tail": _tail_0}}, "receipt": {$: "Created", "index": 0}, "observed": {$: "None"}};
    } else if (_command_0.$ === "Read") {
      return {$: "Applied", "document": {$: "Con", "head": {$: "Annotation", "id": _oldid_0, "lines": _old_0}, "tail": _tail_0}, "receipt": {$: "Unchanged"}, "observed": {$: "Some", "value": {$: "Annotation", "id": _oldid_0, "lines": _old_0}}};
    } else if (_command_0.$ === "Update") {
      const _lines_3 = _command_0["lines"];
      return {$: "Applied", "document": {$: "Con", "head": {$: "Annotation", "id": _oldid_0, "lines": _lines_3}, "tail": _tail_0}, "receipt": {$: "Updated", "index": 0, "original": {$: "Annotation", "id": _oldid_0, "lines": _old_0}}, "observed": {$: "Some", "value": {$: "Annotation", "id": _oldid_0, "lines": _old_0}}};
    } else {
      return {$: "Applied", "document": _tail_0, "receipt": {$: "Deleted", "index": 0, "original": {$: "Annotation", "id": _oldid_0, "lines": _old_0}}, "observed": {$: "None"}};
    }
  }
}

function $at_end(_command_0) {
  if (_command_0.$ === "Create") {
    const _id_0 = _command_0["id"];
    const _lines_0 = _command_0["lines"];
    return {$: "Applied", "document": {$: "Con", "head": {$: "Annotation", "id": _id_0, "lines": _lines_0}, "tail": {$: "Nil"}}, "receipt": {$: "Created", "index": 0}, "observed": {$: "None"}};
  } else if (_command_0.$ === "Read") {
    return {$: "Rejected", "document": {$: "Nil"}, "error": {$: "Missing"}};
  } else if (_command_0.$ === "Update") {
    return {$: "Rejected", "document": {$: "Nil"}, "error": {$: "Missing"}};
  } else {
    return {$: "Rejected", "document": {$: "Nil"}, "error": {$: "Missing"}};
  }
}

function $apply(_document_0, _index_0, _command_0) {
  if (_document_0.$ === "Nil") {
    if (_index_0 == 0) {
      return $at_end(_command_0);
    } else {
      return {$: "Rejected", "document": {$: "Nil"}, "error": {$: "Missing"}};
    }
  } else {
    const _h_0 = _document_0["head"];
    const _t_0 = _document_0["tail"];
    if (_index_0 == 0) {
      return $at_head(_h_0, _t_0, _command_0);
    } else {
      const _p_0 = (_index_0 - 1);
      return $lift(_h_0, $$apply(_t_0, _p_0, _command_0));
    }
  }
}

function $document(_outcome_0) {
  if (_outcome_0.$ === "Rejected") {
    const _xs_0 = _outcome_0["document"];
    return _xs_0;
  } else {
    const _xs_1 = _outcome_0["document"];
    return _xs_1;
  }
}

function $rollback(_outcome_0) {
  if (_outcome_0.$ === "Rejected") {
    const _xs_0 = _outcome_0["document"];
    return _xs_0;
  } else {
    const _xs_1 = _outcome_0["document"];
    const _receipt_0 = _outcome_0["receipt"];
    return $undo(_xs_1, _receipt_0);
  }
}

function $get_receipt(_outcome_0) {
  if (_outcome_0.$ === "Rejected") {
    return {$: "None"};
  } else {
    const _receipt_0 = _outcome_0["receipt"];
    return {$: "Some", "value": _receipt_0};
  }
}

function $run(_requests_0, _initial_0) {
  if (_requests_0.$ === "Nil") {
    return {$: "End", "document": _initial_0};
  } else {
    const _t_0 = _requests_0["head"];
    const _index_0 = _t_0["index"];
    const _command_0 = _t_0["command"];
    const _rest_0 = _requests_0["tail"];
    const _outcome_0 = $$apply(_initial_0, _index_0, _command_0);
    return {$: "Step", "receipt": $$get_receipt(_outcome_0), "later": $$run(_rest_0, $$document(_outcome_0))};
  }
}

function $final($0) {
  for (;;) {
    {
      const _history_0 = $0;
      if (_history_0.$ === "End") {
        const _xs_0 = _history_0["document"];
        return _xs_0;
      } else {
        const _rest_0 = _history_0["later"];
        $0 = _rest_0;
        continue;
      }
    }
  }
}

function $rollback_frame(_receipt_0, _current_0) {
  if (_receipt_0.$ === "None") {
    return _current_0;
  } else {
    const _undo_receipt_0 = _receipt_0["value"];
    return $undo(_current_0, _undo_receipt_0);
  }
}

function $rollback_history(_history_0) {
  if (_history_0.$ === "End") {
    const _xs_0 = _history_0["document"];
    return _xs_0;
  } else {
    const _receipt_0 = _history_0["receipt"];
    const _rest_0 = _history_0["later"];
    return $rollback_frame(_receipt_0, $$rollback_history(_rest_0));
  }
}

function $render_segment(_segment_0) {
  if (_segment_0.$ === "Raw") {
    const _text_0 = _segment_0["text"];
    return _text_0;
  } else {
    const _lines_0 = _segment_0["lines"];
    return $String_concat(_lines_0);
  }
}

function $render(_document_0) {
  if (_document_0.$ === "Nil") {
    return "";
  } else {
    const _h_0 = _document_0["head"];
    const _t_0 = _document_0["tail"];
    const _x_0 = $$render_segment(_h_0);
    const _x_1 = $$render(_t_0);
    return (_x_0 + _x_1);
  }
}

function $observed(_outcome_0) {
  if (_outcome_0.$ === "Rejected") {
    return {$: "None"};
  } else {
    const _value_0 = _outcome_0["observed"];
    return _value_0;
  }
}

function $read_at(_document_0, _index_0) {
  return $observed($$apply(_document_0, _index_0, {$: "Read"}));
}

function $String_concat(_xs_0) {
  if (_xs_0.$ === "Nil") {
    return "";
  } else {
    const _h_0 = _xs_0["head"];
    const _t_0 = _xs_0["tail"];
    const _x_0 = $$String_concat(_t_0);
    return (_h_0 + _x_0);
  }
}

const $$storage_replace = $storage_replace;
const $$storage_edit_at = $storage_edit_at;
const $$storage_outline_segment = $storage_outline_segment;
const $$storage_outline = $storage_outline;
const $$storage_append_segments = $storage_append_segments;
const $$storage_length = $storage_length;
const $$insert_at = $insert_at;
const $$remove_at = $remove_at;
const $$restore_at = $restore_at;
const $$shift = $shift;
const $$apply = $apply;
const $$get_receipt = $get_receipt;
const $$document = $document;
const $$run = $run;
const $$rollback_history = $rollback_history;
const $$render_segment = $render_segment;
const $$render = $render;
const $$String_concat = $String_concat;export default {
  "storage:replace": run_lib((a0,a1) => run_loop($storage_replace(a0,a1)), 2),
  "storage:edit_at": run_lib((a0,a1,a2) => run_loop($storage_edit_at(a0,nat_in(a1),a2)), 3),
  "storage:outline_segment": run_lib((a0) => run_loop($storage_outline_segment(a0)), 1),
  "storage:outline": run_lib((a0) => run_loop($storage_outline(a0)), 1),
  "storage:append_segments": run_lib((a0,a1) => run_loop($storage_append_segments(a0,a1)), 2),
  "storage:length": run_lib((a0) => run_loop($storage_length(a0)), 1),
  "insert_at": run_lib((a0,a1,a2) => run_loop($insert_at(nat_in(a0),a1,a2)), 3),
  "remove_at": run_lib((a0,a1) => run_loop($remove_at(a0,nat_in(a1))), 2),
  "restore_at": run_lib((a0,a1,a2) => run_loop($restore_at(a0,nat_in(a1),a2)), 3),
  "undo": run_lib((a0,a1) => run_loop($undo(a0,a1)), 2),
  "shift": run_lib((a0) => run_loop($shift(a0)), 1),
  "lift": run_lib((a0,a1) => run_loop($lift(a0,a1)), 2),
  "at_head": run_lib((a0,a1,a2) => run_loop($at_head(a0,a1,a2)), 3),
  "at_end": run_lib((a0) => run_loop($at_end(a0)), 1),
  "apply": run_lib((a0,a1,a2) => run_loop($apply(a0,nat_in(a1),a2)), 3),
  "document": run_lib((a0) => run_loop($document(a0)), 1),
  "rollback": run_lib((a0) => run_loop($rollback(a0)), 1),
  "get_receipt": run_lib((a0) => run_loop($get_receipt(a0)), 1),
  "run": run_lib((a0,a1) => run_loop($run(a0,a1)), 2),
  "final": run_lib((a0) => run_loop($final(a0)), 1),
  "rollback_frame": run_lib((a0,a1) => run_loop($rollback_frame(a0,a1)), 2),
  "rollback_history": run_lib((a0) => run_loop($rollback_history(a0)), 1),
  "render_segment": run_lib((a0) => str_out(run_loop($render_segment(a0))), 1),
  "render": run_lib((a0) => str_out(run_loop($render(a0))), 1),
  "observed": run_lib((a0) => run_loop($observed(a0)), 1),
  "read_at": run_lib((a0,a1) => run_loop($read_at(a0,nat_in(a1))), 2),
};
