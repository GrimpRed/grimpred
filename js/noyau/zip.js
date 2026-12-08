// Zip sans compression (« stocké »), écrit à la main : aucune bibliothèque (P4).
// Suffit pour quelques tableaux CSV ; lu par Windows, macOS, Excel et Fichiers.

const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

/** @param {Uint8Array} o */
export function crc32(o) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < o.length; i++) c = TABLE[(c ^ o[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

/** @param {Date} d */
function dateDos(d) {
  return {
    heure: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    jour: ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
  };
}

/**
 * @param {Array<{nom: string, octets: Uint8Array}>} fichiers
 * @param {Date} [quand]
 * @returns {Uint8Array<ArrayBuffer>}
 */
export function zipper(fichiers, quand = new Date()) {
  const enc = new TextEncoder();
  const { heure, jour } = dateDos(quand);
  /** @type {Uint8Array[]} */
  const parties = [];
  /** @type {Uint8Array[]} */
  const central = [];
  let decalage = 0;
  for (const f of fichiers) {
    const nom = enc.encode(f.nom);
    const crc = crc32(f.octets);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);        // noms en UTF-8
    local.setUint16(8, 0, true);             // stocké
    local.setUint16(10, heure, true);
    local.setUint16(12, jour, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, f.octets.length, true);
    local.setUint32(22, f.octets.length, true);
    local.setUint16(26, nom.length, true);
    parties.push(new Uint8Array(local.buffer), nom, f.octets);

    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x0800, true);
    c.setUint16(10, 0, true);
    c.setUint16(12, heure, true);
    c.setUint16(14, jour, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, f.octets.length, true);
    c.setUint32(24, f.octets.length, true);
    c.setUint16(28, nom.length, true);
    c.setUint32(42, decalage, true);
    central.push(new Uint8Array(c.buffer), nom);
    decalage += 30 + nom.length + f.octets.length;
  }
  const tailleCentral = central.reduce((t, x) => t + x.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true);
  fin.setUint16(8, fichiers.length, true);
  fin.setUint16(10, fichiers.length, true);
  fin.setUint32(12, tailleCentral, true);
  fin.setUint32(16, decalage, true);
  const tout = [...parties, ...central, new Uint8Array(fin.buffer)];
  const sortie = new Uint8Array(tout.reduce((t, x) => t + x.length, 0));
  let p = 0;
  for (const x of tout) { sortie.set(x, p); p += x.length; }
  return sortie;
}
