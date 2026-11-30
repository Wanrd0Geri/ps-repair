// 配方：patch_copy
// 用途：邻近贴片：复制源图层、整体平移 dx/dy，蒙版只露目标区，用同一平面上完整的结构盖住烂掉的地方
//   （有结构线的木板、砖、瓦上去杂物，一两处瓦片粘连、木条融合）。
// 参数：
//   doc_id       int      默认=当前文档
//   selection    选区     必填   目标区（要盖住的缺陷范围）：{"rect":[x0,y0,x1,y1]} / {"polygon":[[x,y],...]} / {"channel":"名"} / "current"
//   dx, dy       number   必填   副本平移量（像素，右/下为正，不能都为 0）。目标区里 (x,y) 处显示的是源图 (x−dx, y−dy) 的内容；
//                                 例：干净的瓦在缺陷左边 120 像素 → dx=120, dy=0
//   layer_id     int      默认=当前图层   源图层（必须是普通像素层），一般传背景层
//   source       str      默认="layer"   "merged"=先盖印全部可见图层再复制
//   expand_px    int      默认=0   蒙版比目标区外扩几像素（≥0 整数）
//   feather_px   number   默认=0   蒙版羽化（≥0；建筑硬边 1-2）
//   label / allow_duplicate   同〔像素组〕
// 产出：图层「修_patch_copy_<label>」（平移后的副本 + 目标区蒙版）；返回 target_rect、sample_rect（取样区在原图上的范围，只核对画布几何）
// 验证：2026-11-30 PS 27.10.0 已验证（tests/run_tests.py）
// 费用/限制：本地、不扣积分；只平移，不旋转、不翻转、不缩放。取样区超出画布报 SAMPLE_OUT_OF_CANVAS，这时用户原来的选区（或无选区）原样恢复。
//   源图层本身有透明处或带用户蒙版时，取样区可能盖不实：用 source:"merged" 或导出核对。
//   对不齐时不要加羽化盖：删掉这层（layer_ops delete）换 dx/dy 再跑，或另取一块。

// 目标外框（含羽化余量）先裁到画布，再反推取样框；裁过的部分本来就不在画内，不算越界。
function sampleRect(doc, tb, dx, dy, pad) {
  var W = num(doc.width), H = num(doc.height);
  var o = [Math.max(0, tb[0] - pad), Math.max(0, tb[1] - pad), Math.min(W, tb[2] + pad), Math.min(H, tb[3] + pad)];
  if (o[2] <= o[0] || o[3] <= o[1]) fail('EMPTY_SELECTION', '目标区不在画布内');
  var sr = [o[0] - dx, o[1] - dy, o[2] - dx, o[3] - dy];
  if (sr[0] < 0 || sr[1] < 0 || sr[2] > W || sr[3] > H)
    fail('SAMPLE_OUT_OF_CANVAS', '取样区 [' + sr.join(',') + '] 超出画布 ' + W + '×' + H + '，换 dx/dy');
  return sr;
}
// 动选区前先把用户原选区存进临时通道；检查不过就恢复原样（原来没有选区就恢复成无选区）。
var ORIG_CHANNEL = '__psrepair_orig_sel';
function saveOrigSelection(doc) {
  if (!hasSelection(doc)) return false;
  var old = findChannel(doc, ORIG_CHANNEL); if (old) old.remove();
  var d = new ActionDescriptor(); var r = new ActionReference();
  r.putProperty(cTID('Chnl'), cTID('fsel')); d.putReference(cTID('null'), r);
  d.putString(cTID('Nm  '), ORIG_CHANNEL);
  executeAction(cTID('Dplc'), d, DialogModes.NO);
  return true;
}
function restoreOrigSelection(doc, had) {
  try {
    var ch = findChannel(doc, ORIG_CHANNEL);
    if (had && ch) doc.selection.load(ch, SelectionType.REPLACE, false); else doc.selection.deselect();
  } catch (e) {}
}
function dropOrigSelection(doc) { try { var ch = findChannel(doc, ORIG_CHANNEL); if (ch) ch.remove(); } catch (e) {} }

function run(args) {
  var doc = getDoc(args);
  var dx = reqNum(args, 'dx'), dy = reqNum(args, 'dy');
  if (dx == 0 && dy == 0) fail('BAD_ARG', 'dx、dy 不能都为 0');
  var ex = numArg(args, 'expand_px', 0), fe = numArg(args, 'feather_px', 0);
  if (ex < 0 || ex != Math.round(ex)) fail('BAD_ARG', 'expand_px 需要 ≥0 的整数');
  if (fe < 0) fail('BAD_ARG', 'feather_px 需要 ≥0');
  var spec = opt(args, 'selection', null);
  if (spec === null || spec === 'none' || spec === 'all') fail('BAD_ARG', '需要 selection（目标区），不能是 none/all');
  var hadOrig = saveOrigSelection(doc);
  var tb, sr;
  try {
    applySelection(doc, spec);
    expandSelection(doc, ex);
    tb = selBounds(doc);
    if (!tb) fail('NO_SELECTION', '目标区为空');
    sr = sampleRect(doc, tb, dx, dy, Math.ceil(fe));
  } catch (e0) {
    restoreOrigSelection(doc, hadOrig);
    throw e0;
  } finally {
    dropOrigSelection(doc);
  }
  stashSelection(doc);
  var work = null, info;
  try {
    work = makeWorkLayer(doc, args, 'patch_copy');
    doc.selection.deselect();
    work.translate(px(dx), px(dy));
    unstashSelection(doc);
    makeMask('RvlS');
    info = finishLayer(doc, work, args);
  } catch (e) {
    discardLayer(work);
    throw e;
  } finally {
    dropStash(doc);
  }
  info.target_rect = tb;
  info.sample_rect = sr;
  info.offset = [dx, dy];
  return info;
}
