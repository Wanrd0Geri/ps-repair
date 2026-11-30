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
// 费用/限制：本地、不扣积分；只平移，不旋转、不翻转、不缩放。取样区超出画布报 SAMPLE_OUT_OF_CANVAS；任何失败都把用户原来的选区（或无选区）原样恢复。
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
// 动选区前先把用户原选区存进一个本次新起名的临时通道（不会和用户已有通道重名），只清理这个通道。
// 整条配方失败都恢复原选区（原来没有选区就恢复成无选区）；恢复失败时保留备份通道，错误里写明通道名。
function saveOrigSelection(doc) {
  if (!hasSelection(doc)) return null;
  var name;
  do { name = '__psrepair_orig_' + (new Date().getTime()) + '_' + Math.floor(Math.random() * 1e6); } while (findChannel(doc, name));
  var d = new ActionDescriptor(); var r = new ActionReference();
  r.putProperty(cTID('Chnl'), cTID('fsel')); d.putReference(cTID('null'), r);
  d.putString(cTID('Nm  '), name);
  executeAction(cTID('Dplc'), d, DialogModes.NO);
  var ch = findChannel(doc, name);
  if (!ch) fail('INTERNAL', '原选区备份失败');
  return ch;
}
function restoreOrigSelection(doc, ch, err) {
  try {
    if (ch) doc.selection.load(ch, SelectionType.REPLACE, false); else doc.selection.deselect();
  } catch (eR) {
    fail('RESTORE_FAILED', String(err) + '；且恢复原选区失败（' + eR + '），原选区备份保留在通道「' + (ch ? ch.name : '无') + '」');
  }
}
function dropOrigSelection(ch) {
  if (!ch) return null;
  try { var n = ch.name; ch.remove(); return null; } catch (eD) { return n || '?'; }
}

function run(args) {
  var doc = getDoc(args);
  var dx = reqNum(args, 'dx'), dy = reqNum(args, 'dy');
  if (dx == 0 && dy == 0) fail('BAD_ARG', 'dx、dy 不能都为 0');
  var ex = numArg(args, 'expand_px', 0), fe = numArg(args, 'feather_px', 0);
  if (ex < 0 || ex != Math.round(ex)) fail('BAD_ARG', 'expand_px 需要 ≥0 的整数');
  if (fe < 0) fail('BAD_ARG', 'feather_px 需要 ≥0');
  var spec = opt(args, 'selection', null);
  if (spec === null || spec === 'none' || spec === 'all') fail('BAD_ARG', '需要 selection（目标区），不能是 none/all');
  var orig = saveOrigSelection(doc);
  var tb, sr, work = null, info, stashed = false;
  try {
    applySelection(doc, spec);
    expandSelection(doc, ex);
    tb = selBounds(doc);
    if (!tb) fail('NO_SELECTION', '目标区为空');
    sr = sampleRect(doc, tb, dx, dy, Math.ceil(fe));
    stashSelection(doc); stashed = true;
    work = makeWorkLayer(doc, args, 'patch_copy');
    doc.selection.deselect();
    work.translate(px(dx), px(dy));
    unstashSelection(doc);
    makeMask('RvlS');
    info = finishLayer(doc, work, args);
  } catch (e) {
    discardLayer(work);
    if (stashed) dropStash(doc);
    restoreOrigSelection(doc, orig, e);  // 恢复失败会改抛 RESTORE_FAILED，备份通道不删
    dropOrigSelection(orig);
    throw e;
  }
  dropStash(doc);
  var left = dropOrigSelection(orig);
  if (left) info.leftover_channel = left;
  info.target_rect = tb;
  info.sample_rect = sr;
  info.offset = [dx, dy];
  return info;
}
