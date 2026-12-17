import {test} from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {prepareImage} from '../images.js'
import {maxImageBytes} from '../../shared/billing.js'

test('no photo is required',async()=>{
  assert.deepEqual(await prepareImage(),[null,null])
  assert.deepEqual(await prepareImage(null),[null,null])
})

test('uploaded photos are resized and saved as WebP with a stable content key',async()=>{
  for (const format of ['png','jpeg','webp']) {
    const file = await sharp({create:{width:800,height:600,channels:3,background:'orange'}}).toFormat(format).toBuffer()
    const data = 'data:image/'+format+';base64,'+file.toString('base64')
    const [key, image] = await prepareImage(data)
    const meta = await sharp(image).metadata()
    assert.deepEqual([meta.format,meta.width,meta.height],['webp',600,375])
    assert.match(key,/^[0-9a-f]{64}$/)
    assert.equal((await prepareImage(data))[0],key)
  }
})

test('rejects invalid, mislabelled and oversized images',async()=>{
  for(const data of [4, 'data:image/svg+xml;base64,PHN2Zy8+', 'data:image/jpeg;base64,ZmFrZQ==',
    'data:image/png;base64,iVBORw0KGgo=', 'data:image/png;base64,'+Buffer.alloc(maxImageBytes+1).toString('base64')]){
    await assert.rejects(prepareImage(data),{status:400})
  }
})
