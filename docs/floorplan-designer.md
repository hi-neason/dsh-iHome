# 户型设计师

每套住宅可以有多个命名方案。工作台打开时先显示方案列表。业主可以从空白方案、已有方案的副本、本地源码或庭院示例开始，进入后用 DSH 会话创作和修改模型。

## 从对话到画布

| 功能 | 操作与结果 |
| --- | --- |
| 文字或图片建模 | 描述布局，或在会话里附普通户型图。支持识图的模型可以从图片生成建筑、家具和景观。未知房间用途可留空，未标注的尺寸在提案中说明。 |
| 运行源码 | 方案保存入口和各个 JavaScript 文件。打开方案时在本机解析模块、加载关联素材，再在工作台内独立的浏览器环境运行入口。 |
| 局部改图 | 例如「把书房换成双人书桌」。设计师按文件读取和修改，主会话中接受后一次性保存整组变化并刷新预览。语法或模块路径有误时，设计师能在确认前修正。 |
| 查看和撤销 | 「项目源码」可查看原始文件并将文件名带入对话。「撤销上次修改」恢复本方案上一次保存的模型。另存布局可以复制为独立方案。 |
| 楼层和视图 | 托管工程按楼层标高组合，支持正交平面图和可旋转的立体图。切换整栋或单层可查看复式和别墅。普通自启动工程沿用自身的交互。 |
| 设计评审 | 在对话里评审布局、比较方案，采纳后可记为装修决定。涉及净宽、可施工性等结论时，以实际尺寸和图纸为依据。 |
| 已有方案 | 旧版楼层源码、墙与门窗、已保存的参考图和导入模型继续使用原来的预览方式。 |

## 可直接运行的源码

在方案列表选 **导入方案** 载入一个 JavaScript 文件或 ZIP，或选 **导入源码目录** 载入含多个模块的文件夹。可指定工程名称和入口。下例保存为 `main.js` 即可导入，平面与立体视图都可以查看这个餐桌模型。

```js
import * as THREE from 'three'

export function createScene({ scene, floors }) {
  const floor = floors[0]
  const table = new THREE.Group()
  table.name = '餐桌'
  table.userData.floorId = floor.id
  table.position.y = floor.elevation
  const wood = new THREE.MeshStandardMaterial({ color: 0xa47750, roughness: 0.65 })
  function board(width, height, depth, x, y, z) {
    const part = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), wood)
    part.position.set(x, y, z)
    part.castShadow = part.receiveShadow = true
    table.add(part)
  }
  board(1.6, 0.06, 0.85, 0, 0.73, 0)
  for (const x of [-0.67, 0.67]) {
    for (const z of [-0.3, 0.3]) board(0.06, 0.70, 0.06, x, 0.35, z)
  }
  scene.add(table)
}
```

- **由工作台提供相机。** 入口导出 `createScene({ scene, renderer, camera, controls, floors, mode, floorId, allFloors })`，可异步加载素材，也可返回 `{ update(time, delta), dispose() }`。时间单位为秒。坐标单位用米，Y 向上。每层的顶级场景组设置 `userData.floorId` 并放到对应标高即可参与楼层切换。预览的 GLB 导出使用当前可见场景。
- **由工程自行启动。** 入口也可直接创建场景、相机和 renderer，将画布挂到 `#app`、`#root` 或 `document.body`，并运行自己的动画循环。适用于已有轨道控制器、后期处理或自定义镜头的工程。相机操作与模型导出由该工程提供。
- **模块与素材。** 本地 JavaScript 模块使用带扩展名的相对路径。Three.js 由插件离线提供。可按需导入官方 WebGL 扩展，例如 RoomEnvironment、EffectComposer 和 UnrealBloomPass。支持 `three/addons/…` 以及 `three/examples/jsm/…` 路径。PNG、JPEG、WebP 和自包含 GLB 可随项目放入目录，使用相对 import 或 `new URL('./textures/wood.jpg', import.meta.url)` 取得资源地址。支持中文路径和内部空格。
- **工程边界。** 载入标准浏览器 ES 模块。依赖 Vite、Webpack、TypeScript 转译、自定义 HTML 或第三方 npm 包的项目，需先生成可在浏览器中独立运行的 JavaScript 入口，并将第三方代码和素材随工程带入。远程 CDN、Worker 和外置解码器不在本地预览的运行环境内。每个工程最多 64 个源码文件，单文件 256 KiB，源码合计 2 MiB，可携带 32 个本地素材。

## 保存与交换

**导出源码 ZIP** 包含工程的实际目录、源码、素材和标记入口及楼层的 `ihome.project.json`，可直接解压编辑。普通源码目录或 ZIP 即使没有这个元数据文件，也可以手动选择入口。`.ihome.json` 保留可继续修改的模型与素材。GLB 用于在通用三维软件中查看几何。

内置庭院住宅由六个模块组成，分别负责入口、建筑、室内、景观、几何和材质。它可以作为独立方案保存，在会话中继续调整。[庭院住宅源码](../src/design-example/main.js)
