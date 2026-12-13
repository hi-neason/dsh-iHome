import type { DesignFloor, DesignScheme } from './design-model'

// Illustrative plan only. It is never registered as a household design.
export function demoPlan(): DesignScheme {
  const floor: DesignFloor = { id: 'demo', name: '示例平层', elevation: 0, height: 2.8, items: [], walls: [], openings: [] }
  function wall(id: string, x1: number, z1: number, x2: number, z2: number) {
    floor.walls.push({ id, name: id, x1, z1, x2, z2, thickness: .13 })
  }
  function opening(name: string, wallId: string, offset: number, width: number, window = false) {
    floor.openings.push({ id: name, name, wallId, offset, width, kind: window ? 'window' : 'door', height: 2, sill: 0 })
  }
  function item(name: string, x: number, z: number, width: number, depth: number, room = false) {
    floor.items.push({ id: name, name, x, z, width, depth, rotation: 0, height: 1, kind: room ? 'room' : 'furniture' })
  }
  wall('a',0,0,10,0); wall('b',10,0,10,7); wall('c',0,7,10,7); wall('d',0,0,0,7)
  wall('e',6,0,6,7); wall('f',6,4,10,4); wall('g',8.4,4,8.4,7)
  opening('入户门','c',1.3,1.2); opening('阳台窗','a',.6,3.7,true)
  opening('卧室门','e',2.5,1); opening('厨房门','e',4.4,1.1); opening('卫浴门','f',2.7,.9)
  opening('卧室窗','a',7,2,true)
  item('客餐厅',3,3.5,6,7,true); item('主卧',8,2,4,4,true)
  item('厨房',7.2,5.5,2.4,3,true); item('卫浴',9.2,5.5,1.6,3,true)
  item('床',8.6,1.6,2,1.8); item('衣柜',6.5,1.1,.65,1.9)
  item('灶台',6.55,6.58,.68,.6); item('水槽',7.86,6.58,.7,.6)
  item('沙发',5.25,2,.97,2.65); item('茶几',3.98,2,.6,1.4)
  item('餐桌',4.2,5.5,1.7,.92); item('玄关柜',.4,5.8,.45,2.1)
  return { id: 'demo', name: '演示户型', model: { floors: [floor] }, versions: [] }
}
