// Pure, zero-dependency ISO/IEC 18004 QR Code encoder (Byte mode, Versions 1-6).
// Produces matrix modules, SVG path data, and standalone SVG markup offline
// with zero external network calls or tracking.

const VERSION_SPECS = {
  L: [
    null,
    { totalCodewords: 26, ecPerBlock: 7, blocks: 1, dataPerBlock: 19 },
    { totalCodewords: 44, ecPerBlock: 10, blocks: 1, dataPerBlock: 34 },
    { totalCodewords: 70, ecPerBlock: 15, blocks: 1, dataPerBlock: 55 },
    { totalCodewords: 100, ecPerBlock: 20, blocks: 1, dataPerBlock: 80 },
    { totalCodewords: 134, ecPerBlock: 26, blocks: 1, dataPerBlock: 108 },
    { totalCodewords: 172, ecPerBlock: 18, blocks: 2, dataPerBlock: 68 },
  ],
  M: [
    null,
    { totalCodewords: 26, ecPerBlock: 10, blocks: 1, dataPerBlock: 16 },
    { totalCodewords: 44, ecPerBlock: 16, blocks: 1, dataPerBlock: 28 },
    { totalCodewords: 70, ecPerBlock: 26, blocks: 1, dataPerBlock: 44 },
    { totalCodewords: 100, ecPerBlock: 18, blocks: 2, dataPerBlock: 32 },
    { totalCodewords: 134, ecPerBlock: 24, blocks: 2, dataPerBlock: 43 },
    { totalCodewords: 172, ecPerBlock: 16, blocks: 4, dataPerBlock: 27 },
  ],
}

const EC_FORMAT_BITS = {
  L: 0b01,
  M: 0b00,
}

const ALIGNMENT_CENTERS = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
]

const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
;(function initGaloisField() {
  let x = 1
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x
    GF_LOG[x] = i
    x <<= 1
    if (x & 0x100) {
      x ^= 0x11d
    }
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255]
  }
})()

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0
  return GF_EXP[GF_LOG[a] + GF_LOG[b]]
}

function buildGeneratorPolynomial(degree) {
  let poly = new Uint8Array([1])
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1)
    const factor = GF_EXP[i]
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j]
      next[j + 1] ^= gfMul(poly[j], factor)
    }
    poly = next
  }
  return poly
}

function computeReedSolomonEc(dataBytes, ecLen) {
  const gen = buildGeneratorPolynomial(ecLen)
  const remainder = new Uint8Array(ecLen)
  for (let i = 0; i < dataBytes.length; i++) {
    const factor = dataBytes[i] ^ remainder[0]
    for (let j = 0; j < ecLen - 1; j++) {
      remainder[j] = remainder[j + 1]
    }
    remainder[ecLen - 1] = 0
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j++) {
        remainder[j] ^= gfMul(gen[j + 1], factor)
      }
    }
  }
  return remainder
}

function selectVersionAndLevel(byteLength, preferredEcc = "M") {
  const order = preferredEcc === "L" ? ["L"] : ["M", "L"]
  for (const ecc of order) {
    const table = VERSION_SPECS[ecc]
    for (let version = 1; version <= 6; version++) {
      const spec = table[version]
      const totalDataCodewords = spec.blocks * spec.dataPerBlock
      // Byte mode in V1-V6 uses 4-bit mode + 8-bit char count = 12 bits overhead (leaves totalDataCodewords - 2 bytes)
      const maxBytes = totalDataCodewords - 2
      if (byteLength <= maxBytes) {
        return { version, ecc, spec, totalDataCodewords }
      }
    }
  }
  throw new RangeError(
    `QR payload is too long (${byteLength} UTF-8 bytes; max supported in Version 6 is 134 bytes).`,
  )
}

function encodeDataCodewords(utf8Bytes, totalDataCodewords) {
  const bits = []
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1)
    }
  }

  // Byte mode indicator (0100) + 8-bit byte count (Versions 1-9)
  pushBits(0b0100, 4)
  pushBits(utf8Bytes.length, 8)
  for (let i = 0; i < utf8Bytes.length; i++) {
    pushBits(utf8Bytes[i], 8)
  }

  const capacityBits = totalDataCodewords * 8
  const terminatorLen = Math.min(4, capacityBits - bits.length)
  for (let i = 0; i < terminatorLen; i++) bits.push(0)
  while (bits.length % 8 !== 0) bits.push(0)

  const codewords = new Uint8Array(totalDataCodewords)
  const filledBytes = bits.length / 8
  for (let i = 0; i < filledBytes; i++) {
    let byte = 0
    for (let b = 0; b < 8; b++) {
      byte = (byte << 1) | bits[i * 8 + b]
    }
    codewords[i] = byte
  }

  const pads = [0xec, 0x11]
  for (let i = filledBytes; i < totalDataCodewords; i++) {
    codewords[i] = pads[(i - filledBytes) % 2]
  }
  return codewords
}

function buildFullCodewordBits(utf8Bytes, version, spec) {
  const totalDataCodewords = spec.blocks * spec.dataPerBlock
  const dataCodewords = encodeDataCodewords(utf8Bytes, totalDataCodewords)

  const dataBlocks = []
  const ecBlocks = []
  let offset = 0
  for (let b = 0; b < spec.blocks; b++) {
    const block = dataCodewords.subarray(offset, offset + spec.dataPerBlock)
    offset += spec.dataPerBlock
    dataBlocks.push(block)
    ecBlocks.push(computeReedSolomonEc(block, spec.ecPerBlock))
  }

  const interleaved = []
  for (let i = 0; i < spec.dataPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) {
      interleaved.push(dataBlocks[b][i])
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) {
      interleaved.push(ecBlocks[b][i])
    }
  }

  const bits = []
  for (let i = 0; i < interleaved.length; i++) {
    const byte = interleaved[i]
    for (let b = 7; b >= 0; b--) {
      bits.push((byte >>> b) & 1)
    }
  }

  const remainderBits = version >= 2 ? 7 : 0
  for (let i = 0; i < remainderBits; i++) {
    bits.push(0)
  }

  return bits
}

function createBaseMatrix(version) {
  const size = 17 + version * 4
  const modules = Array.from({ length: size }, () => new Array(size).fill(false))
  const isFunction = Array.from({ length: size }, () => new Array(size).fill(false))

  const setFunc = (r, c, dark) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return
    modules[r][c] = Boolean(dark)
    isFunction[r][c] = true
  }

  const placeFinder = (topR, leftC) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = topR + dr
        const c = leftC + dc
        if (r < 0 || r >= size || c < 0 || c >= size) continue
        const inSquare = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6
        const dark =
          inSquare && Math.max(Math.abs(dr - 3), Math.abs(dc - 3)) !== 2
        setFunc(r, c, dark)
      }
    }
  }

  placeFinder(0, 0)
  placeFinder(0, size - 7)
  placeFinder(size - 7, 0)

  // Alignment patterns (skipping finder pattern corners)
  const centers = ALIGNMENT_CENTERS[version]
  for (let i = 0; i < centers.length; i++) {
    for (let j = 0; j < centers.length; j++) {
      if (
        (i === 0 && j === 0)
        || (i === 0 && j === centers.length - 1)
        || (i === centers.length - 1 && j === 0)
      ) {
        continue
      }
      const cr = centers[i]
      const cc = centers[j]
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1
          setFunc(cr + dr, cc + dc, dark)
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (!isFunction[6][i]) setFunc(6, i, i % 2 === 0)
    if (!isFunction[i][6]) setFunc(i, 6, i % 2 === 0)
  }

  // Dark module & reserve format info slots
  setFunc(size - 8, 8, true)
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(8, i, false)
      setFunc(i, 8, false)
    }
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, size - 1 - i, false)
  }
  for (let i = 0; i < 7; i++) {
    setFunc(size - 1 - i, 8, false)
  }

  return { size, modules, isFunction }
}

function placeDataBits(modules, isFunction, size, bits) {
  let bitIdx = 0
  let upward = true

  for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) rightCol = 5
    for (let step = 0; step < size; step++) {
      const row = upward ? size - 1 - step : step
      for (let dc = 0; dc < 2; dc++) {
        const col = rightCol - dc
        if (!isFunction[row][col]) {
          const dark = bitIdx < bits.length ? bits[bitIdx] === 1 : false
          modules[row][col] = dark
          bitIdx++
        }
      }
    }
    upward = !upward
  }
}

function maskCondition(mask, r, c) {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0
    case 1:
      return r % 2 === 0
    case 2:
      return c % 3 === 0
    case 3:
      return (r + c) % 3 === 0
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0
    case 7:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
    default:
      return false
  }
}

function computeFormatWord(ecc, mask) {
  const data5 = ((EC_FORMAT_BITS[ecc] ?? 0) << 3) | mask
  let rem = data5 << 10
  for (let bit = 14; bit >= 10; bit--) {
    if ((rem >>> bit) & 1) {
      rem ^= 0x537 << (bit - 10)
    }
  }
  return ((data5 << 10) | rem) ^ 0x5412
}

function writeFormatBits(modules, size, ecc, mask) {
  const word = computeFormatWord(ecc, mask)
  const getBit = (i) => ((word >>> i) & 1) === 1

  // Copy 1 around top-left finder
  for (let i = 0; i <= 5; i++) modules[i][8] = getBit(i)
  modules[7][8] = getBit(6)
  modules[8][8] = getBit(7)
  modules[8][7] = getBit(8)
  for (let i = 9; i < 15; i++) modules[8][14 - i] = getBit(i)

  // Copy 2 split between top-right and bottom-left
  for (let i = 0; i < 8; i++) modules[8][size - 1 - i] = getBit(i)
  for (let i = 8; i < 15; i++) modules[size - 15 + i][8] = getBit(i)
}

function computePenalty(modules, size) {
  let score = 0

  // Rule 1: runs of >= 5 identical modules in rows and cols
  for (let r = 0; r < size; r++) {
    let runColor = modules[r][0]
    let runLen = 1
    for (let c = 1; c < size; c++) {
      if (modules[r][c] === runColor) {
        runLen++
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5)
        runColor = modules[r][c]
        runLen = 1
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5)
  }

  for (let c = 0; c < size; c++) {
    let runColor = modules[0][c]
    let runLen = 1
    for (let r = 1; r < size; r++) {
      if (modules[r][c] === runColor) {
        runLen++
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5)
        runColor = modules[r][c]
        runLen = 1
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5)
  }

  // Rule 2: 2x2 same-color blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = modules[r][c]
      if (
        v === modules[r][c + 1]
        && v === modules[r + 1][c]
        && v === modules[r + 1][c + 1]
      ) {
        score += 3
      }
    }
  }

  // Rule 3: 1:1:3:1:1 finder-like patterns with 4 light modules adjacent
  const matchesPattern = (line, idx) => {
    // 10111010000 or 00001011101
    const p1 = [true, false, true, true, true, false, true, false, false, false, false]
    const p2 = [false, false, false, false, true, false, true, true, true, false, true]
    let m1 = true
    let m2 = true
    for (let k = 0; k < 11; k++) {
      if (line[idx + k] !== p1[k]) m1 = false
      if (line[idx + k] !== p2[k]) m2 = false
    }
    return m1 || m2
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= size - 11; c++) {
      if (matchesPattern(modules[r], c)) score += 40
    }
  }
  for (let c = 0; c < size; c++) {
    const colLine = new Array(size)
    for (let r = 0; r < size; r++) colLine[r] = modules[r][c]
    for (let r = 0; r <= size - 11; r++) {
      if (matchesPattern(colLine, r)) score += 40
    }
  }

  // Rule 4: dark module balance
  let darkCount = 0
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) darkCount++
    }
  }
  const total = size * size
  const k = Math.ceil(Math.abs(darkCount * 20 - total * 10) / total) - 1
  if (k > 0) score += k * 10

  return score
}

/**
 * Encode a UTF-8 string into a QR matrix.
 * @param {string} text
 * @param {{ ecc?: "M" | "L" }} [options]
 */
export function generateQrMatrix(text, options = {}) {
  if (typeof text !== "string" || text.length === 0) {
    throw new TypeError("QR text must be a non-empty string.")
  }
  const utf8Bytes = new TextEncoder().encode(text)
  const preferredEcc = options.ecc === "L" ? "L" : "M"
  const { version, ecc, spec } = selectVersionAndLevel(utf8Bytes.length, preferredEcc)
  const bits = buildFullCodewordBits(utf8Bytes, version, spec)
  const base = createBaseMatrix(version)
  placeDataBits(base.modules, base.isFunction, base.size, bits)

  let bestMask = 0
  let bestScore = Infinity
  let bestModules = null

  for (let mask = 0; mask < 8; mask++) {
    const candidate = base.modules.map((row, r) =>
      row.map((val, c) =>
        base.isFunction[r][c] ? val : Boolean(val ^ maskCondition(mask, r, c)),
      ),
    )
    writeFormatBits(candidate, base.size, ecc, mask)
    const penalty = computePenalty(candidate, base.size)
    if (penalty < bestScore) {
      bestScore = penalty
      bestMask = mask
      bestModules = candidate
    }
  }

  return {
    version,
    ecc,
    mask: bestMask,
    size: base.size,
    modules: bestModules,
  }
}

/**
 * Generate an SVG path + complete SVG document for a QR code with quiet zone.
 * @param {string} text
 * @param {{
 *   ecc?: "M" | "L",
 *   margin?: number,
 *   darkColor?: string,
 *   lightColor?: string,
 *   pixelSize?: number,
 * }} [options]
 */
export function generateQrSvg(text, options = {}) {
  const margin = typeof options.margin === "number" && options.margin >= 0 ? options.margin : 4
  const darkColor = options.darkColor ?? "#2c221b"
  const lightColor = options.lightColor ?? "#ffffff"
  const pixelSize = options.pixelSize ?? 512

  const qr = generateQrMatrix(text, { ecc: options.ecc })
  const viewBoxSize = qr.size + margin * 2

  const segments = []
  for (let r = 0; r < qr.size; r++) {
    let c = 0
    while (c < qr.size) {
      if (!qr.modules[r][c]) {
        c++
        continue
      }
      let run = 1
      while (c + run < qr.size && qr.modules[r][c + run]) {
        run++
      }
      segments.push(`M${c + margin} ${r + margin}h${run}v1h-${run}z`)
      c += run
    }
  }

  const pathData = segments.join("")
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewBoxSize} ${viewBoxSize}" width="${pixelSize}" height="${pixelSize}" shape-rendering="crispEdges">`,
    lightColor !== "transparent"
      ? `<rect width="${viewBoxSize}" height="${viewBoxSize}" fill="${lightColor}"/>`
      : "",
    `<path d="${pathData}" fill="${darkColor}"/>`,
    `</svg>`,
  ]
    .filter(Boolean)
    .join("")

  return {
    ...qr,
    margin,
    viewBoxSize,
    pathData,
    svg,
  }
}
