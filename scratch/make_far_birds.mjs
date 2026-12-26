// The photographs of photograph_birds.py -> one small strip: row 0 geese (12 pictures of a wing beat), row 1 cardinals (12 + gliding).
// Both fly to the left.
// node make_far_birds.mjs <folder with the photographs> <out.webp>
import sharp from 'sharp';
import fs from 'node:fs';
const [dir, out] = process.argv.slice(2), C = 128;
const parts = [];
for (const [row, kind] of ['goose', 'cardinal'].entries()) for (const [i, f] of fs.readdirSync(dir).filter((f) => f.startsWith(kind)).sort().entries()) parts.push({ input: await sharp(`${dir}/${f}`).flop(kind === 'cardinal').toBuffer(), left: i * C, top: row * C });
const r = await sharp({ create: { width: 13 * C, height: 2 * C, channels: 4, background: '#0000' } }).composite(parts).png().toBuffer();
const i = await sharp(r).resize(13 * 80).webp({ quality: 82, alphaQuality: 90, effort: 6 }).toFile(out);
console.log(i.width, i.height, (i.size / 1024).toFixed(1) + ' KB');
