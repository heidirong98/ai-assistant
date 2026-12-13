# 知行插画
以下素材由内置 imagegen 生成。页面使用 CSS 按容器尺寸调整显示区域，题字、印章与交互控件独立排版。

## public/mountain.png
Create only a very wide panoramic ink wash Chinese shanshui horizontal scroll painting, 3:1 aspect ratio landscape. For a refined contemporary Chinese scholar's study. First 43 percent of the canvas on the LEFT is entirely unmarked blank very pale warm ivory rice paper that melts seamlessly into misty lake. Composition intentionally asymmetrical all visual interest is on the RIGHT half. All the important elements are in the middle horizontal strip between 30 and 70 percent from top because the image will be cropped on top and bottom. In hazy mist: gorgeous layered jagged mountain ranges in muted celadon, grey-green and inky dark pine jade, fine dry brush texture, great atmospheric depth. Rightmost dark detailed pine trees clinging to outcrop, craggy mountains climbing off the right edge. Broad calm empty lake of cream paper at base with a few hairline horizontal water ripples. A single very small black calligraphic wooden sampan boat with one tiny ferryman sitting in it at 60% across, 62% down. Above the boat to its right one small clear vermilion slightly muted orange painted disc of sun at 69% across 42% down. Several tiny black distant birds in open sky. Elegantly restrained, authentic sumi-e brush textures, light cream, gentle subtle mottled fine grain paper. No border, absolutely no words, no lettering or calligraphy, no seal or signature. Edge to edge pure painting, no UI.

## public/subjects.png
One editorial artwork triptych, landscape 2:1 image. Three equal-width vertical contiguous panels with NO gaps, NO dividers, NO text. First panel spans x=0 to 1/3; second spans x=1/3 to 2/3; third spans x=2/3 to 1. All three main subjects concentrated in middle band vertically, since top and bottom will be cropped to get landscape thumbnails. The three panels are three distinct contemporary sophisticated luxury book illustrations. Left panel: gorgeous abstract algorithmic luminous fine pale mint and light gold translucent strands, hundreds of glowing hairline threads forming sweeping intersecting sine wave hills of a digital network on a deep dark petrol teal background, atmospheric sparks, macro, modern science editorial generative artwork. Middle panel: warm photographic Kyoto luxury ryokan hotel, contemporary minimalist Japanese architecture with floor to ceiling glass warmly lit wooden sophisticated interior lamps, horizontal long cantilever roofs, reflecting pool in foreground, trees, in the distance at sunset layers of foggy mountains, soft golden hour light, caramel and honey tint, landscape architectural photograph. Right panel: poetic painterly vintage surreal illustration of psychology with a large side profile silhouette of a human head looking left in soft muted blue teal, filled with a double exposure of a bright cloudy sky and distant mountains, small birds, on a light apricot and cream paper background. Visually arresting and meditative. All bleed edge to edge. No words or text, no margins.

## public/bamboo.png
A very minimal traditional ink wash painting of two slender bamboo stalks rising in diagonal from bottom left with a few sprays of pointed, expressive, long elegant bamboo leaves. A faint second layer of distant bamboo. Japanese sumi-e style. Delicate, muted pale sage grey ink, varied strokes and brush texture on completely plain WHITE background. Isolated botanical vignette, portrait 3:4 aspect ratio, generous white space, graceful asymmetrical arrangement. A quiet hand drawn pale ink illustration for a traditional Chinese book margin. No text, no stamps no borders no characters no marks. No landscape.

## 小橘来信与阅读封面

2026 年 12 月为知行新绘的橘猫和江面场景来自内置 imagegen。晴日、荷塘和雪天按北京日期轮换。小橘划桨、打盹和举灯分别对应拆信、休息和回信。星星、灯和印记是独立的交互层。开启减弱动态效果时，保留点击和文字反馈，停用漂移、闪光和入场动画。图片没有用户文字。

| 素材 | 生成提示词 |
| --- | --- |
| 小橘送信 | [晴日](../public/letters/arrival.webp.json)、[荷塘](../public/letters/lotus.webp.json)、[雪天](../public/letters/snow.webp.json) |
| 旅途与回礼 | [划桨](../public/letters/paddle.webp.json)、[打盹](../public/letters/rest.webp.json)、[举灯](../public/letters/lantern.webp.json) |
| 八篇内置选读的独立题图 | [两列四行封面图集](../public/reading/covers.webp.json) |

[来信](../app/letter.tsx)只加载当前画面。[阅读题图](../app/cover.tsx)按内置文章顺序定位图集，私有藏书沿用主题配图。添加或调换内置选篇时同步核对图集顺序。素材已转成 WebP，提示词和生成时间与对应图片放在同一目录。
