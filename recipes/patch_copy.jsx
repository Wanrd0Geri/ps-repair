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
// 费用/限制：本地、不扣积分；只平移，不旋转、不翻转、不缩放。取样区超出画布报 SAMPLE_OUT_OF_CANVAS（rect/polygon 在改选区前就拦下）。
//   源图层本身有透明处或带用户蒙版时，取样区可能盖不实：用 source:"merged" 或导出核对。
//   对不齐时不要加羽化盖：删掉这层（layer_ops delete）换 dx/dy 再跑，或另取一块。

// 目标外框（含外扩、羽化余量）先裁到画布，再反推取样框；裁过的部分本来就不在画内，不算越界。
function sampleRect(doc, tb, dx, dy, pad) {
  var W = num(doc.width), H = num(doc.height);
  var o = [Math.max(0, tb[0] - pad), Math.max(0, tb[1] - pad), Math.min(W, tb[2] + pad), Math.min(H, tb[3] + pad)];
  if (o[2] <= o[0] || o[3] <= o[1]) fail('EMPTY_SELECTION', '目标区不在画布内');
  var sr = [o[0] - dx, o[1] - dy, o[2] - dx, o[3] - dy];
  if (sr[0] < 0 || sr[1] < 0 || sr[2] > W || sr[3] > H)
    fail('SAMPLE_OUT_OF_CANVAS', '取样区 [' + sr.join(',') + '] 超出画布 ' + W + '×' + H + '，换 dx/dy');
  return sr;
}
function specBounds(spec) {
  if (spec && spec.rect) return [spec.rect[0], spec.rect[1], spec.rect[2], spec.rect[3]];
  if (spec && spec.polygon && spec.polygon instanceof Array && spec.polygon.length >= 3) {
    var b = [1e9, 1e9, -1e9, -1e9];
    for (var i = 0; i < spec.polygon.length; i++) {
      var p = spec.polygon[i];
      b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]);
    }
    return b;
  }
  return null;
}

function run(args) {
  var doc = getDoc(args);
  if (args.dx === undefined || args.dy === undefined) fail('BAD_ARG', '需要 dx、dy（像素）');
  var dx = numArg(args, 'dx', 0), dy = numArg(args, 'dy', 0);
  if (dx == 0 && dy == 0) fail('BAD_ARG', 'dx、dy 不能都为 0');
  var ex = numArg(args, 'expand_px', 0), fe = numArg(args, 'feather_px', 0);
  if (ex < 0 || ex != Math.round(ex)) fail('BAD_ARG', 'expand_px 需要 ≥0 的整数');
  if (fe < 0) fail('BAD_ARG', 'feather_px 需要 ≥0');
  var spec = opt(args, 'selection', null);
  if (spec === null || spec === 'none' || spec === 'all') fail('BAD_ARG', '需要 selection（目标区），不能是 none/all');
  var pad = ex + Math.ceil(fe);
  var pre = specBounds(spec);
  if (pre) sampleRect(doc, pre, dx, dy, pad);  // 能按参数算的先拦，不动用户当前选区
  applySelection(doc, spec);
  expandSelection(doc, ex);
  var tb = selBounds(doc);
  if (!tb) fail('NO_SELECTION', '目标区为空');
  var sr = sampleRect(doc, tb, dx, dy, Math.ceil(fe));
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
