// 配方：filter_median
// 用途：中间值：去零星亮点、坏点和细碎噪点，比高斯模糊更保边。
// 参数：
//   doc_id       int      默认=当前文档
//   radius       number   默认=2   1-500 像素
//   selection    选区     默认=沿用当前选区；无选区=整层（蒙版全显）
//   layer_id / source / expand_px / feather_px / label / allow_duplicate   同〔像素组〕
// 产出：图层「修_filter_median_<label>」= 源图层副本（滤镜后）+ 选区蒙版；结束后取消选区
// 验证：2026-11-30 PS 27.10.0 已验证（tests/run_tests.py）
// 费用/限制：本地、不扣积分；半径大了会把细线条吃掉，蒙版只露有亮点的地方。

function run(args) {
  var doc = getDoc(args);
  var r = Number(opt(args, 'radius', 2));
  if (!(r >= 1 && r <= 500)) fail('BAD_ARG', 'radius 1-500');
  return filterFlow(doc, args, 'filter_median', r * 2, function (layer) { layer.applyMedianNoise(r); });
}
