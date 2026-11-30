// 配方：filter_motion_blur
// 用途：动感模糊：把水面倒影拉虚（角度 90 = 竖向）、做顺着运动方向的拖影。
// 参数：
//   doc_id       int      默认=当前文档
//   angle        number   默认=90   -360 到 360 度；0=水平，90=竖直
//   distance     number   默认=10   1-2000 像素
//   selection    选区     默认=沿用当前选区；无选区=整层（蒙版全显）
//   layer_id / source / expand_px / feather_px / label / allow_duplicate   同〔像素组〕
// 产出：图层「修_filter_motion_blur_<label>」= 源图层副本（滤镜后）+ 选区蒙版；结束后取消选区
// 验证：2026-11-30 PS 27.10.0 已验证（tests/run_tests.py）
// 费用/限制：本地、不扣积分。只在选区外接框加 distance 余量的矩形里计算。

function run(args) {
  var doc = getDoc(args);
  var a = Number(opt(args, 'angle', 90));
  var d = Number(opt(args, 'distance', 10));
  if (!(a >= -360 && a <= 360)) fail('BAD_ARG', 'angle -360 到 360');
  if (!(d >= 1 && d <= 2000)) fail('BAD_ARG', 'distance 1-2000');
  return filterFlow(doc, args, 'filter_motion_blur', d, function (layer) { layer.applyMotionBlur(a, d); });
}
