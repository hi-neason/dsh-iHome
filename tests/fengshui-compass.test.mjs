import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeAngle,compassSector,mountainAt,pointBearing,wenchangDirection,radialPoint} from '../src/fengshui-compass.ts'

test('north calibration follows clockwise image bearings and preserves rectangular image aspect',()=>{
  assert.equal(pointBearing({x:.5,y:0},{x:.5,y:.5},0),0)
  assert.equal(pointBearing({x:1,y:.5},{x:.5,y:.5},90),0)
  assert.equal(pointBearing({x:.5,y:1},{x:.5,y:.5},0),180)
  assert.equal(pointBearing({x:.5,y:.5},{x:.5,y:.5},0),undefined)
  assert.equal(pointBearing({x:.75,y:0},{x:.5,y:.5},0,2),45)
  assert.throws(()=>pointBearing({x:1,y:0},{x:0,y:0},0,0))
})
test('eight directions and twenty-four mountains wrap correctly at boundaries',()=>{
  assert.equal(normalizeAngle(-90),270)
  assert.equal(compassSector(359),0)
  assert.equal(compassSector(22.49),0)
  assert.equal(compassSector(22.5),1)
  assert.equal(mountainAt(0),'子')
  assert.equal(mountainAt(90),'卯')
  assert.equal(mountainAt(180),'午')
  assert.equal(mountainAt(270),'酉')
  assert.equal(mountainAt(352.5),'子')
  assert.equal(mountainAt(352.49),'壬')
  assert.throws(()=>normalizeAngle(NaN))
  assert.throws(()=>compassSector(Infinity))
  assert.deepEqual(radialPoint(0,100),{x:0,y:-100})
})
test('house Wenchang requires an explicit sitting direction and maps all eight houses',()=>{
  assert.deepEqual(Array.from({length:8},(_,i)=>wenchangDirection(i)),[1,0,7,4,3,6,5,2])
  for(const v of [-1,8,1.5,NaN])assert.throws(()=>wenchangDirection(v))
})

test('annual stars use explicit Li-Chun years and the traditional Luo-Shu flight sequence',async()=>{
  const {annualStars}=await import('../src/fengshui-compass.ts')
  assert.deepEqual(annualStars(2026),{year:2026,center:1,directions:[6,4,8,9,5,7,3,2]})
  assert.equal(annualStars(2024).center,3)
  assert.equal(annualStars(2025).center,2)
  assert.equal(annualStars(2027).center,9)
  assert.equal(annualStars(2035).center,1)
  for(let year=1901;year<=2098;year++)assert.equal(new Set([annualStars(year).center,...annualStars(year).directions]).size,9)
  for(const year of [1900,2099,2026.5,NaN])assert.throws(()=>annualStars(year))
})
