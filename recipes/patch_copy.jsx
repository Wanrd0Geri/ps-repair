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
//   expand_px    int      默认=0   蒙版比目标区外扩几像素
//   feather_px   number   默认=0   蒙版羽化（建筑硬边 1-2）
//   label / allow_duplicate   同〔像素组〕
// 产出：图层「修_patch_copy_<label>」（平移后的副本 + 目标区蒙版）；返回 sample_rect（取样区在原图上的范围）
// 验证：2026-11-30 PS 27.10.0 已验证（tests/run_tests.py）
// 费用/限制：本地、不扣积分；只平移，不旋转、不翻转、不缩放。取样区超出画布报 SAMPLE_OUT_OF_CANVAS。
//   对不齐时不要加羽化盖：删掉这层（layer_ops delete）换 dx/dy 再跑，或另取一块。

function run(args) {
  var doc = getDoc(args);
  var dx = Number(opt(args, 'dx', NaN)), dy = Number(opt(args, 'dy', NaN));
  if (isNaN(dx) || isNaN(dy)) fail('BAD_ARG', '需要 dx、dy（像素）');
  if (dx == 0 && dy == 0) fail('BAD_ARG', 'dx、dy 不能都为 0');
  if (opt(args, 'selection', null) === null) fail('BAD_ARG', '需要 selection（目标区）');
  applySelection(doc, args.selection);
  expandSelection(doc, opt(args, 'expand_px', 0));
  var tb = selBounds(doc);
  var f = Math.ceil(Number(opt(args, 'feather_px', 0)));
  var sr = [tb[0] - dx - f, tb[1] - dy - f, tb[2] - dx + f, tb[3] - dy + f];
  if (sr[0] < 0 || sr[1] < 0 || sr[2] > num(doc.width) || sr[3] > num(doc.height))
    fail('SAMPLE_OUT_OF_CANVAS', '取样区 [' + sr.join(',') + '] 超出画布 ' + num(doc.width) + '×' + num(doc.height) + '，换 dx/dy');
  stashSelection(doc);
  var work = null;
  try {
    work = makeWorkLayer(doc, args, 'patch_copy');
    doc.selection.deselect();
    work.translate(px(dx), px(dy));
    unstashSelection(doc);
    makeMask('RvlS');
  } catch (e) {
    discardLayer(work);
    throw e;
  } finally {
    dropStash(doc);
  }
  var info = finishLayer(doc, work, args);
  info.target_rect = tb;
  info.sample_rect = sr;
  info.offset = [dx, dy];
  return info;
}
