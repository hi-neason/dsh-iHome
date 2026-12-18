<h1 align="center">
  <img src="docs/images/ihome.svg" width="30" alt=""> iHome
</h1>

<p align="center">
  <strong>DeepSeek Harness 的 AI 装修工作台</strong><br>
  从第一张户型图，到入住前最后一项待办。
</p>

<p align="center">
  <a href="#快速开始">快速开始</a> ·
  <a href="#户型设计">户型设计</a> ·
  <a href="#专家协作">专家协作</a> ·
  <a href="docs/guide.md">使用指南</a>
</p>

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/studio.webp">
  <img src="docs/images/studio-views.webp" width="100%" alt="iHome 微缩装修工作室在夜景、日景和蓝图之间切换，依次高亮户型设计师、选商核价分析师和财务经费专员">
</picture>

<p align="center">
  <b>5 个阶段</b> · <a href="docs/guide.md#进入工作台">12 个角色</a> · <b>6 位可点名的 AI 专家</b><br>
  <sub>封面展示开发版的夜景、日景与蓝图视图。</sub>
</p>

## 户型设计

**平面图看动线，转到 3D 看家具怎么摆。**

<p align="center">
  <a href="docs/images/courtyard-plan.webp"><img src="docs/images/courtyard-plan.webp" width="49%" alt="庭院住宅示例的平面图，可见室内分区、廊架和庭院小径"></a>
  <a href="docs/images/courtyard-3d.webp"><img src="docs/images/courtyard-3d.webp" width="49%" alt="同一套庭院住宅的 3D 剖切视图，可见室内家具、木廊架和红枫"></a>
</p>

两张图来自同一个 [Three.js 工程](src/design-example/main.js)。打开 **设计阶段 → 户型设计师 → 庭院住宅示例**，保存并点开方案，就能在本机旋转、缩放、切换视图。想换掉右下角的红枫？直接告诉设计师。

> 把庭院右侧的枫树换成桂花树，保留廊架和室内布局。

设计师会列出要改的文件。你接受后，工作台重新渲染模型。想同时保留两种设计，可以先复制方案。你也可以上传自己的户型图开始建模，导出源码 ZIP 或 GLB 模型。[查看建模与导入说明 →](docs/floorplan-designer.md)

## 专家协作

**“书房平时两个人办公，爸妈来了还得能住，怎么摆？”**

在 **iHome专家团** 模式下直接提问，主 Agent 会按需邀请专家。也可以输入 `/` 点名。右侧工作台从户型切到报价，再切到待办，整个过程都能留在同一条对话里。

| 想解决的问题 | 可以这样问 |
| --- | --- |
| 先理清需求 | `/需求分析师` 爸妈一年住两周，平时两个人都在家办公。哪些需求值得固定下来？ |
| 试两种布局 | `/户型设计师` 复制当前方案，试试双人长桌加沙发床。展开后还剩多少过道？ |
| 兼顾家人的讲究 | `/风水大师` 家人在意床对门，能不能避开门口，又不挡窗？ |
| 看懂两份报价 | `/选商核价分析师` 这两份书柜报价，一份按投影面积，一份按展开面积。哪些费用还没算进去？ |
| 去现场复尺 | `/任务待办助理` 周六去量窗台净高，确认书桌两侧的插座位置，分两条记。 |
| 对上实际支出 | `/财务经费专员` 今天付了 2800 元书房定制柜定金，记在施工阶段。 |

<p align="center">
  <a href="docs/images/fengshui.webp"><img src="docs/images/fengshui.webp" width="32%" alt="风水大师工作台，可看图、查方位和比较方案"></a>
  <a href="docs/images/tasks.webp"><img src="docs/images/tasks.webp" width="32%" alt="任务月历，选中日期查看书房复尺待办"></a>
  <a href="docs/images/ledger.webp"><img src="docs/images/ledger.webp" width="32%" alt="装修账本，按阶段查看付款、退款、净支出和收支明细"></a>
</p>

<p align="center"><sub>风水大师 · 任务月历 · 装修账本<br>点击截图可放大，待办和金额均为演示数据。</sub></p>

同一份[家庭档案](docs/guide.md#家庭档案)记录谁在用哪个房间、当时为什么这样选。装修公司改了报价，可以[保留旧版，逐项对比](docs/guide.md#选商核价分析师)。到了施工、验收和入住阶段，首页还有选材、现场交底、复验和搬家清单。

## 快速开始

iHome 是 **DeepSeek Harness 桌面插件**。当前版本 `0.2.0` 适配 DSH `^0.3.0-rc.1`。仍在使用 DSH 0.2 系列，请保留 iHome `0.1.0`。

### 从源码构建

使用 Node.js 22.14 或更新的 22.x 版本和 npm。

```sh
git clone https://github.com/hi-neason/dsh-iHome.git
cd dsh-iHome
npm ci
npm test
npm run build
pwd
```

### 在桌面端加载

1. 复制 `pwd` 输出的仓库绝对路径，选择包含 `package.json` 的根目录。
2. 打开 DeepSeek Harness → **插件 → 添加插件 → 安装第三方插件**，将路径粘贴到「包名或地址」并安装。
3. 在「已安装」确认 **iHome** 显示「运行中」。点击左侧 **iHome**，首次进入会注册 `~/iHome工作区`。

只想先看效果？打开上面的[庭院住宅](#户型设计)，无需上传自家图纸。更新宿主接口或专家预设后，请重新构建并完整重启 DeepSeek Harness。

## 数据与隐私

- 家庭档案、方案、待办和账本保存在本机。AI 提议修改这些记录时，你可以先查看变更，再决定是否接受。
- AI 对话使用 DSH 配置的模型。读图需要支持图片的模型，可能产生费用。「全屋看图」和「方案对比」默认开启自动识别，可在选图前关闭。[了解图片处理和保存范围](docs/guide.md#图片识别与保存)
- 模型中的估算尺寸和传统习俗建议仅供参考。涉及承重、拆改和施工安全，请以现场实测、专业图纸和有资质人员的判断为准。

---

[开发入口](docs/guide.md#开发入口) · [户型工程](docs/floorplan-designer.md) · [选商核价](docs/quotes-analyst.md) · [风水与装修习俗](docs/fengshui-renovation.md) · [反馈问题](https://github.com/hi-neason/dsh-iHome/issues)
