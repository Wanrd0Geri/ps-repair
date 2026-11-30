// 配方：text_layer
// 用途：新建文字层，重做乱码招牌、假标识（用户给出正确文字后）。
// 参数：
//   doc_id     int      默认=当前文档
//   text       str      必填   文字内容（非空字符串）；换行用 \r
//   x, y       number   必填   第一行基线起点的像素坐标（左对齐时是左端，居中时是中点）
//   size       number   默认=48   字号（像素，0-5000）
//   font       str      默认=PS 当前默认字体   PostScript 名，如 "PingFangSC-Regular"、"SourceHanSerifSC-Bold"、"MicrosoftYaHei"；
//                       text 含中日韩文字时必填（否则报 FONT_REQUIRED）
//   rgb        [r,g,b]  默认=[255,255,255]   各 0-255
//   justify    str      默认="left"   left|center|right
//   tracking   number   默认=0   字距（千分之一 em）
//   opacity    number   默认=100   0-100
//   layer_id   int      默认=当前图层   新层插在它上方
//   label / allow_duplicate   同〔像素组〕
// 产出：文字图层「修_text_layer_<label>」（可在 PS 里继续改字）；返回 bounds。
//   例外：不建蒙版、不看选区（是否有选区都不影响）；要限制显示范围，事后用 mask_from_selection 补蒙版。
// 验证：2026-11-30 PS 27.10.0 已验证（tests/run_tests.py：英文默认字体、中文 PingFangSC）
// 费用/限制：本地、不扣积分；只做平面横排文字。透视、弧形、做旧要在 PS 里手动变形或回局部重绘。
//   字体名不存在报 FONT_NOT_FOUND（用 PostScript 名，不是显示名）。

var JUSTIFY = { left: 'LEFT', center: 'CENTER', right: 'RIGHT' };

function run(args) {
  var doc = getDoc(args);
  var txt = opt(args, 'text', null);
  if (typeof txt != 'string' || !txt) fail('BAD_ARG', '需要非空字符串 text');
  if (args.x === undefined || args.y === undefined) fail('BAD_ARG', '需要 x、y（像素）');
  var x = numArg(args, 'x', 0), y = numArg(args, 'y', 0);
  var size = numArg(args, 'size', 48);
  if (!(size > 0 && size <= 5000)) fail('BAD_ARG', 'size 0-5000');
  var jk = opt(args, 'justify', 'left');
  if (!JUSTIFY.hasOwnProperty(jk)) fail('BAD_ARG', 'justify 只能是 left/center/right');
  var tracking = numArg(args, 'tracking', 0);
  var opacity = numArg(args, 'opacity', 100);
  if (!(opacity >= 0 && opacity <= 100)) fail('BAD_ARG', 'opacity 0-100');
  var rgb = opt(args, 'rgb', [255, 255, 255]);
  if (!(rgb instanceof Array) || rgb.length != 3) fail('BAD_ARG', 'rgb 需要 [r,g,b]');
  for (var i = 0; i < 3; i++)
    if (typeof rgb[i] != 'number' || !(rgb[i] >= 0 && rgb[i] <= 255)) fail('BAD_ARG', 'rgb 各通道 0-255');
  var font = opt(args, 'font', null);
  if (font !== null) {
    if (typeof font != 'string' || !font) fail('BAD_ARG', 'font 需要 PostScript 名字符串');
    try { app.fonts.getByName(font); } catch (eF) { fail('FONT_NOT_FOUND', '没有 PostScript 名为「' + font + '」的字体'); }
  } else if (/[　-鿿가-힯＀-￯]/.test(txt)) {
    fail('FONT_REQUIRED', 'text 含中日韩文字，需要给 font（中文字体的 PostScript 名）');
  }
  var anchor = (opt(args, 'layer_id', null) !== null) ? findLayer(doc, args.layer_id) : doc.activeLayer;
  var layer = null, info;
  try {
    doc.activeLayer = anchor;
    layer = doc.artLayers.add();
    layer.name = fixName('text_layer', opt(args, 'label', ''));  // 先命名：中途失败也能被 discardLayer 认出来删掉
    layer.kind = LayerKind.TEXT;
    var t = layer.textItem;
    t.kind = TextType.POINTTEXT;
    t.contents = txt;
    t.size = new UnitValue(size, 'px');
    if (font !== null) t.font = font;
    var c = new SolidColor(); c.rgb.red = rgb[0]; c.rgb.green = rgb[1]; c.rgb.blue = rgb[2];
    t.color = c;
    t.justification = Justification[JUSTIFY[jk]];
    t.tracking = tracking;
    t.position = [px(x), px(y)];
    layer.opacity = opacity;
    layer.name = fixName('text_layer', opt(args, 'label', ''));  // 改 contents 可能把层名改成文字内容，再设一次
    doc.activeLayer = layer;
    info = layerInfo(layer);
    info.font = t.font;
  } catch (e) {
    discardLayer(layer);
    throw e;
  }
  return info;
}
