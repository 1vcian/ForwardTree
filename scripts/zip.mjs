// A minimal ZIP writer, so packaging needs nothing but Node and gives the
// same bytes on every machine (fixed dates, files in a fixed order).

import { crc32, deflateRawSync } from 'node:zlib';

/** files: [{ name: 'path/in/zip', data: Buffer }] -> Buffer */
export function zip(files) {
  const locals = [];
  const central = [];
  let offset = 0;

  for (const { name, data } of [...files].sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const path = Buffer.from(name);
    const deflated = deflateRawSync(data, { level: 9 });
    const stored = deflated.length < data.length ? deflated : data;

    // The fields shared by the local header and the central directory.
    const info = Buffer.alloc(26);
    info.writeUInt16LE(20, 0); // version needed
    info.writeUInt16LE(0x0800, 2); // names are UTF-8
    info.writeUInt16LE(stored === deflated ? 8 : 0, 4); // deflate or store
    info.writeUInt16LE(0, 6); // time 00:00
    info.writeUInt16LE(0x21, 8); // date 1980-01-01
    info.writeUInt32LE(crc32(data), 10);
    info.writeUInt32LE(stored.length, 14);
    info.writeUInt32LE(data.length, 18);
    info.writeUInt16LE(path.length, 22);

    const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), info, path, stored]);
    const entry = Buffer.alloc(46);
    entry.write('PK\x01\x02', 0, 'latin1');
    entry.writeUInt16LE(20, 4); // version made by
    info.copy(entry, 6);
    entry.writeUInt32LE(offset, 42);
    locals.push(local);
    central.push(entry, path);
    offset += local.length;
  }

  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 0, 'latin1');
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}
