import {createHash} from 'node:crypto'
import sharp from 'sharp'
import {maxImageBytes, imageTypes} from '../shared/billing.js'

function invalid(message) {
  return Object.assign(new Error(message), {status:400})
}

export async function prepareImage(data) {
  // Omitted preserves the current photo. An explicit null removes it.
  if (data == null) return [null, null]
  const error = 'Choose a valid JPG, PNG or WebP image.'
  if (typeof data !== 'string') throw invalid(error)
  const comma = data.indexOf(',')
  const type = imageTypes.find(t => data.slice(0,comma) === 'data:'+t+';base64')
  if (!type) throw invalid(error)
  const input = Buffer.from(data.slice(comma+1), 'base64')
  if (input.length > maxImageBytes) throw invalid('Choose an image up to 8 MB.')
  const signature = {
    'image/jpeg': input[0]===255 && input[1]===216 && input[2]===255,
    'image/png': input.toString('hex',0,8)==='89504e470d0a1a0a',
    'image/webp': input.toString('ascii',0,4)==='RIFF' && input.toString('ascii',8,12)==='WEBP'
  }
  if (!signature[type]) throw invalid(error)
  try {
    const image = await sharp(input, {limitInputPixels: 40000000})
      .rotate().resize(600, 375, {fit:'cover'}).webp({quality:84}).toBuffer()
    return [createHash('sha256').update(image).digest('hex'), image]
  } catch {
    throw invalid('Could not read this photo. Choose a JPG, PNG or WebP up to 40 megapixels.')
  }
}
