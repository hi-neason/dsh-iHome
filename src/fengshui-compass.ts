export const compassDirections = [
  { name:'北', trigram:'坎', sign:'☵', element:'水', advice:'留意实际采光、通风及潮湿情况，颜色与材质可按家庭偏好选择。' },
  { name:'东北', trigram:'艮', sign:'☶', element:'土', advice:'检查转角收纳和通道，不用大件家具堵住门柜开启范围。' },
  { name:'东', trigram:'震', sign:'☳', element:'木', advice:'结合窗的位置观察晨光，书桌与屏幕应避免直射眩光。' },
  { name:'东南', trigram:'巽', sign:'☴', element:'木', advice:'绿植按真实光照与养护条件选择，不因方位固定摆放。' },
  { name:'南', trigram:'离', sign:'☲', element:'火', advice:'核对季节性日照、遮阳和通风，避免凭图纸方位推断温度。' },
  { name:'西南', trigram:'坤', sign:'☷', element:'土', advice:'先满足家人的起居、储物与照护需求，再协调传统布置偏好。' },
  { name:'西', trigram:'兑', sign:'☱', element:'金', advice:'现场确认是否有西晒，镜面与金属饰面要核对反光。' },
  { name:'西北', trigram:'乾', sign:'☰', element:'金', advice:'核对家具靠背、门窗与通行关系，方位本身不能判断房间好坏。' },
] as const
export const mountains = ['子','癸','丑','艮','寅','甲','卯','乙','辰','巽','巳','丙','午','丁','未','坤','申','庚','酉','辛','戌','乾','亥','壬'] as const
export function normalizeAngle(angle:number) {
  if (!Number.isFinite(angle)) throw new Error('请填写有效角度。')
  return ((angle % 360) + 360) % 360
}
export function compassSector(bearing:number) { return Math.floor((normalizeAngle(bearing) + 22.5) / 45) % 8 }
export function mountainAt(bearing:number) { return mountains[Math.floor((normalizeAngle(bearing) + 7.5) / 15) % 24] }
/** Screen bearings turn clockwise from image-up. North follows the same contract as Sheet.north. */
export function pointBearing(point:{x:number,y:number}, center:{x:number,y:number}, north:number, aspect=1) {
  if (!(aspect>0) || !Number.isFinite(aspect)) throw new Error('图纸比例无效。')
  const x=(point.x-center.x)*aspect, y=point.y-center.y
  if (Math.hypot(x,y)<1e-8) return undefined
  return normalizeAngle(Math.atan2(x,-y)*180/Math.PI-north)
}
export function radialPoint(angle:number,radius:number) {
  const radians=normalizeAngle(angle)*Math.PI/180
  return {x:Math.sin(radians)*radius,y:-Math.cos(radians)*radius}
}
/** House Wenchang tradition, keyed by explicitly confirmed sitting direction. */
export function wenchangDirection(sitting:number) {
  if (!Number.isInteger(sitting)||sitting<0||sitting>7) throw new Error('请确认住宅坐向。')
  return [1,0,7,4,3,6,5,2][sitting]
}

/** Annual center star decreases by one each Li-Chun year, flying forward in Luo-Shu order.
 * This is the annual overlay only. It contains no dwelling-period, facing or sitting star chart.
 */
export function annualStars(year:number) {
  if (!Number.isInteger(year)||year<1901||year>2098) throw new Error('流年盘支持 1901 至 2098 年。')
  const center=((2026-year)%9+9)%9+1
  const offsets=[5,3,7,8,4,6,2,1]
  return {year,center,directions:offsets.map(offset=>(center+offset-1)%9+1)}
}
