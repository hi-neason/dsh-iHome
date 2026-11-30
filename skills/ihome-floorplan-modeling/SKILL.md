---
name: ihome-floorplan-modeling
description: 从文字或普通户型附图生成、修改并保存真实 Three.js ES 模块工程。
---

# 对话工程建模

先用 ihome_read_design(listFiles=true) 读取当前命名方案、revision、楼层和文件清单。按 file 读入口和本次修改涉及的文件，旧模型或空方案直接返回 model。用户只要求画模型时，按文字或本轮附图直接建模，不要求房间名、家庭需求匹配或校准底图。无法判断的用途可以留空，先表达可辨认的边界、门洞、家具及尺度；缺少尺寸可估算并在 description 明示。仅需要查阅已保存 reference 时调用 ihome_read_design_reference。

## 从户型到装修效果

按用户要看的内容决定细节。草模先表达轮廓、洞口、标高与比例。装修效果以户型为依据确定构图，采用能看见内部布局的剖切视角；逐区完成沙发坐垫、桌椅、柜门、窗框与灯具。木、织物、石材和玻璃分别设置色彩、粗糙度和细节，可以用本地图片或程序纹理。需要庭院时组织地面高差、廊架铺装、树冠和步道。主光方向明确，设置接收阴影的表面，让物件与地面有接触感。

把建筑、室内陈设、景观、材质分别组织成可独立修改的模块。复制家具时复用几何和材质，密集的叶片、格栅可用 InstancedMesh。后续要求只换庭院树种时修改景观模块，保留室内陈设与建筑的源码。把图上无法确认、为表现效果自行设计的细节在对话中说明。

## 工程合同

新模型保存 `model.project={entry,files}`。files 是文件名到 JavaScript 源码的映射；entry 必须存在。允许规范相对 POSIX `.js`/`.mjs` 路径，例如 `main.js`、`furniture/sofa.js`，可含中文和内部空格，不含绝对路径、控制符、URI 或 `..`。最多64文件，单文件256 KiB，总2 MiB。

入口使用 `import * as THREE from 'three'`，其它本地模块使用相对导入。导出 `createScene({scene,renderer,camera,floors})`，可以 async，向传入 scene 添加真实 Three.js 几何、灯光、材质和家具。可返回 `{update(time,delta),dispose()}`，由宿主调用；在该托管模式下不要自己启动 requestAnimationFrame，不创建第二个 renderer 或 canvas。该函数必须实际创建模型，不能只返回建模说明。工程在隔离预览环境执行，不依赖父页面、远端服务或任意其他 npm 包。

兼容导入的独立启动 main.js 也可以直接创建场景、相机、canvas 并启动自己的循环，无需导出 createScene；此类项目自行管理相机、楼层可见性与导出，不能宣称已接入工作台对应控制。常规对话生成优先采用上述 createScene 托管模式。

floors 是楼层元数据，保留 id/name/elevation/height 和空 walls/openings/items。房间名无需提供。为每层建立 Group，`group.userData.floorId` 对应 floors 的 id，`group.position.y=floor.elevation`；局部坐标单位米，y 为高度。为可定位几何设置 name。不能创建新的 `floor.source` 受限子集。

```javascript
import * as THREE from 'three';
import { makeSofa } from './furniture/sofa.js';
export async function createScene({ scene, floors }) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0x666666, 2));
  for (const floor of floors) {
    const group = new THREE.Group();
    group.userData.floorId = floor.id;
    group.position.y = floor.elevation;
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(4, 2.8, 0.15),
      new THREE.MeshStandardMaterial({color: 0xe6dfd3, roughness: 0.8})
    );
    wall.name = '北侧隔墙';
    wall.position.set(0, 1.4, -2);
    group.add(wall, makeSofa());
    scene.add(group);
  }
}
```

例中的 `furniture/sofa.js` 必须一同提供，导出 `makeSofa()`，不能引用未保存的文件。门洞用两侧及上方墙块构成，不用实墙遮住。家具、窗框、柜体可以独立文件，便于下一轮局部修改。多层需自行建模楼梯与洞口，不能凭模型断言结构可施工。

## 保存与修改

方案存档由 DSH 宿主管理。对话里的修改通过 ihome_propose_design 保存。源码较长时按建筑、家具或景观拆成模块，只提交本次改动的文件。工具失败时依据错误修正提案，不要用脚本直接改写磁盘存档。

已有打开的命名方案，即使空白，也使用 edit。初始化示例：

```json
{"action":"edit","designId":"实际方案ID","expectedRevision":0,"description":"依据附图生成首版，未标注尺寸采用估算。","operations":[{"entity":"project","action":"upsert","id":"project","value":{"entry":"main.js"}},{"entity":"file","action":"upsert","id":"main.js","value":{"source":"实际完整入口源码"}},{"entity":"file","action":"upsert","id":"furniture/sofa.js","value":{"source":"实际完整家具模块源码"}}]}
```

后续每个变化文件使用 `file upsert` 提交完整文件；删除文件用 `file remove` 且不传value；入口变化用 `project upsert`。所有操作在同一批最终校验并原子保存，因此可同批创建新入口、切换入口和删除旧入口。保留未改动文件。只在业主明确要新方案时用 create，提交完整 model.floors 和 model.project。探索另一方案用 copy；重命名用 rename；撤销最近模型修改用 undo，均须最新 expectedRevision 和明确 designId。

旧方案中的 floor.source、walls/openings/items 仍可兼容编辑。转换前先完整读取并明确转换范围；模型不允许新工程和旧几何共存，不能偷偷清空原有设计来通过校验。保留原方案并新建独立工程；工程楼层仅允许纯元数据，不能夹带旧 reference/assets。复制旧方案不会自动转换，只有明确重建原设计后才能移除原几何与媒体字段。已有 assets 只通过 asset upsert 调整位置/比例/旋转，或 remove；不能伪造或替换 assetId。

子专家返回实际文件源码、operations、designId、读取 revision、依据与估算。主 Agent 在当前对话通过 ihome_propose_design 确认，工具返回 applied 才能宣称保存。description 面向业主描述设计变化，不贴源码。工程不能用旧结构化统计断言面积、碰撞或需求满足；需要评审时结合实际工程与视图、原始图纸。正式采纳用 ihome_propose_design_decision，量房待办仅在业主要求时安排。

## 本地贴图与模型素材

工程可有 `project.assets`，将最多32个相对素材路径映射到已保存的本地 `sha256:...` 编号，例如 `{"textures/wood.jpg":"sha256:真实哈希"}`。只接受 PNG/JPG/JPEG/WebP/GLB；路径必须规范且不与其它文件重名。读取设计会返回路径与编号，修改源码或入口时保留该映射，不能猜造哈希或改成远端URL。

可写 `import wood from './textures/wood.jpg'`，然后 `new THREE.TextureLoader().loadAsync(wood)`；也可以使用 `new URL('./textures/wood.jpg', import.meta.url)`。GLB 使用内置 `import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'`，将本地素材导入得到的地址传给 `loadAsync`。素材路径相对引用它的模块，必须在assets中真实存在。可用本地 Three.js WebGL 扩展，如 RoomEnvironment、RoundedBoxGeometry、EffectComposer、RenderPass 和 UnrealBloomPass；使用 three/addons/...js，兼容 three/examples/jsm/...js。需要完全控制后期渲染循环时使用自启动入口。浏览器离线运行，只引用随工程提供的文件或可离线加载的扩展，避免 CDN、Worker、外置解码器以及依赖 WebGPU 的模块。导出iHome工程时会携带素材字节，可在另一台本机导入。
