// 配方：text_layer
// 用途：新建文字层，重做乱码招牌、假标识（用户给出正确文字后）。
// 参数：
//   doc_id     int      默认=当前文档
//   text       str      必填   文字内容；换行用 \r
//   x, y       number   必填   第一行基线起点的像素坐标（左对齐时是左端，居中时是中点）
//   size       number   默认=48   字号（像素）
//   font       str      默认=PS 当前默认字体   PostScript 名，如 "PingFangSC-Regular"、"SourceHanSerifSC-Bold"、"MicrosoftYaHei"；中文必须给中文字体
//   rgb        [r,g,b]  默认=[255,255,255]
//   justify    str      默认="left"   left|center|right
//   tracking   number   默认=0   字距（千分之一 em）
//   opacity    number   默认=100
//   layer_id   int      默认=当前图层   新层插在它上方
//   label / allow_duplicate   同〔像素组〕
// 产出：文字图层「修_text_layer_<label>」（可在 PS 里继续改字）；返回 bounds
// 验证：2026-11-30 PS 27.10.0 已验证（tests/run_tests.py，英文默认字体）；中文字体未测
// 费用/限制：本地、不扣积分；只做平面横排文字。透视、弧形、做旧要在 PS 里手动变形或回局部重绘。
//   字体名不存在报 FONT_NOT_FOUND（用 PostScript 名，不是显示名）。

var JUSTIFY = { left: 'LEFT', center: 'CENTER', right: 'RIGHT' };

function run(args) {
  var doc = getDoc(args);
  var txt = opt(args, 'text', '');
  if (!txt) fail('BAD_ARG', '需要 text');
  var x = Number(opt(args, 'x', NaN)), y = Number(opt(args, 'y', NaN));
  if (isNaN(x) || isNaN(y)) fail('BAD_ARG', '需要 x、y（像素）');
  var size = Number(opt(args, 'size', 48));
  if (!(size > 0 && size <= 5000)) fail('BAD_ARG', 'size 0-5000');
  var j = JUSTIFY[opt(args, 'justify', 'left')];
  if (!j) fail('BAD_ARG', 'justify 只能是 left/center/right');
  var rgb = opt(args, 'rgb', [255, 255, 255]);
  var font = opt(args, 'font', null);
  if (font) { try { app.fonts.getByName(font); } catch (eF) { fail('FONT_NOT_FOUND', '没有 PostScript 名为「' + font + '」的字体'); } }
  var anchor = null;
  if (opt(args, 'layer_id', null) !== null) anchor = findLayer(doc, args.layer_id);
  else anchor = doc.activeLayer;
  var layer = null;
  try {
    doc.activeLayer = anchor;
    layer = doc.artLayers.add();
    layer.kind = LayerKind.TEXT;
    var t = layer.textItem;
    t.kind = TextType.POINTTEXT;
    t.contents = String(txt);
    t.size = new UnitValue(size, 'px');
    if (font) t.font = font;
    var c = new SolidColor(); c.rgb.red = rgb[0]; c.rgb.green = rgb[1]; c.rgb.blue = rgb[2];
    t.color = c;
    t.justification = Justification[j];
    t.tracking = Number(opt(args, 'tracking', 0));
    t.position = [px(x), px(y)];
    layer.opacity = Number(opt(args, 'opacity', 100));
    layer.name = fixName('text_layer', opt(args, 'label', ''));
  } catch (e) {
    discardLayer(layer);
    throw e;
  }
  doc.activeLayer = layer;
  var info = layerInfo(layer);
  info.font = layer.textItem.font;
  return info;
}
