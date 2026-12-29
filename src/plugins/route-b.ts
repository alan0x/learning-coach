// Route B (OLL decision 0032; Phase 1 trial, default-on since Phase 2A, owner 2026-12-06): the model writes component
// calls and sets, Coach checks them against each component's signature (OLL's own, the one source) and passes them to
// OLL unchanged. A lesson whose Jev top scorer is a route B component uses this protocol; LEARNING_COACH_ROUTE_B=0 offers
// none of it, and every request is as before.
import { ALGEBRA_TILES_STEPS, HUNDRED_GRID_AREAS } from "octos-lesson-language/plugin-math";
import { FIRST_PARTY_COMPONENTS, adjustableAddresses, belongsToValues, componentCardFacts, componentSignature, parameterLimits, requiredWhenText, requiredWhenValues, type ComponentCardState, type ComponentDefinition, type ComponentParameter } from "octos-lesson-language";

/**
 * The route B components Coach offers, by OLL id and major version: the two pilots, the data-chart family (Phase 2B-1,
 * OLL decision 0034), counters and groups (Phase 2B-2, OLL decision 0035), tape diagrams, bar models and ratio tables
 * (Phase 2B-3, OLL decision 0036), then fraction models (Phase 2B-4, OLL decision 0037), in the order of their Jev lines.
 * A tie between two of them goes to the earlier one.
 */
export const ROUTE_B_COMPONENTS = [
  "shared/bar_chart@1", "math/number_line_solution@1",
  "shared/dot_plot@1", "shared/line_graph@1", "shared/scatter_plot@1", "shared/picture_graph@1",
  "math/ten_frame@1", "math/part_whole@1", "math/equal_groups@1", "math/share@1",
  "math/compare_bars@1", "math/unit_bars@1", "math/ratio_table@1",
  "math/fraction_parts@1", "math/fraction_strips@1", "math/hundred_grid@1",
  // The number line family (Phase 2B-5, OLL decision 0039): steps shares its Jev line with the legacy recipe
  // number_line_steps (the solution line's precedent), so a make-ten lesson keeps the legacy pair (decision 2(a)).
  "math/number_line_steps@1", "math/number_line_skips@1", "math/number_line_points@1", "math/number_line_names@1",
  // Clocks, time lines and coins (Phase 2B-6a, OLL decision 0040).
  "math/clock@1", "math/time_line@1", "math/coins@1",
  // Measuring tools (Phase 2B-6b, OLL decision 0041).
  "math/ruler@1", "math/scale_reading@1", "math/protractor@1",
  // Algebra and area (Phase 2B-7a, OLL decision 0042).
  "math/area_model@1", "math/fraction_product@1", "math/algebra_tiles@1", "math/balance@1",
  // Probability and sets (Phase 2B-7b, OLL decision 0043).
  "math/chance@1", "math/sample_space@1", "math/venn@1", "math/two_way@1",
] as const;
export type RouteBComponent = typeof ROUTE_B_COMPONENTS[number];

/**
 * Jev's line for each component (the id Jev scores) and the feature the outline names it by: one per component, its
 * own short name, so the outline tells offered components apart (owner's question 10; decision 0032 §Coach).
 */
export const ROUTE_B_NAMES: Readonly<Record<RouteBComponent, string>> = {
  "shared/bar_chart@1": "bar_chart",
  "math/number_line_solution@1": "number_line_solution",
  "shared/dot_plot@1": "dot_plot",
  "shared/line_graph@1": "line_graph",
  "shared/scatter_plot@1": "scatter_plot",
  "shared/picture_graph@1": "picture_graph",
  "math/ten_frame@1": "ten_frame",
  "math/part_whole@1": "part_whole",
  "math/equal_groups@1": "equal_groups",
  "math/share@1": "share",
  "math/compare_bars@1": "compare_bars",
  "math/unit_bars@1": "unit_bars",
  "math/ratio_table@1": "ratio_table",
  "math/fraction_parts@1": "fraction_parts",
  "math/fraction_strips@1": "fraction_strips",
  "math/hundred_grid@1": "hundred_grid",
  "math/number_line_steps@1": "number_line_steps",
  "math/number_line_skips@1": "number_line_skips",
  "math/number_line_points@1": "number_line_points",
  "math/number_line_names@1": "number_line_names",
  "math/clock@1": "clock",
  "math/time_line@1": "clock_duration",
  "math/coins@1": "coins",
  "math/ruler@1": "ruler",
  "math/scale_reading@1": "scale_reading",
  "math/protractor@1": "protractor",
  "math/area_model@1": "area_model",
  "math/fraction_product@1": "fraction_product",
  "math/algebra_tiles@1": "algebra_tiles",
  "math/balance@1": "balance",
  "math/chance@1": "chance",
  "math/sample_space@1": "sample_space",
  "math/venn@1": "venn",
  "math/two_way@1": "two_way",
};

/**
 * What the component is for, in the request's language (Coach's own text, counted against the pilot): when it fits,
 * never which control the learner uses. The parameters' meanings come from OLL's signature (`routeBGuidance`).
 */
/** The tiles' steps by question, as OLL names them (the card writes the step's name): the guide states them (fix 6). */
const TILE_STEPS = Object.fromEntries(Object.entries(ALGEBRA_TILES_STEPS).map(([question, steps]) => [question, steps.map((name, index) => `${index} ${name}`).join("、")])) as Record<keyof typeof ALGEBRA_TILES_STEPS, string>;

const AREA_GRID_PRACTICE = 'area 为 square_decimeter 或 square_meter 时，每个 shaded 练习目标都要写 unit: "hundredths"，number 写小格数。';

const GUIDES: Readonly<Record<RouteBComponent, string>> = {
  "shared/bar_chart@1": "条形图：课给出各类别和它们的值，每类一根条；可以先画出前几根再画出其余，可以显示每根条的数、平均数和中位数，以及各类的值列成的表格；课中可以改变一根条的值、画出的条数，或显示哪些标记和表格。",
  "math/number_line_solution@1": "数轴上的不等式解集：relation 是解集的形式，a、b 是它边界上的数；只有一个边界的形式只用 a。课中可以改变形式和边界。",
  "shared/dot_plot@1": "点图：课给出一组测量值，每个值在数轴上画一个点，相同的值叠成一列；数轴的刻度由图按这些值定；可以先画出前几个点再画出其余，可以显示平均数、中位数，以及这些值列成的表格；课中可以改变一个值、画出的点数，或显示哪些标记和表格。",
  "shared/line_graph@1": "折线图：课按顺序给出各点的名字和值（如每天、每年），相邻的点用线段连起来；各点等距排开，每个点都给出 x 时按 x 排开；可以先画出前几个点再画出其余，可以显示每个点的数，以及各点的值列成的表格；课中可以改变一个点的值、画出的点数，或显示哪些数和表格。",
  "shared/scatter_plot@1": "散点图：课给出一组 x–y 数对，每对画一个点；可以先画出前几个点再画出其余，可以显示穿过已画出的点的最佳拟合线和它的方程（由图算出），或一条由斜率和高度定下的目测拟合线和它的方程，以及数对列成的表格；课中可以改变一个点的 y、画出的点数、目测线的斜率和高度，或显示哪条线和表格。",
  "shared/picture_graph@1": "象形图：课给出各类别和它们的个数（整数），每类一列图标，图例写出一个图标代表几个，不满一个图标的部分画成图标的一部分；每列上不写数；可以先画出前几列再画出其余，可以显示各类的个数列成的表格；课中可以改变一类的个数、画出的列数，或是否显示表格。",
  "math/ten_frame@1": "十格框：课给出一种或两种颜色的圆片各几个（各不超过 20），圆片按固定的放法放进十格框（或五格框）：第一种颜色的圆片是红色，第二种是蓝色；先放满上排再放下排，第二种颜色接着第一种放；划掉的是最后放进去的几个；框的个数跟着总数；程序算出总数、划掉后剩几个和补到下一个十还差几个，可以在框下写出两种颜色各几个、总数和剩几个；label 是卡片左上角的标题，写圆片代表的东西的名称：一个单独的名词，如糖果、铅笔、小鸡（「颗糖」「支铅笔」带着量词，「只」「棵」只是量词，都不是名称）；课中可以改变两种颜色各几个、划掉几个，或是否写出这些数。",
  "math/part_whole@1": "部分与整体图（数的分合）：layout 是 bond 时（默认）整体在上面的圆里，两个或三个部分在下面，用线连着；layout 是 bar 时画成线段图，整体是上面的一条，部分是下面一条里按比例分开的几段，两条一样长；20 以内的分与合用 bond，应用题、比 20 大的数或长度、钱这类量用 bar；given 写的是题目给出哪些数：parts 时题目给出各部分（parts 的各行），程序加出整体；whole_and_part 时题目给出整体和一个部分（whole 和 part），只有两个部分，程序算出另一部分；parts 只属于 parts，whole 和 part 只属于 whole_and_part；程序算出的数在 reveal 打开前写成「?」；可以在图下写出相关的算式：两个部分时写出四个相关的加法和减法算式，三个部分时只写出一个加法算式；label 是卡片左上角的标题，写这些数数的东西的名称：一个单独的名词，如同学、小鸡、糖果（「颗糖」「支铅笔」带着量词，「只」「棵」只是量词，都不是名称）；课中可以改变题目给出的数，或是否写出算出的数和算式。",
  "math/equal_groups@1": "相等的组：课给出组数和每组几个，圆片一组一组画在圈里，或排成阵列（每组一行）；可以先画出前几组再画出其余（跳着数）；可以把同样的圆片换成每组 groups 个、共 size 组（阵列转 90°，圈重新分组），总数不变；程序算出累计的数和总数，可以在每组下写出累计的数，最后写出乘法算式；label 是卡片左上角的标题，写圆片代表的东西的名称：一个单独的名词，如糖果、铅笔、小鸡（「颗糖」「支铅笔」带着量词，「只」「棵」只是量词，都不是名称）；课中可以改变组数、每组几个、画出的组数、是否换过来，或是否写出这些数。",
  "math/share@1": "平均分：课给出总数，以及组数或每组几个（by 写的是给出哪一个，count 是那个数）；程序算出每组几个或分成几组，以及余下几个；给出组数时圆片一个一个轮流放进每组，给出每组几个时一次拿满一组，还没放出的圆片在图上方的一堆里；余下的圆片放进右边的框，框下写着「余下」（英文的课写 Left over）：给出组数时，每组都放够以后再放出的圆片一个一个放进这个框，给出每组几个时，放满最后一个整组后余下的一起放进这个框，在这之前它们还在上方的一堆里；可以先放出一部分再放出其余，可以涂上前几组的颜色表示一组物体的几分之几：程序算出涂色的组占全部组的几分之几（如 20 个分成 4 组、涂 3 组：3/4，不约分），所以一个集合里的几个是这个集合的几分之几由它算出；一个一个地看时，by 写 group_size、count 写 1，每组一个（最多 144 个），涂色的组数就是集合里的那几个，程序写出几分之几（24 个里涂 9 个：9/24），不用先约分；reveal 打开时，图上写出除法算式和结果（如 12 ÷ 3 = 4、13 ÷ 4 = 3 余 1）；这时板书不必再写同一个算式，大纲也不必把它声明为要留在板上的公式；label 是卡片左上角的标题，写圆片代表的东西的名称：一个单独的名词，如糖果、铅笔、小鸡（「颗糖」「支铅笔」带着量词，「只」「棵」只是量词，都不是名称）；课中可以改变总数、count、放出的个数、涂色的组数，或是否写出结果。",
  "math/compare_bars@1": "比较线段图：两条线段从左边对齐，短的一条用虚线补到长的一条的末端，补出的那段标着相差；first_label 和 second_label 写在两条的左边；given 写的是题目给出哪些数：amounts 时题目给出两个数（first 和 second），程序算出相差；difference 时题目给出第一个数、相差和第二个数多还是少（first、difference 和 direction），程序算出第二个数；second 只属于 amounts，difference 和 direction 只属于 difference；direction 是 fewer 时相差不能比第一个数大；数最多两位小数；程序算出的数在 reveal 打开前写成「?」；show_sentence 时图下写出算式和比较（如 12 − 7 = 5、12 > 7），有 unit 时每个数后面写单位；课中可以改变题目给出的数，或是否写出算出的数和算式。",
  "math/unit_bars@1": "等份线段图：程序从题目给出的一个数和份数算出其他的数，如 40 的 3/5 是 24、80 的 35% 是 28，它不算一个部分是整体的几分之几；一到三条线段从左边对齐，每条由一样宽的格子组成（bars 的各行：units 是这条的份数，label 写在它的左边）；value 是题目给出的数，given 写的是它是哪一个：total 是所有条的总数，bar 是第 known_bar 条（从上往下数），difference 是第一、二条的差（至少两条，且这两条的份数不同），unit 是一份；known_bar 只属于 bar；程序算出一份、每一条和总数，已知的数总是写着，其他的数在 reveal 打开前写成「?」；数最多两位小数；reveal 打开后每一份写出它的数（unit_labels 是 percents 时写它占第一条的百分数，第一条是 100%）；shaded 涂第一条从左数的几份，shaded 大于 0 时图下写出 3/5 × 40 = 24（percents 时写 60% × 40 = 24），其中算出的数在 reveal 打开前写成「?」；课中可以改变每条的份数、题目给出的数、涂几份，或是否写出算出的数。",
  "math/ratio_table@1": "比例表：quantities 是基本比，两个或三个量（base 是这个量的数，不能是 0；label 是它的名字），画成第一列；rows 的每一行是一列：value 写题目给出的那个数，of 写它是 quantities 的第几个量（1、2 或 3，必须写）——比如每 100 千米用 6 升油、问 250 千米用多少油，quantities 写 6 升和 100 千米，这一列写 value 250、of 2；程序按基本比算出这一列的其他量，算出的格子在 reveal 关上时写成「?」（reveal 默认打开）；数最多两位小数；layout 是 table 时画成表，每个量一行，每个比一列，照课的顺序；layout 是 double_number_line 时画成双数轴，两条从 0 开始的平行数轴，每个比按它的值放在两条轴上同一个位置；双数轴只能有两个量，三个量用表；shown 是基本比后面画出的列数（不写就全部画出），可以先画出前几列再画出其余；show_factors 时相邻两列之间写出倍数（如 ×2、÷2、×1.5）；程序算出每列的比（如 3 : 5 = 6 : 10）和第一个量为 1 时第二个量是多少；课中可以改变基本比的数、每一列的数、画出的列数，或是否写出算出的格子和倍数。",
  "math/fraction_parts@1": "分数的部分：一个分数画在一到六个一样大的整体上（shape：bar 是长条，circle 是圆，rectangle 是分成几行几列的长方形），每个整体是连续的一个东西，不是一组分开的物体；每个整体平均分成 denominator 份（denominator 最大 12），从第一个整体起涂 numerator 份；numerator 比 denominator 大时程序画出几个整体（最多 6 个：numerator 最多是 denominator 的 6 倍）；label 是一个整体是什么（如比萨），写在图的上面；split 把每一份再平均分成几份，涂的面积不变，如 3/4 每份再分成 2 份是 6/8，一个整体最多 24 份；as_mixed 时写成带分数（7/4 写成 1 3/4，8/4 写成 2）；图下竖着写出分数，再分时写 3/4 = 6/8，reveal 关上时写成「?」（reveal 默认打开）；程序算出分数、带分数和再分后的分数；一个集合的几分之几（12 个苹果的 2/3）用 share，一个有数的量的几分之几（64 元的 3/8）用 unit_bars；课中可以改变分子、分母、每份再分成几份，或是否写成带分数、写出分数。",
  "math/fraction_strips@1": "分数条：两到四个分数（strips 的各行：numerator、denominator，label 写在条的左边，写这条代表什么，如安娜的彩带；条的分数由程序写在右边，只是一个分数的 label 不画），每个画在一条一样长的条上（都是同一个整体），从上往下，照课的顺序，从左涂 numerator 份；每条最多一个整体（numerator 不大于 denominator），分母最大 12；common_unit 时每条按各分母的最小公倍数再分，条右边写出 2/3 = 4/6，最小公倍数不能大于 24；条下面写出比较：两条时照课的顺序（如 1/2 > 1/4），三、四条时从小到大，相等的用 =（如 1/5 < 1/3 < 1/2、2/3 = 4/6），reveal 关上时照课的顺序写，中间是「?」（reveal 默认打开）；程序算出大小顺序、哪些相等和公分母；aligned 时各条贴在一起，reveal 打开后在涂色部分的末端画虚线，直接比长短，先分开看、再贴在一起；等值的比用 ratio_table，数轴上的点用数轴；课中可以改变每条的分子和分母，或是否通分、贴在一起、写出比较。",
  "math/hundred_grid@1": "百格图：一个分成 100 小格的方块，shaded 是涂的小格数（0 到 200，超过 100 画第二个方块）；unit 是 tenths 时方块分成 10 列，shaded 是涂的列数（0 到 20）；一列一列从左上往下涂；方块下面写出打开的几种形式，用 = 连起来：show_fraction 写分数和最简分数（如 35/100 = 7/20），show_decimal 写小数（0.35），show_percent 写百分数（35%）（show_fraction 和 show_decimal 默认打开）；程序算出最简分数、小数和百分数；area 只在讲面积单位的课里写（同时写 unit: \"hundredths\"）：square_decimeter 时整个正方形是 1 平方分米、每个小格是 1 平方厘米，square_meter 时是 1 平方米和 1 平方分米，这时程序不写分数、小数和百分数，改写边长（1 分米 = 10 厘米）、每列 10 格 × 列数 = 格数，铺满时写出 1 平方分米 = 100 平方厘米，shaded 每次加 10 就是多铺一列；reveal 关上时程序算出的数写成「?」（默认打开），让学生先猜：同一时刻先写 reveal 关上，再写新的 shaded，下一时刻再打开；一个有数的量的百分之几（80 的 35%）用 unit_bars；课中可以改变涂几格，写出哪几种形式，或是否写出算出的数；课中也可以把 unit 换成另一种，程序把 shaded 换成新单位里的同一个量（6 列变成 60 小格），同一时刻写的 shaded 是新单位的数；只换 unit 时量不变，所以量在新单位里不是整数时不能只换 unit（35 小格是 3.5 列，不能只换成十分之一），同一时刻写出新单位里的 shaded 就能换（换成 tenths、shaded 写 3：3 列）；学生不能换 unit；练习的目标是 shaded 时，这个目标由 number 和 unit 一起写出：number 是要涂的个数，unit 是这个个数数的是十分之一（tenths）还是百分之一（hundredths），程序把它换成练习打开时卡片的单位（number 4、unit tenths 在百分之一的卡片上是 40）。" + AREA_GRID_PRACTICE,
  "math/number_line_steps@1": "数轴分步：一条数轴上从起点走一到四步，每步自己的数（moves 的各行：by 正数是加、负数是减，不为 0；label 是这一步的名字，如「整十」，不写时程序写出 +5、−3）；unknown 写题目问的是哪个数：end 时题目给起点和各步（38 + 5），程序算各个落点和终点；start 时题目给终点和各步（? + 3 = 8），程序倒着算起点；move 时题目给起点和终点（从 5 数到 12），程序算这一步，不写 moves；start 属于 end 和 move，end 属于 start 和 move，moves 属于 end 和 start；via 是 next_ten 时越过整十的一步画成两跳，先到这个整十再跳剩下的（38 + 5 画成 38 → 40 → 43），next_whole 时在整数处一样拆，拆开的两跳由程序算；start、end 和 by 照题目写出的样子写成文字（38、-3、0.75、3/4、1 3/4），程序按写出的单位画刻度（6/8 是八分之一）；mixed 时大于 1 的分数写成带分数；图下写出算式（38 + 2 + 3 = 43），reveal 关上时题目问的数写成「?」（reveal 默认打开）；程序算出每个落点、终点和算式；shown 是画出前几步（0 到步数），不写时全部画出；线按全部的步定大小，所以 shown 变时卡片大小不变，没画完时只画到已跳到的点，不画终点；等距的跳（3 跳每跳 4）用 number_line_skips；课中可以改变起点、终点、每一步的数、画出几步，或是否写出答案。",
  "math/number_line_skips@1": "数轴等距跳：从起点（start，默认 0）一跳一跳等距地跳，每跳 size（大于 0），跳 count 次（1 到 24）；unknown 写题目问的是哪个数：end 时题目给每跳多少和跳几次（4 跳每跳 3），程序算终点和每个落点，direction 写往前（forward，加）还是往回（back，减）；count 时题目给起点、终点和每跳多少（从 0 到 12 每跳 3），程序算跳几次，终点不是整跳时画出整跳再画剩下的一段，写出余数（14 ÷ 3 = 4 余 2），终点在起点左边时往回跳；size 时题目给起点、终点和跳几次（12 分 4 跳），程序算每跳多少，不是整数时照样准确地算（7 分 3 跳每跳 7/3），刻度跟着这个数；size 属于 end 和 count，count 属于 end 和 size，end 属于 count 和 size，direction 只属于 end；start、size 和 end 照题目写出的样子写成文字（12、0.5、2/3），程序按写出的单位画刻度；mixed 时大于 1 的分数写成带分数；图下写出乘法或除法（4 × 3 = 12、12 ÷ 3 = 4），reveal 关上时题目问的数写成「?」，跳照画（reveal 默认打开）；程序算出每个落点、终点、跳的次数、每跳多少和余数；每步不一样的路线用 number_line_steps；课中可以改变起点、每跳多少、跳几次、终点，或是否写出答案。",
  "math/number_line_points@1": "数轴上的几个数：两到八个数各画一个点在同一条数轴上（values 的各行：value 是这个数，照题目写出的样子写成文字（-3、0.37、1/2、1 3/4），程序按写出的单位画（6/8 是八分之一）；label 是这个点代表什么，如人名或「不可能」，写在点上，不写时写这个数）；数可以是整数、小数、分数或负数，单位可以各不相同；刻度由程序定；show 写程序再算出并画出什么：none 只画点，order 在图下从小到大写出顺序（−3 < 1/2 < 2.5，相等的用 =），gaps 在每两个相邻的数之间画弧写出它们的差，from_zero 从 0 到每个数画弧写出它到 0 的距离；zoom 时线下多画一条，把第一个数所在的那一格放大成十份（0.37 在 0.3 到 0.4 之间）；mixed 时大于 1 的分数写成带分数；reveal 关上时顺序、差和距离写成「?」，点照画（reveal 默认打开）；程序算出顺序、最大和最小的数、相邻的差和到 0 的距离；同一个数的几种写法用 number_line_names，分数条上比较分数用 fraction_strips；课中可以改变每个数、show，或是否写出答案。",
  "math/number_line_names@1": "一个数的几个名字：一到三个数（values 的各行：value 是这个数，0 到 5，照题目写出的样子写成文字（6/8、0.75、1 1/2），程序按写出的单位画（6/8 是八分之一）；label 是这个点代表什么），每个数在数轴上画一个点；lines 的各行是一条线，每个整数分成 parts 份（1 到 24），几条线一样长、上下对齐，每个数在每条线上都画一个点，落在刻度上时写这条线的分数（1/2 在八分之一的线上是 4/8），不在刻度上时（1/3 在八分之一的线上）点画在两个刻度之间，不写分数，一条竖的虚线穿过各条线上的同一个数；不写 lines 时一条线，刻度是第一个数的单位；as_lowest 写出最简分数（6/8 = 3/4），as_decimal 写出小数（0.75，除不尽时写 ≈ 0.333），as_percent 写出百分数（75%），mixed 写出带分数（7/4 = 1 3/4）；reveal 关上时除了课写出的那个数，其他名字都写成「?」（reveal 默认打开）；程序算出每条线上的分数、最简分数、小数、百分数和带分数；几个不同的数比大小用 number_line_points，百格图上的小数和百分数用 hundred_grid；课中可以改变每个数、每条线分几份，或是否写出答案。",
  "math/clock@1": "钟面：一个时间画在有时针和分针的钟面上，时针随着分钟走到两个数之间；question 写题目问的是什么：read 时钟面画出时间，读出它是题目问的，set 时题目给出时间（数字或文字），把指针从 hands 拨到这个时间，angle 时题目给出时间，问两根指针之间的角是多少度，turn 时题目给出开始的时间 time、经过的时间 duration 和哪根针（hand：minute 分针，hour 时针），问这根针转了多少度（分针从 12 转到 3 是 15 分钟）；hands 只属于 set，duration 和 hand 只属于 turn；time 和 hands 照题目写出的样子写成时间（3:45、3:45 pm、15:45），duration 写成经过的时间（20 min、2 h）；format 是 12 小时制还是 24 小时制；钟面下按 display 写出时间：digital 写成数字（3:45），words 写成文字（3时45分），none 不写；angle 时两根指针之间画出较小的那个角，钟面下多写一行度数（夹角 90°）；turn 时钟面画在结束的时间，那根针开始的位置画成虚线，画出它扫过的角，钟面下写经过的时间和转过的度数（转了 120°）；reveal 关上时 read 的时间写成「?」，set 只画出拨的指针，angle 和 turn 的度数写成「?」（reveal 默认打开）；程序算出两根指针的位置、它们之间的角、针转过的度数（时针每分钟走半度，分针每分钟走 6 度）和时间的写法；课中可以改变时间、指针、经过的时间，或是否写出答案。",
  "math/time_line@1": "时间线：从开始时间到结束时间的一条线，先跳到下一个整点，再跳整小时，再跳剩下的分钟（route 是 direct 时一跳）；unknown 写题目问的是哪个：end 时题目给开始时间和经过时间，start 时题目给结束时间和经过时间，duration 时题目给开始和结束时间；start 属于 end 和 duration，end 属于 start 和 duration，duration 属于 end 和 start，end_day 只属于 duration，写结束是同一天还是第二天（晚上 11:30 到凌晨 1:15 是第二天）；时间照题目写出的样子写（2:45、2:45 pm、14:45），经过时间写成 35 min、1 h 45 min；span 是 day 时画出一整天；图下写出算式（2:45 + 35 min = 3:20），reveal 关上时题目问的写成「?」（reveal 默认打开）；程序算出第三个时间、每一跳和刻度；课中可以改变开始时间、结束时间、经过时间，或是否写出答案。",
  "math/coins@1": "钱币：一种货币（currency：USD 美元、CNY 人民币、GBP 英镑）的硬币和纸币，每种一列；question 写题目问的是什么：total 时数出 coins 一共多少钱，make 时用给出的几种钱币凑出 amount，exchange 时把一枚 coin 换成 into 这种更小的钱币，change 时用 paid 付 price 的价钱，找回的钱是题目问的；coins 属于 total 和 make，amount 只属于 make，coin 和 into 只属于 exchange，price 和 paid 只属于 change；面值都用最小单位的整数写（25 是 25¢，50 是 5 角，100 是 1 元或 £1，125 是 $1.25）；make 的 coins 写给出的几种钱币，个数从 0 开始；一列超过 10 个时叠起来写「× 几」；reveal 关上时总数写成「?」，exchange 还没换开，change 找回的钱写成「?」、还没给出（reveal 默认打开）；程序算出总数（两种写法：125¢ = $1.25）、凑出的数、最少用几枚、换开的结果，以及找回多少、最少用哪几枚找和从价钱往上数；课中可以改变每种钱币的个数，或是否写出答案。",
  "math/ruler@1": "尺子：一把厘米或英寸的尺子，上面放一件或两件东西；question 写题目问的是什么：length 时一件东西，问它多长，difference 时两件东西，问一件比另一件长多少，joined 时两件东西，问首尾相接合起来多长；ruler 是尺子的单位和最小刻度：cm（只有厘米）、cm_mm（厘米和毫米）、in（英寸）、in_2、in_4、in_8、in_16（英寸分到二分之一到十六分之一）；start 和 end 是东西两端对着的刻度，照题目写出的样子写成文字（3、10.5、2 3/8），东西可以不从 0 开始（从 3 量到 10.5）；second_start 和 second_end 只属于 difference 和 joined；label、second_label 是东西的名字；broken 时尺子左端是断的，看不到 0；second_scale 时尺子另一边多一种单位的刻度；尺子下面写出答案（长度 7.5 cm），joined 时把两件东西首尾相接画出来，reveal 关上时答案写成「?」（reveal 默认打开）；程序算出长度（end - start）、长多少、合起来多长、到最近刻度的长度和换算；学生可以沿尺子移动东西，长度不变；课中可以改变是否写出答案。",
  "math/scale_reading@1": "刻度：量杯、盘秤、温度计或刻度条（弹簧秤、测力计），有一格一格的刻度；question 写题目问的是什么：reading 时读一个读数，change 时两个读数（之前和之后），问变了多少；scale 是仪器和单位：量杯 jug_ml、jug_l、jug_cup、jug_fl_oz，盘秤 dial_g、dial_kg、dial_lb、dial_oz，温度计 thermometer_c、thermometer_f，刻度条 straight_g、straight_kg、straight_lb、straight_oz、straight_n；reading 是读数，change 时是之前的读数，second 只属于 change，是之后的读数，都照题目写出的样子写成文字（250、1.5、-5）；from、to 是刻度从几到几，interval 是一格多少（每格 20 ml），只在题目说了时写；second_scale 时旁边多一种单位；液面或指针落在两条刻度之间时照它的位置画；reveal 关上时读数或变化写成「?」（reveal 默认打开）；程序算出刻度的范围和一格多少、读数在哪两条刻度之间、变了多少和换算；课中可以改变读数，或是否写出答案。",
  "math/protractor@1": "量角器：一个角和放在它的第一条边上的量角器，有内圈和外圈两圈数；question 写题目问的是什么：measure 时角已画好，读出它是多少度是题目问的，draw 时题目给出度数，从 arm（默认 0，躺在第一条边上）转第二条边画出这个角；angle 是度数，照题目写出的样子写成文字（35、35°、250）；first_arm 是第一条边朝右（right）还是朝左（left），角向上张开；scale 写画哪几圈数：both 两圈，one 只画读的那一圈，none 只画刻度；full_circle 时用整圆的量角器，大于 180 度的角直接读；半圆的量角器上大于 180 度的角写出 360° - 110° = 250°；name 是角的名字（∠ABC）；reveal 关上时 measure 的度数写成「?」，draw 只画学生的边（reveal 默认打开）；程序算出读内圈还是外圈、角的种类（锐角、直角、钝角、平角、优角）和 360° 减去它；课中可以改变角的度数，或是否写出答案。",
  "math/area_model@1": "面积模型：一个长方形，按两个因数的各部分切成几行几列，每一格是一个部分积；question 写题目问的是什么：product 时两个因数都给了，问乘积，side 时面积 area 和一边 first 给了，问另一边（数：一条一条的部分商，有余数时写出；式子：多项式除法），factor 时给了一个和 area，问它的因数（提公因数，二次三项式分解成两个一次式）；first 属于 product 和 side，second 只属于 product，area 属于 side 和 factor；first_whole 和 second_whole 只属于 product，是题目写出的两个因数（36、2.65、x + 2）；每个因数或和写成几行，一行一项：coefficient 是系数，照题目写出的样子写成文字（40、7、0.6、1/2、-3），x 和 y 是这一项里 x、y 的次数（0 到 2，没有就不写）：3x 写 {coefficient: 3, x: 1}，xy 写 {coefficient: 1, x: 1, y: 1}，5 写 {coefficient: 5}；一个因数分成的几个部分就是几行，这几个部分加起来是这个因数（36 写 30 和 6 两行），部分加起来不是写出的因数时程序画写出的因数，split 是 place_value 时一个数写一行，按位拆开（47 拆成 40 + 7）；view 是 tiles 时画成单位正方形或代数块；每一格写部分积，长方形下面写总数，reveal 关上时写成「?」（reveal 默认打开）；程序算出每个部分积、合并同类项、总数、另一边和因数；学生可以一格一格填出部分积，两部分的整数因数可以换一种拆法；课中可以改变是否写出答案。",
  "math/fraction_product@1": "分数乘分数：单位正方形竖着切、横着切，重叠的格子是两个分数的积；question 写题目问的是什么：product 时两个分数相乘，问积，share 时一个分数平分成 parts 份，问一份是整体的几分之几（1/3 ÷ 4 = 1/12）；分数写成整数：first_numerator 分子，first_denominator 分母（1 到 12），first_whole 带分数的整数部分（0 到 2），第二个分数是 second_numerator、second_denominator、second_whole，只属于 product；parts 只属于 share（2 到 12）；view 是 square（单位正方形）或 bar（一条，一个分数的几分之几）；带分数用几个单位正方形；正方形下面写出算式，reveal 关上时积或一份的大小写成「?」（reveal 默认打开）；程序算出重叠几格、每格多大、积和最简分数；学生可以改两个分子；课中可以改变分子，或是否写出答案。",
  "math/algebra_tiles@1": `代数块：x²、x 和 1 的块（有 y 时还有 y、y² 和 xy），负的是第二种颜色；question 写题目问的是什么：collect 时一个式子，合并同类项，add 时两个式子相加，subtract 时第一个式子减去第二个；first 是第一个式子，second 只属于 add 和 subtract；式子写成几行，一行一项：coefficient 是整数系数（-20 到 20），x 和 y 是这一项里 x、y 的次数（0 到 2，没有就不写）：3x 写 {coefficient: 3, x: 1}，-5 写 {coefficient: -5}；同类项可以照题目分几行写（3x + 2 - x - 5 写四行）；块下面写化简的式子，reveal 关上时写成「?」（reveal 默认打开）；程序把块一步一步放好：同类的放在一起、去掉零对（一正一负），减法缺块时先加零对；step 是画出的那一步（0 起），collect 是 ${TILE_STEPS.collect}，add 是 ${TILE_STEPS.add}，subtract 是 ${TILE_STEPS.subtract}；不写 step 时卡片一出来就是最后一步（化简好的块），写 step 0 时从第一步开始；学生可以一步一步看，也可以改 x 的长度，看 x² 和 2x 不一样；课中可以改变 step 和是否写出答案。`,
  "math/balance@1": "天平：两个秤盘，上面放未知数的盒子、单位砝码和带数的砝码，两边一样重时横梁是平的；question 写题目问的是什么：compare 时两边是不是一样重（等号对不对），不一样时哪边重，compare_named 时题目比较两样有名字、题目没有给重量的东西（一个苹果和一个梨；给了重量的用 compare），left_thing、right_thing 是两边的东西，heavier 写题目说哪边重（left、right、level），missing 时一边有一个盒子，问它是几（3 + 4 = □ + 2），solve 时一个字母的方程，问它的解；left_boxes、right_boxes 是两边（每一组里）几个盒子，left_units、right_units 是（每一组里）几个单位砝码，减号写成负数（x − 3 写 −3），left_blocks、right_blocks 是带数的砝码或东西（value 是它的数或质量，照题目写成文字，label 是名字），left_groups、right_groups 是这一边有几个相同的组（3(x + 2) 写成 3 组，每组 1 个盒子、2 个砝码）；letter 是盒子上写的字母（x、y、n、a、□、?），box_label 是未知的东西的名字，unit 是数后面的单位（g、kg）；负数照写，画成往上提的砝码；答案写在天平下面（x = 5/2，□ = 5，一样重），reveal 关上时写成「?」（reveal 默认打开）；程序算出两边是不是一样重、盒子的值和方程的解（整数、分数、没有解、任何数都对）；只有 solve 有解方程的步骤：step 画出前几步（0 是照写的秤盘，每一步两边做一样的事，卡片上写出这一步），facts 写出每一步；compare、compare_named 和 missing 没有步骤，step 不改变它们的秤盘；solve 的字母可以是 □（3 + 4 = □ + 2 写成 solve 时，step 1 两边各拿走 2）；试填一个数（把 □ 换成这个数，两边还一样重吗）是 compare：把填的数写进秤盘，天平按两边的重量倾斜或平着；学生可以改盒子的重量，看天平什么时候平，也可以自己一步一步做；课中可以改变 step（只有 solve）和是否写出答案；后面的节要问另一个问题时（先试数，后解方程），outline 在那一节再规划一张天平卡片（一课最多两张）。",
  // Probability and sets (Phase 2B-7b, OLL decision 0043): facts of each card's inputs, no control named.
  "math/chance@1": "机会：一个转盘、一袋球、一个骰子或一枚硬币；question 写题目问的是什么：probability 时问一个事件的概率，compare 时两个装置、同一个事件，问哪个更容易发生，draw 时从袋子里拿出几个不放回，问拿出以后的概率，trials 时同一个装置做很多次，问事件出现的比例和它的概率；device 是装置；outcomes 写装置的每一种结果，一行一种：label 是题目里的名字，count 是有几个（袋子里这种颜色的个数，转盘上这样的格子数，默认 1），colour 是题目给出的颜色，number 是这个结果的数（骰子的点数、格子上的数）；骰子写六行，硬币写两行；事件取的结果 event 写 true；事件按数来定时（偶数、至少几、几的倍数），condition 写这条规则，number 写规则里的数；compare 时第二个装置的结果也写在 outcomes 里，那几行 device 写 2，second_device 是第二个装置（和第一个不同时写）；draw 时题目拿出的个数写在那一行的 drawn；程序算出概率（最简分数、小数、百分数）和可能性的说法；reveal 关上时答案写成「?」（reveal 默认打开）；title 是图的标题。",
  "math/sample_space@1": "所有结果：两步或三步（first、second、third），每一步的每种结果写一行，用格子图（两步）或树状图列出所有结果；question 写题目问的是什么：count 时问一共有几种结果，probability 时问事件的概率，given 时在给定的结果里问事件的概率；每一行：label 是名字，number 是它的数（骰子的点数），count 是有几个（袋子里这种颜色的个数，默认 1），event 是事件取这个结果，given 是给定的结果取它；join 是 and 时事件要每个标了 event 的步都取到标出的结果（没有标的步取哪个都行），是 or 时取到任何一个标出的结果就算；event 在建这张图时标上，以后不能再加，答案要晚些给时把 reveal 关上；not 时事件是标出的以外的所有结果；事件按前两步的数来定时，combine 写 sum、product 或 difference，condition 写规则，number 写规则里的数；replace 是 false 时每一步都从第一步的袋子里拿，拿了不放回；view 是 grid 或 tree；程序算出每种结果、个数、每条路的概率和答案；reveal 关上时答案写成「?」（reveal 默认打开）；title 是图的标题。",
  "math/venn@1": "韦恩图：一到三个集合（sets），物品（items，最多 20 个）放进它所在的集合，重叠的部分在两个集合里都有；question 写题目问的是什么：sort 时把每个物品放好，place 时问标了 asked 的物品在哪里，rule 时集合的名字先不写，猜规则；每个集合：label 是名字，rule 是什么样的物品在集合里：factor_of（number 的因数）、multiple_of（number 的倍数）、prime、even、odd、square（平方数）按物品的 number 定，four_sides、right_angle、parallel_sides、equal_sides、symmetry、regular 按物品的 shape 定，stated 时由每个物品的 in_first、in_second、in_third 说它在第一、二、三个集合里；每个物品：label 是名字，number 是数物品的数，shape 是图形物品的图形；view 是 loops（圈）或 carroll（两个集合的表）；程序算出每个物品在哪个区域，一个集合总在另一个里面时画在里面；reveal 关上时答案写成「?」（reveal 默认打开）；title 是图的标题。",
  "math/two_way@1": "双向表：两个分类，rows 是第一个分类的每一类（2 到 3 行），columns 是第二个分类的每一类（2 到 3 个），表里是个数；question 写题目问的是什么：missing 时问没有给出的个数，probability 时问事件在整个表里的概率，given 时问事件在作为整体的一行或一列里的概率；每一行：label 是类名，first、second、third 是这一行在第一、二、三列的个数，total 是这一行的合计，题目给出的才写；每一列：label 是类名，total 是这一列的合计；total 是整个表的合计；event 写在事件所在的行或列上：join 是 and 时事件是标出的行和标出的列交叉的格子（没有标的一边都算），是 or 时是标出的行或列里所有的格子；event 在建这张表时标上，以后不能再加，答案要晚些给时把 reveal 关上；not 时事件是标出的以外的；given 写在作为整体的行或列上；view 是 table，或 venn（两个是或不是的分类，画成两个圈）；程序算出所有个数、合计和概率；reveal 关上时答案写成「?」（reveal 默认打开）；title 是图的标题。",
};

/**
 * Route B is on unless LEARNING_COACH_ROUTE_B=0, the kill switch (Phase 2A, owner 2026-12-06). Read once, at load, as
 * the trial recipes are.
 */
export function routeBEnabled(value: string | undefined): boolean {
  return value?.trim() !== "0";
}

export function isRouteBCapability(capability: unknown): capability is RouteBComponent {
  return typeof capability === "string" && (ROUTE_B_COMPONENTS as readonly string[]).includes(capability);
}

export function routeBDefinition(capability: RouteBComponent): ComponentDefinition {
  const found = FIRST_PARTY_COMPONENTS.find((definition) => `${definition.id}@${definition.major}` === capability);
  if (!found) throw new Error(`OLL has no component ${capability}`);
  return found;
}

/**
 * Parameters whose lesson set re-expresses the card's other values (OLL decision 0037 amendment 1: switching a hundred
 * grid's `unit` converts `shaded`, 6 tenths to 60 hundredths). OLL applies a moment's sets in the order written; a value
 * the model writes for the same card in the same moment is in the new terms (FM-07: unit hundredths with shaded 60), so
 * Coach compiles a set of one of these ahead of the sets of the values it re-expresses on that card at the same time,
 * and records the move. Each parameter names the values it re-expresses.
 */
export const ROUTE_B_SET_FIRST: Partial<Record<RouteBComponent, Readonly<Record<string, readonly string[]>>>> = { "math/hundred_grid@1": { unit: ["shaded"] } };

/**
 * The term a practice target on a value that a `ROUTE_B_SET_FIRST` parameter re-expresses is written in (owner
 * 2026-12-08, option A): a target on a hundred grid's `shaded` states its `unit`, and the program converts it to the
 * card's unit where the task opens. The names, over every component.
 */
export const ROUTE_B_TARGET_TERM_NAMES: readonly string[] = [...new Set(Object.values(ROUTE_B_SET_FIRST).flatMap((each) => Object.keys(each ?? {})))];

/** The terms the cards of these components take on a practice target, each with its choices (the signature's). */
export function routeBTargetTerms(capabilities: readonly unknown[]): Record<string, string[]> {
  const terms: Record<string, string[]> = {};
  for (const capability of capabilities) {
    if (!isRouteBCapability(capability)) continue;
    for (const name of Object.keys(ROUTE_B_SET_FIRST[capability] ?? {})) {
      const choices = (routeBDefinition(capability).signature.find((each) => each.name === name)?.allowed?.choices ?? []) as string[];
      terms[name] = [...new Set([...(terms[name] ?? []), ...choices])];
    }
  }
  return terms;
}

/** The term a practice target on `parameter` of this card states, when a `ROUTE_B_SET_FIRST` parameter re-expresses it. */
export function routeBTargetTerm(capability: RouteBComponent, parameter: string): string | undefined {
  return Object.entries(ROUTE_B_SET_FIRST[capability] ?? {}).find(([, values]) => values.includes(parameter))?.[0];
}

/** OLL decision 0049: an area grid can count only hundredths, even when the card omits its default unit. */
function isAreaGrid(capability: unknown, args: Record<string, unknown>): boolean {
  return capability === "math/hundred_grid@1" && typeof args.area === "string" && Object.hasOwn(HUNDRED_GRID_AREAS, args.area);
}

export function routeBImpliedTargetTerm(capability: RouteBComponent, term: string, card: ComponentCardState): string | undefined {
  return term === "unit" && isAreaGrid(capability, card.args) ? "hundredths" : undefined;
}

/** Standalone practice requests do not include the full component guide. */
export function routeBPracticeGuide(capability: unknown, args: Record<string, unknown>) {
  return isAreaGrid(capability, args) ? { practice_guide: AREA_GRID_PRACTICE } : {};
}

type MomentSet = { action: string; card?: { section: number; item: number }; parameter?: string; timing?: unknown };

const PHASES = ["before_speech", "during_speech", "after_speech"];

/**
 * The order a moment's actions compile in, so Coach's own check of a card's sets meets them in the order OLL applies
 * them: OLL stages a beat's actions before, during and after its speech, keeping the written order within each. So the
 * sets on one route B card are taken by their phase (never earlier than the card's own write in this moment, as the
 * compiler times them), then as written; within one phase, a set of a `ROUTE_B_SET_FIRST` parameter moves just ahead of
 * the first set of a value it re-expresses on that card (recorded: `moved`, written offsets). Every other action, and
 * the sets of other cards, keep their places.
 */
export function setFirstOrder(actions: readonly MomentSet[], capabilityOf: (section: number, item: number) => string | undefined, writtenPhase: (section: number, item: number) => number = () => -1): { order: number[]; moved: Array<{ offset: number; before: number }> } {
  const order = actions.map((_action, offset) => offset);
  const moved: Array<{ offset: number; before: number }> = [];
  const routeB = (action: MomentSet) => action.action === "set" && !!action.card && isRouteBCapability(capabilityOf(action.card.section, action.card.item));
  const cardOf = (action: MomentSet) => `${action.card!.section}:${action.card!.item}`;
  const phaseOf = (action: MomentSet) => Math.max(PHASES.indexOf(String(action.timing ?? "during_speech")), writtenPhase(action.card!.section, action.card!.item));
  // 1. Each card's sets by phase, as OLL applies them, in the places those sets hold.
  const cards = new Map<string, number[]>();
  actions.forEach((action, offset) => { if (routeB(action)) cards.set(cardOf(action), [...(cards.get(cardOf(action)) ?? []), offset]); });
  for (const offsets of cards.values()) {
    const sorted = [...offsets].sort((a, b) => phaseOf(actions[a]!) - phaseOf(actions[b]!) || a - b);
    offsets.forEach((slot, index) => { order[slot] = sorted[index]!; });
  }
  // 2. Within one phase, a set that re-expresses a value goes ahead of that value's sets on the card.
  const reExpressed = (action: MomentSet): readonly string[] | undefined => {
    if (!routeB(action)) return undefined;
    const capability = capabilityOf(action.card!.section, action.card!.item) as RouteBComponent;
    return ROUTE_B_SET_FIRST[capability]?.[String(action.parameter)];
  };
  actions.forEach((action, offset) => {
    const values = reExpressed(action);
    if (!values) return;
    const at = order.indexOf(offset);
    const before = order.slice(0, at).find((other) => {
      const each = actions[other]!;
      return routeB(each) && values.includes(String(each.parameter)) && cardOf(each) === cardOf(action) && phaseOf(each) === phaseOf(action);
    });
    if (before === undefined) return;
    order.splice(at, 1);
    order.splice(order.indexOf(before), 0, offset);
    moved.push({ offset, before });
  });
  return { order, moved };
}

/** The component a Jev line names, when it is a route B component's. */
export function routeBComponentOfJevLine(line: string): RouteBComponent | undefined {
  return ROUTE_B_COMPONENTS.find((component) => ROUTE_B_NAMES[component] === line);
}

/** A number written as text, as the request names the type (OLL decision 0039 §2). */
const EXACT_TEXT = "a number written as text, as the question writes it: 3, -2, 0.75, 3/4, 1 3/4 (a decimal as written, never mantissa/scale)";
/** A time and a time taken written as text (OLL decision 0040 §2): the same type, read by the component as times. */
const TIME_TEXT = "a time written as text, as the question writes it: 3:45, 3:45 pm, 15:45";
const DURATION_TEXT = "a time taken written as text, as the question writes it: 35 min, 1 h 45 min";

/** The parameters written as text that are times, not numbers (OLL decision 0040 §2): their type is named as a time. */
export const ROUTE_B_TIME_TEXT: Readonly<Partial<Record<RouteBComponent, Readonly<Record<string, "time" | "duration">>>>> = {
  "math/clock@1": { time: "time", hands: "time", duration: "duration" },
  "math/time_line@1": { start: "time", end: "time", duration: "duration" },
};
/** Whether a component writes a time as text (its request says how a time is written). */
export function routeBTakesTimeText(capability: unknown): boolean {
  return isRouteBCapability(capability) && ROUTE_B_TIME_TEXT[capability] !== undefined;
}
/** Whether a component writes a number as text that is not a time (its request says how such a number is written). */
export function routeBTakesNumberWords(capability: unknown): boolean {
  if (!isRouteBCapability(capability)) return false;
  const times = ROUTE_B_TIME_TEXT[capability] ?? {};
  return routeBDefinition(capability).signature.some((parameter) => (parameter.type === "exact" && !times[parameter.name]) || parameter.rows?.fields.some((field) => field.type === "exact"));
}

/**
 * A component whose lesson may draw a second card of it in a later section, one per lesson (2026-12-20, Phase 3 fidelity
 * fix 5): the outline rule for a recipe's `second_card`, beside it. The balance only: a later stage asks another
 * question of the pans (C21: a compare card tips for the trial 7, then the solving card takes steps), and one card's
 * question cannot be changed by a set. A route B card takes no lesson numbers, so it adds none to OLL's 16.
 */
export const ROUTE_B_SECOND_CARD: ReadonlySet<string> = new Set<RouteBComponent>(["math/balance@1"]);

/**
 * A stepped card's step, which a create may write (2026-12-20, Phase 3 fidelity fix 6). Each is the program's (`program`)
 * and the lesson's sets change it, and left unset OLL draws every step (its `unset` rule: the tiles' last step, every
 * cell, outcome or item): so a new card opened on its final picture, the answer in sight, before any set could step it
 * (C22: the tiles showed "5 / 5" with the single +1 tile). Written at create, the card opens at that step; left out, as
 * before. Only these: a program parameter that is not a step (the area model's first_split, the tiles' x) stays the
 * program's. `test/route-b-fidelity.test.mjs` checks the list against OLL.
 */
export const ROUTE_B_OPENING_STEP: Partial<Record<RouteBComponent, string>> = {
  "math/algebra_tiles@1": "step", "math/area_model@1": "cells", "math/sample_space@1": "steps", "math/venn@1": "placed",
};
const openingStep = (capability: RouteBComponent, parameter: ComponentParameter) => ROUTE_B_OPENING_STEP[capability] === parameter.name;

/** The parameters the model writes: the program's own (`program`, a number line's unit) are left out, but a card's opening step. */
function modelSignature(capability: RouteBComponent): readonly ComponentParameter[] {
  return routeBDefinition(capability).signature.filter((parameter) => !parameter.program || openingStep(capability, parameter));
}

/**
 * Parameters OLL leaves optional that the model is asked to write on every create (owner 2026-12-14, after the paid
 * check: a weaker model wrote join 0 of 5 times from the guide, 3 of 3 when a schema required it). Only the model-facing
 * schema and guide require them; what Coach asks for again after a refusal stays OLL's (`routeBRequiredParameters`), so a
 * create that leaves one out where OLL needs nothing is accepted with no extra call.
 */
const ROUTE_B_MODEL_REQUIRED: Partial<Record<RouteBComponent, readonly string[]>> = {
  "math/sample_space@1": ["join"],
  "math/two_way@1": ["join"],
  // A product's factors as the question states them (OLL decision 0045 §2, owner 2026-12-17: U2-m4 drew 36 × 25 as
  // 13 × 25 = 325 from the parts 9 and 4); OLL leaves them optional so a stored lesson still plays.
  "math/area_model@1": ["first_whole", "second_whole"],
};
const modelRequired = (capability: RouteBComponent, parameter: ComponentParameter) => (ROUTE_B_MODEL_REQUIRED[capability] ?? []).includes(parameter.name);
/** The parameters the model-facing schema requires: the signature's required ones, and `ROUTE_B_MODEL_REQUIRED`'s. */
export function routeBSchemaRequired(capability: RouteBComponent): string[] {
  return modelSignature(capability).filter((parameter) => parameter.required || modelRequired(capability, parameter)).map((parameter) => parameter.name);
}

function parameterText(parameter: ComponentParameter, times: Readonly<Record<string, "time" | "duration">> = {}, required = false): string {
  const allowed = parameter.allowed ?? {};
  const exact = times[parameter.name] === "time" ? TIME_TEXT : times[parameter.name] === "duration" ? DURATION_TEXT : EXACT_TEXT;
  const facts = [
    parameter.type === "choice" ? `one of ${(allowed.choices ?? []).join(", ")}` : parameter.type === "rows" ? "a list" : parameter.type === "integer" ? "a whole number"
      : parameter.type === "boolean" ? "true or false" : parameter.type === "exact" ? exact
        : parameter.type === "text" && allowed.max_length ? `text of at most ${allowed.max_length} characters` : parameter.type,
    required ? "required" : belongsText(parameter),
    parameter.access === "adjustable" ? "the lesson can change it" : "",
  ].filter(Boolean).join(", ");
  const fields = parameter.rows ? `; each: ${parameter.rows.fields.filter((field) => !field.program).map((field) => `${field.name} (${parameterText(field)})`).join("; ")}` : "";
  return `${parameter.meaning} [${facts}]${fields}`;
}

/**
 * Whether a parameter is required, and with which values of its choice it is written (`required_when`; `optional_when`,
 * OLL decision 0042 §20: the balance's pans' fields belong to compare, missing and solve, compare_named has its own).
 */
function belongsText(parameter: ComponentParameter): string {
  if (parameter.required) return "required";
  const when = parameter.required_when, also = parameter.optional_when;
  if (when && !also) return `required when ${when.parameter} is ${requiredWhenText(when)}, and belongs to ${requiredWhenValues(when).length > 1 ? "those values" : "that value"} only`;
  if (when && also) return `required when ${when.parameter} is ${requiredWhenText(when)}; optional when it is ${also.in.join(" or ")}`;
  if (also) return `optional, only when ${also.parameter} is ${also.in.join(" or ")}`;
  return "optional";
}

/** The component's guide, then each parameter with its meaning, from OLL's signature (question 10: option 16(a)). */
export function routeBGuidance(capability: RouteBComponent): string {
  const signature = componentSignature(routeBDefinition(capability)) as { meaning: string; parameters: ComponentParameter[] };
  // A parameter the schema requires (`ROUTE_B_MODEL_REQUIRED`) is told as required, as the schema says.
  const parameters = signature.parameters.filter((parameter) => !parameter.program || openingStep(capability, parameter)).map((parameter) => `${parameter.name}: ${openingStep(capability, parameter)
    // A card's opening step (fix 6): what the card shows when it is left out, and from 0.
    ? `${parameter.meaning.replace(/^the program's: /u, "")} [a whole number, optional, the lesson can change it; left out, the new card shows every step (its last); 0, it opens at the start]`
    : parameterText(parameter, ROUTE_B_TIME_TEXT[capability], modelRequired(capability, parameter))}`).join(" | ");
  const controls = routeBControlsText(capability);
  return `${GUIDES[capability]} Parameters: ${parameters}${controls ? ` What a lesson's sets can change: ${controls}` : ""}`;
}

/** How a control's value is written in a set: its kind and its field (owner 2026-12-12, sets (A)). */
function controlKind(parameter: ComponentParameter, times: Readonly<Record<string, "time" | "duration">> = {}): string {
  const field = ROUTE_B_VALUE_FIELDS[parameter.type as keyof typeof ROUTE_B_VALUE_FIELDS];
  const kind = parameter.type === "integer" ? "a whole number" : parameter.type === "number" ? "a number"
    : parameter.type === "boolean" ? "true or false" : parameter.type === "choice" ? `one of ${(parameter.allowed?.choices ?? []).join(", ")}`
      : times[parameter.name] ? "a time written as text" : "a number written as text";
  return `${kind}, in ${field}`;
}

/**
 * Every control a lesson's set can change on this card (owner 2026-12-12, sets (A)), from OLL's signature, the one
 * source: its address, what it does, its kind and the field its value is written in. A program's control (one the
 * call never writes: the balance's divided, the area model's cells) has its meaning here, the only place the request
 * gives it; a parameter the call writes has its meaning in Parameters, so only its kind and field are added. A list's
 * field is named with its row (bars.rN.units: N the row's place).
 */
export function routeBControlsText(capability: RouteBComponent): string {
  const times = ROUTE_B_TIME_TEXT[capability] ?? {};
  const meaningOf = (parameter: ComponentParameter) => (parameter.program ? `${parameter.meaning.replace(/^the program's: /u, "")} ` : "");
  const entries: string[] = [], targets: string[] = [];
  for (const parameter of routeBDefinition(capability).signature) {
    if (parameter.type === "rows") {
      for (const field of parameter.rows?.fields ?? []) {
        // A row's field the learner alone changes (OLL decision 0043 §8) is never told.
        if (field.access === "adjustable" && (!field.model || field.model === "sets")) entries.push(`${parameter.name}.rN.${field.name}: ${meaningOf(field)}[${controlKind(field)}]`);
      }
    // A lesson's set only (OLL decision 0043 §8, owner 2026-12-13: chance's trials, sample_space's steps, venn's placed)
    // is told as any set is; it is never a practice target.
    } else if (parameter.access === "adjustable" && (!parameter.model || parameter.model === "sets")) entries.push(`${parameter.name}: ${meaningOf(parameter)}[${controlKind(parameter, times)}]`);
    // A practice target only (OLL decision 0042 §20: the balance's value): told apart; the learner's alone: never told.
    else if (parameter.access === "adjustable" && parameter.model === "target") targets.push(`${parameter.name}: ${meaningOf(parameter)}[${controlKind(parameter, times)}]`);
  }
  return entries.join(" | ") + (targets.length ? ` Practice targets only, never a set: ${targets.join(" | ")}` : "");
}

/**
 * Whether a lesson's set may name this address (`model` absent or `sets`, OLL decisions 0042 §20 and 0043 §8): its top parameter decides, and
 * for a row's field (`outcomes.r1.taken`, OLL decision 0043 §8) the field's own `model` too.
 */
function modelSets(definition: ComponentDefinition, path: string): boolean {
  const [name, , field] = path.split(".");
  const parameter = definition.signature.find((each) => each.name === name);
  const sets = (model: ComponentParameter["model"]) => !model || model === "sets";
  if (!sets(parameter?.model)) return false;
  return !field || sets(parameter?.rows?.fields.find((each) => each.name === field)?.model);
}

/** A parameter's provider schema, from its signature: types, and a text's length (OLL refuses a longer label, unit or
 * axis name; owner, 2026-12-11); ranges are OLL's to check. */
function parameterSchema(parameter: ComponentParameter): Record<string, unknown> {
  switch (parameter.type) {
    case "number": return { type: "number" };
    // A number as the question writes it ("3/4", "0.37"), read by OLL (decision 0039 §2).
    case "exact": return { type: "string" };
    // A whole number with only some values (coins' value, coin and into, decision 0040 §17.20): those values, as a bare
    // enum as the course visual's number already is (A2, 2026-12-17: room for the area model's stated factors under the
    // byte budget, which route B never meets by opening decimals; the value the model writes is the same whole number).
    case "integer": return parameter.allowed?.values ? { enum: [...parameter.allowed.values] } : { type: "integer" };
    case "boolean": return { type: "boolean" };
    case "choice": return { enum: [...(parameter.allowed?.choices ?? [])] };
    case "text": return { type: "string", ...(parameter.allowed?.max_length ? { maxLength: parameter.allowed.max_length } : {}) };
    case "rows": {
      // A row's name is OLL's to give by place (r1, r2 …): the model writes the fields only.
      const fields = (parameter.rows?.fields ?? []).filter((field) => !field.program);
      return {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: Object.fromEntries(fields.map((field) => [field.name, parameterSchema(field)])),
          required: fields.filter((field) => field.required).map((field) => field.name),
        },
      };
    }
  }
}

/**
 * The provider-schema properties of each route B component's arguments. A text the schema requires though OLL keeps it
 * optional (area_model's stated factors) is required non-empty too (owner 2026-12-17): OLL reads an empty optional text
 * as left out, which would draw the card from its parts again.
 */
export function routeBSchemaProperties(capability: RouteBComponent): Record<string, Record<string, unknown>> {
  return Object.fromEntries(modelSignature(capability).map((parameter) => [parameter.name,
    parameter.type === "text" && modelRequired(capability, parameter) ? { ...parameterSchema(parameter), minLength: 1 } : parameterSchema(parameter)]));
}

/**
 * The sets of parameters a component's arguments take, one per value of a choice, when its signature has fields required
 * only with one value of that choice (`required_when`, OLL decision 0035 §2: part_whole's `given`). Each set: the choice's
 * value, the parameters that belong to it (the choice, that value's own fields and every field with no `required_when`,
 * in signature order) and its required ones. Undefined for a signature without `required_when` (every component before
 * Phase 2B-2), whose schema is one object as before. The request schema has one branch per set (`anyOf`); which set a
 * call writes is the model's `given`, checked by OLL (a call with the other set's fields, or without its own, is refused).
 */
export function routeBParameterSets(capability: RouteBComponent): { choice: string; sets: RouteBParameterSet[] } | undefined {
  const signature = modelSignature(capability);
  const conditional = signature.filter((parameter) => parameter.required_when);
  const boxRule = signature.find((parameter) => parameter.at_least_one);
  if (boxRule) return { choice: boxRule.name, sets: atLeastOneSets(signature, boxRule) };
  if (!conditional.length) return undefined;
  const choices = new Set(conditional.map((parameter) => parameter.required_when!.parameter));
  const choice = signature.find((parameter) => choices.has(parameter.name));
  if (choices.size !== 1 || !choice || choice.type !== "choice") throw new Error(`${capability}: required_when names one choice parameter of the signature`);
  return {
    choice: choice.name,
    sets: (choice.allowed?.choices ?? []).map((value) => {
      // A field may belong to several values of the choice (OLL decision 0039 §3: steps' start with end or move), or be
      // optional with some (`optional_when`, OLL decision 0045 §2: area_model's stated factors, only with product).
      const parameters = signature.filter((parameter) => !belongsToValues(parameter) || belongsToValues(parameter)!.includes(value));
      return {
        values: [value],
        parameters: parameters.map((parameter) => parameter.name),
        required: parameters.filter((parameter) => parameter.required || (parameter.required_when && requiredWhenValues(parameter.required_when).includes(value))
          || modelRequired(capability, parameter)).map((parameter) => parameter.name),
      };
    }),
  };
}

/**
 * One branch of a route B component's request schema: the choice's values it takes, its parameters, its required ones,
 * and (`at_least_one`) the integer values a count takes in this branch instead of its signature's.
 */
export interface RouteBParameterSet {
  values: string[];
  parameters: string[];
  required: string[];
  counts?: Record<string, number[]>;
}

/**
 * The branches of a choice with `at_least_one` (OLL decision 0042 §18, owner 2026-12-12: the balance's missing and solve
 * have a box on a pan), from the signature alone and never overlapping: the choice's other values with every count as
 * the signature allows it; then, for the rule's values, one branch per named count: the counts before it exactly 0, it 1
 * or more, the rest as allowed (the balance: compare; left 1–10; left 0 and right 1–10). Every parameter in each.
 */
function atLeastOneSets(signature: readonly ComponentParameter[], choice: ComponentParameter): RouteBParameterSet[] {
  const rule = choice.at_least_one!;
  // The parameters written with these values of the choice, and the required ones (OLL decision 0042 §20: the balance's
  // pans' fields with compare, missing and solve; compare_named's own three with it). A parameter with no
  // `required_when` or `optional_when` belongs to every value, as before.
  const belongs = (values: readonly string[]) => signature.filter((parameter) => {
    const all = belongsToValues(parameter);
    return !all || values.every((value) => all.includes(value));
  });
  const requiredOf = (values: readonly string[]) => belongs(values).filter((parameter) => parameter.required
    || (parameter.required_when && values.every((value) => requiredWhenValues(parameter.required_when!).includes(value)))).map((parameter) => parameter.name);
  const parameters = belongs(rule.values).map((parameter) => parameter.name);
  const required = requiredOf(rule.values);
  const allowedOf = (name: string): number[] => {
    const parameter = signature.find((each) => each.name === name);
    const values = parameter?.allowed?.values;
    if (parameter?.type !== "integer" || !values) throw new Error(`${name}: at_least_one names an integer parameter with values`);
    return [...values];
  };
  // The choice's other values, one branch for each run of values that take the same parameters (the balance: compare;
  // compare_named), so no branch offers a field its values refuse.
  const others: RouteBParameterSet[] = [];
  for (const value of (choice.allowed?.choices ?? []).filter((each) => !rule.values.includes(each))) {
    const names = belongs([value]).map((parameter) => parameter.name), needed = requiredOf([value]);
    const same = others.find((set) => JSON.stringify(set.parameters) === JSON.stringify(names) && JSON.stringify(set.required) === JSON.stringify(needed));
    if (same) same.values.push(value); else others.push({ values: [value], parameters: names, required: needed });
  }
  return [
    ...others,
    ...rule.parameters.map((name, index) => ({
      values: [...rule.values], parameters, required,
      counts: Object.fromEntries([
        ...rule.parameters.slice(0, index).map((before) => [before, [0]] as const),
        [name, allowedOf(name).filter((value) => value >= 1)] as const,
      ]),
    })),
  ];
}

/**
 * The fields a create of a route B component must write: those of the set its written choice names (`required_when`,
 * OLL decision 0035 §2: compare_bars' `direction` with `difference`, unit_bars' `known_bar` with `bar`, part_whole's
 * `parts` or `whole` and `part`); with none written, or none of its values, the signature's required fields. So a create
 * that lacks its own set's field is asked for it once, as one that lacks a required field (Coach review of 2B-3).
 */
/**
 * What OLL requires of these arguments beyond the schema (decision 0043 §20: the sample space's and the two-way table's
 * join where it decides the event). It reads the model's raw values (not yet checked); values it cannot read add nothing,
 * and the compile check names them.
 */
export function routeBRequiredBeyondSchema(capability: RouteBComponent, written: Record<string, unknown>): string[] {
  try { return (routeBDefinition(capability).required?.(written as never) ?? []).map((need) => need.parameter); } catch { return []; }
}
export function routeBRequiredParameters(capability: RouteBComponent, written: Record<string, unknown>): string[] {
  const sets = routeBParameterSets(capability);
  const set = sets?.sets.find((each) => each.values.includes(String(written[sets.choice])));
  const base = set ? set.required : modelSignature(capability).filter((parameter) => parameter.required).map((parameter) => parameter.name);
  // What these arguments need beyond the schema, as OLL says (decision 0043 §20: the sample space's and the two-way
  // table's join, where it decides the event); a create without it is asked for it alone, as a missing required field is.
  const more = routeBRequiredBeyondSchema(capability, written).filter((name) => !base.includes(name));
  return [...base, ...more];
}

/** A route B component as a Coach registry entry: no lesson numbers, no features but its name, no hooks. */
export function routeBRecipe(capability: RouteBComponent) {
  const signature = modelSignature(capability);
  const names = signature.map((parameter) => parameter.name);
  return {
    parts: [] as readonly string[],
    number_inputs: [] as readonly string[],
    number_input_policies: [] as readonly never[],
    parameter_names: names,
    model_parameter_names: names,
    required_model_schema_parameters: routeBSchemaRequired(capability),
    // Every argument is the picture's content: two calls with different rows are two charts.
    semantic_parameters: names,
    output_kinds: ["component"] as readonly string[],
    student_controls: [] as readonly string[],
    required_features: [ROUTE_B_NAMES[capability]] as readonly string[],
    model_guidance: routeBGuidance(capability),
    route_b: true as const,
  };
}

/** The plugin that ships each component (a compiled lesson records its version). */
export function routeBPlugin(capability: RouteBComponent): string {
  return routeBDefinition(capability).plugin.id;
}

/** The model's collection of sets in a moment, and the field each parameter type's value is written in. */
export const ROUTE_B_SETS = "sets";
/** A section's practice targets on its component cards (Phase 2A; OLL decision 0032 amendment 3). */
export const ROUTE_B_PRACTICE = "component_activities";
export const ROUTE_B_VALUE_FIELDS = { number: "number", integer: "number", exact: "number_text", boolean: "on", choice: "choice" } as const;
/** Every field a set or a practice target may write its value in. */
export const ROUTE_B_VALUE_FIELD_NAMES = ["number", "on", "choice", "number_text"] as const;

/**
 * A card's parameters as a later section is told them (\`now\`): a number written as text (\`exact\`) as text on its unit
 * (OLL's \`written.text\`: 1/3, never 0.333…), and without the program's own fields (a number line's unit). Any other
 * component's parameters are as the card holds them.
 */
export function routeBArgsNow(capability: unknown, args: Record<string, unknown>): Record<string, unknown> {
  if (!isRouteBCapability(capability) || !routeBTakesNumberText(capability)) return args;
  const definition = routeBDefinition(capability);
  const text = (path: string, value: unknown) => definition.written?.text(args as never, path) ?? value;
  const out: Record<string, unknown> = {};
  for (const parameter of definition.signature) {
    if (parameter.program || !(parameter.name in args)) continue;
    const value = args[parameter.name];
    if (parameter.type === "exact") out[parameter.name] = text(parameter.name, value);
    else if (parameter.type === "rows" && Array.isArray(value)) {
      out[parameter.name] = (value as Array<Record<string, unknown>>).map((row) => Object.fromEntries(Object.entries(row).flatMap(([field, each]) => {
        const declared = parameter.rows?.fields.find((candidate) => candidate.name === field);
        if (declared?.program) return [];
        return [[field, declared?.type === "exact" ? text(`${parameter.name}.${String(row.name)}.${field}`, each) : each]];
      })));
    } else out[parameter.name] = value;
  }
  return out;
}

/** Whether a component has a number written as text (`exact`, OLL decision 0039 §2): its sets take `number_text`. */
export function routeBTakesNumberText(capability: unknown): boolean {
  if (!isRouteBCapability(capability)) return false;
  return routeBDefinition(capability).signature.some((parameter) => parameter.type === "exact" || parameter.rows?.fields.some((field) => field.type === "exact"));
}

/**
 * The value a set or a target writes for a parameter of this type: its type's field; for a number written as text, a
 * number in \`number\` is taken too (OLL holds it on the card's unit and checks it there).
 */
export function routeBWrittenValue(type: keyof typeof ROUTE_B_VALUE_FIELDS, item: Record<string, unknown>): unknown {
  return routeBWrittenAt(type, item).value;
}

/**
 * The value of a set or target and the field it was read from. A number written as text is read from \`number_text\`,
 * then \`number\`, then \`choice\` (both text fields take a string, so the text can land in either; owner 2026-12-09).
 * The parameter's type, from the signature, decides that the value is a number; OLL's own reader then reads the text
 * or refuses it. Read from \`choice\`, the caller records it.
 */
export function routeBWrittenAt(type: keyof typeof ROUTE_B_VALUE_FIELDS, item: Record<string, unknown>): { value: unknown; field: string } {
  const field = ROUTE_B_VALUE_FIELDS[type];
  // A whole number written as text ("2") in \`number_text\` or \`choice\` for a whole-number parameter (a steps line's
  // \`shown\`, a skips line's \`count\`): read as that number; the caller records it (owner 2026-12-10, (a)). Only plain
  // whole-number text is read; anything else stays unread, and the set is refused as before.
  if (type === "integer" && item.number === undefined) {
    for (const other of ["number_text", "choice"] as const) {
      const text = typeof item[other] === "string" ? (item[other] as string).trim().replace(/^−/u, "-") : undefined;
      if (text !== undefined && /^-?\d{1,9}$/u.test(text)) return { value: Number(text), field: other };
    }
  }
  if (item[field] !== undefined || type !== "exact") return { value: item[field], field };
  if (item.number !== undefined) return { value: item.number, field: "number" };
  if (typeof item.choice === "string") return { value: item.choice, field: "choice" };
  return { value: undefined, field };
}

/**
 * Every address a lesson's set can name on these cards (owner 2026-12-09, T5 (a)): each parameter the lesson can change
 * after the call, and each such field of a list's rows, by row name r1 to the list's row limit (OLL names rows by
 * place). A parameter fixed at the call (a points line's \`show\`) is not one. One list for all the cards: a set names
 * a card by its position, and the first request writes the outline that places them, so the list is their union;
 * whether the named card has that row and takes the value stays OLL's check, at compile.
 */
export function routeBSetAddresses(capabilities: readonly unknown[]): string[] {
  const addresses = new Set<string>();
  for (const capability of ROUTE_B_COMPONENTS) {
    if (!capabilities.includes(capability)) continue;
    const definition = routeBDefinition(capability);
    // OLL's own list of a card's controls, on rows r1 to each list's limit.
    const rows = Object.fromEntries(definition.signature.filter((parameter) => parameter.type === "rows").map((parameter) => [parameter.name,
      Array.from({ length: Number((parameter.allowed as { max_rows?: number } | undefined)?.max_rows ?? 0) }, (_unused, index) => ({ name: `r${index + 1}` }))]));
    for (const { path } of adjustableAddresses(definition, rows as Parameters<typeof adjustableAddresses>[1])) if (modelSets(definition, path)) addresses.add(path);
  }
  return [...addresses];
}

/**
 * Each address a lesson's set can name on these cards, by the field its value is written in (owner 2026-12-12, sets
 * (B)): `number` for a number or a whole number, `on` for a switch, `choice` for a choice, `number_text` for a number
 * or a time written as text. The type is read per component from its own signature, so an address two components
 * give different types (`second`, `size`, `values.r1.value`) is in each type's list and every legitimate set stays
 * writable. Whether the card the set names has that address and takes the value stays OLL's check, at compile.
 */
/**
 * The values a component holds back for a learner to type (OLL decision 0044), as its definition declares them: none for
 * a component without `answers`, and for anything that is not a route B component.
 */
export function routeBAnswerFacts(capability: unknown): string[] {
  if (!isRouteBCapability(capability)) return [];
  return (routeBDefinition(capability).answers ?? []).map((answer) => answer.fact);
}

/**
 * The switches a component's held-back answers turn off while the box is open (OLL decision 0044: ten_frame's
 * show_count, fraction_parts's reveal): an answer's opening never names them, since writing one changes no number.
 */
export function routeBAnswerSwitches(capability: unknown): string[] {
  if (!isRouteBCapability(capability)) return [];
  return [...new Set((routeBDefinition(capability).answers ?? []).flatMap((answer) => answer.hides))];
}

/**
 * What a card practice's request states of each held-back answer (OLL decision 0044): its name and its one line. Where
 * the request's typed questions (`answer_activities`) can name it (owner 2026-12-15, A), also the exact value that names
 * it there (`card_answer`, "<course visual>:<answer>"), so the model copies it.
 */
export function routeBAnswers(capability: unknown, position?: number): Array<{ ask: string; meaning: string; card_answer?: string }> {
  if (!isRouteBCapability(capability)) return [];
  return (routeBDefinition(capability).answers ?? []).map((answer) => ({ ask: answer.fact, meaning: answer.meaning,
    ...(position === undefined ? {} : { card_answer: routeBCardAnswerValue(position, answer.fact) }) }));
}

/** A typed question's selector value naming a card's held-back answer (owner 2026-12-15, A): "<course visual>:<answer>". */
export function routeBCardAnswerValue(position: number, fact: string): string {
  return `${position}:${fact}`;
}

/** The selector value of a typed question that names no card answer. */
export const ROUTE_B_NO_CARD_ANSWER = "none";

/**
 * The numbers a held-back answer's opening may write on a card (OLL decision 0044): its number addresses, without the
 * switches its answers turn off. One list per card: a typed question naming the card's answer opens only on these.
 */
export function routeBAnswerOpeningAddresses(capability: unknown): string[] {
  if (!isRouteBCapability(capability) || !routeBAnswerFacts(capability).length) return [];
  const switches = routeBAnswerSwitches(capability);
  return (routeBSetAddressesByField([capability]).number ?? []).filter((address) => !switches.includes(address));
}

/**
 * How two of an opening's numbers limit each other on a card that holds answers back (owner 2026-12-15, B), as OLL's
 * own check refuses past them. A test probes OLL at each limit, so a change in OLL fails it instead of drifting.
 */
const ROUTE_B_OPENING_LIMITS: Partial<Record<RouteBComponent, string[]>> = {
  "math/ten_frame@1": ["crossed is at most first + second"],
  "math/fraction_parts@1": ["numerator is at most 6 × denominator (the card draws at most 6 wholes)", "denominator × split is at most 24"],
};

/**
 * What an opening can write on a card that holds answers back (owner 2026-12-15, B): each opening number's span, from
 * the component's own signature (OLL), and how numbers limit each other. Beside `learner_range` (what the learner can set
 * now), so a question's numbers can go past it: an opening widens the frame as the lesson's own set does. None for a
 * card that holds no answer back.
 */
export function routeBOpeningRange(capability: unknown): { opening_range: Record<string, { from: number; to: number; step: number }>; opening_limits?: string[] } | undefined {
  const addresses = routeBAnswerOpeningAddresses(capability);
  if (!addresses.length) return undefined;
  const signature = routeBDefinition(capability as RouteBComponent).signature;
  const range: Record<string, { from: number; to: number; step: number }> = {};
  for (const address of addresses) {
    const parameter = signature.find((each) => each.name === address);
    const allowed = parameter?.allowed as { min?: number; max?: number } | undefined;
    // A whole number's span (every pilot's opening numbers are whole); any other type is not stated here.
    if (!parameter || parameter.type !== "integer" || allowed?.min === undefined || allowed.max === undefined) continue;
    range[address] = { from: allowed.min, to: allowed.max, step: 1 };
  }
  const limits = ROUTE_B_OPENING_LIMITS[capability as RouteBComponent];
  return { opening_range: range, ...(limits?.length ? { opening_limits: [...limits] } : {}) };
}

export function routeBSetAddressesByField(capabilities: readonly unknown[]): Partial<Record<(typeof ROUTE_B_VALUE_FIELD_NAMES)[number], string[]>> {
  const byField = new Map<(typeof ROUTE_B_VALUE_FIELD_NAMES)[number], Set<string>>();
  for (const capability of ROUTE_B_COMPONENTS) {
    if (!capabilities.includes(capability)) continue;
    const definition = routeBDefinition(capability);
    const rows = Object.fromEntries(definition.signature.filter((parameter) => parameter.type === "rows").map((parameter) => [parameter.name,
      Array.from({ length: Number((parameter.allowed as { max_rows?: number } | undefined)?.max_rows ?? 0) }, (_unused, index) => ({ name: `r${index + 1}` }))]));
    for (const { path } of adjustableAddresses(definition, rows as Parameters<typeof adjustableAddresses>[1])) {
      if (!modelSets(definition, path)) continue;
      const type = routeBParameterType(capability, path);
      if (!type) continue;
      const field = ROUTE_B_VALUE_FIELDS[type];
      if (!byField.has(field)) byField.set(field, new Set());
      byField.get(field)!.add(path);
    }
  }
  return Object.fromEntries(ROUTE_B_VALUE_FIELD_NAMES.filter((field) => byField.has(field)).map((field) => [field, [...byField.get(field)!]]));
}

/**
 * The type of the parameter a set names (`shown`, `rows.r2.value`), from the signature: only what decides which value
 * field the set is read from. Whether the card has that row and can take the value is OLL's check, at compile.
 */
export function routeBParameterType(capability: RouteBComponent, address: string): keyof typeof ROUTE_B_VALUE_FIELDS | undefined {
  const [name, row, field, ...rest] = address.split(".");
  const parameter = routeBDefinition(capability).signature.find((each) => each.name === name);
  if (!parameter) return undefined;
  const target = parameter.type === "rows"
    ? (row && field && !rest.length ? parameter.rows?.fields.find((each) => each.name === field) : undefined)
    : (row === undefined ? parameter : undefined);
  return target && target.type in ROUTE_B_VALUE_FIELDS ? target.type as keyof typeof ROUTE_B_VALUE_FIELDS : undefined;
}

/**
 * Jev's scores with each route B component's line read as the component's score (the trial's offer rule): a legacy
 * line keeps its id, which the trial does not offer, so it picks nothing.
 */
export function routeBScores<Score>(scores: Readonly<Record<string, Score>>): Record<string, Score> {
  return Object.fromEntries(Object.entries(scores).map(([id, score]) => [routeBComponentOfJevLine(id) ?? id, score]));
}

/**
 * What the learner can set each adjustable parameter of a card to now (OLL's own limits, the one source; Phase 2A): a
 * number's span and step, an integer's span, a choice's options. A switch is left out (on or off); a parameter the
 * learner cannot change now is absent. A later section is told it beside the card's parameters now.
 */
export function routeBLearnerRange(capability: RouteBComponent, card: ComponentCardState): Record<string, unknown> {
  const definition = routeBDefinition(capability);
  const paths: string[] = [];
  for (const parameter of definition.signature) {
    if (parameter.type === "rows") {
      const rows = Array.isArray(card.args[parameter.name]) ? card.args[parameter.name] as Array<{ name?: string }> : [];
      for (const row of rows) for (const field of parameter.rows?.fields ?? []) {
        if (field.access === "adjustable" && row.name) paths.push(`${parameter.name}.${row.name}.${field.name}`);
      }
    } else if (parameter.access === "adjustable" && parameter.model !== "none") paths.push(parameter.name);
  }
  const range: Record<string, unknown> = {};
  for (const path of paths) {
    let limits;
    try { limits = parameterLimits(definition, card, path); } catch { continue; }
    if (!limits || limits.type === "boolean") continue;
    // A number written as text is told as text on its unit (1/3, never 0.333…; OLL decision 0039 §2).
    range[path] = limits.type === "number" ? (limits.written ? { from: limits.written.min, to: limits.written.max, step: limits.written.step } : { from: limits.min, to: limits.max, step: limits.step })
      : limits.type === "integer" ? { from: limits.min, to: limits.max, step: 1 } : { choices: [...limits.choices] };
  }
  return range;
}

/**
 * The parameters a lesson's set changes on this card now (2026-12-20, Phase 3 fidelity fix 3), from OLL's own limits:
 * every address a set may name (`modelSets`) that has a control now. Undefined when that is every such address, so a
 * request says it only where the card takes fewer than its component's list (a balance whose question has no steps:
 * `step` has no control, and a set of it draws nothing new).
 */
export function routeBLiveSets(capability: RouteBComponent, card: ComponentCardState): string[] | undefined {
  const definition = routeBDefinition(capability);
  const settable = adjustableAddresses(definition, card.args).map(({ path }) => path).filter((path) => modelSets(definition, path));
  const live = settable.filter((path) => { try { return parameterLimits(definition, card, path) !== undefined; } catch { return false; } });
  return live.length < settable.length ? live : undefined;
}

/**
 * What a card's body computes and the chart writes (Phase 2B-1, owner decision 4 (a); OLL's `componentCardFacts`, the
 * one source): the mean, the median, the line of best fit, how many are drawn, of the card as the lesson left it. Each
 * is the fact's meaning, then its text as the chart prints it; a fact with no value (no mean: no bar drawn) is its
 * meaning alone. A later section is told them for each card on the board as it begins; the section that draws the card
 * is not (they do not exist before its call).
 */
export function routeBCardFacts(card: ComponentCardState): string[] {
  return componentCardFacts(card).map((fact) => (fact.text ? `${fact.meaning}: ${fact.text}` : fact.meaning));
}

/**
 * The parameters a visual's create wrote earlier, without those that belong to another value of the choice than the one
 * the merged parameters name (`required_when`, OLL decision 0035 §2), before Coach merges the reply to its parameters
 * request (`visual_parameters`) over them: a reply in the other set (part_whole's `whole_and_part` after `parts` were
 * written) leaves that set alone, never both. The value is the model's own `given`, as written in the merged parameters;
 * none written, or none of the choice's values, or a component without `required_when`: the earlier fields as they are.
 * Fields shared by every value stay.
 */
export function routeBEarlierFieldsOfSet(capability: unknown, written: Record<string, unknown>, merged: Record<string, unknown>): Record<string, unknown> {
  if (!isRouteBCapability(capability)) return written;
  const sets = routeBParameterSets(capability);
  const value = sets ? merged[sets.choice] : undefined;
  if (!sets || typeof value !== "string" || !sets.sets.some((set) => set.values.includes(value))) return written;
  const other = new Set(routeBDefinition(capability).signature
    .filter((parameter) => belongsToValues(parameter) && !belongsToValues(parameter)!.includes(value)).map((parameter) => parameter.name));
  return Object.fromEntries(Object.entries(written).filter(([name]) => !other.has(name)));
}
