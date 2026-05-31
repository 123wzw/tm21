import fs from 'fs';

const icoData = Buffer.alloc(22 + 40 + 4 + 4);

let offset = 0;

icoData.writeUInt16LE(0, offset); offset += 2;
icoData.writeUInt16LE(1, offset); offset += 2;
icoData.writeUInt16LE(1, offset); offset += 2;

icoData.writeUInt8(1, offset); offset += 1;
icoData.writeUInt8(1, offset); offset += 1;
icoData.writeUInt8(0, offset); offset += 1;
icoData.writeUInt8(0, offset); offset += 1;
icoData.writeUInt16LE(1, offset); offset += 2;
icoData.writeUInt16LE(32, offset); offset += 2;
icoData.writeUInt32LE(48, offset); offset += 4;
icoData.writeUInt32LE(22, offset); offset += 4;

icoData.writeUInt32LE(40, offset); offset += 4;
icoData.writeInt32LE(1, offset); offset += 4;
icoData.writeInt32LE(2, offset); offset += 4;
icoData.writeUInt16LE(1, offset); offset += 2;
icoData.writeUInt16LE(32, offset); offset += 2;
icoData.writeUInt32LE(0, offset); offset += 4;
icoData.writeUInt32LE(4, offset); offset += 4;
icoData.writeInt32LE(0, offset); offset += 4;
icoData.writeInt32LE(0, offset); offset += 4;
icoData.writeUInt32LE(0, offset); offset += 4;
icoData.writeUInt32LE(0, offset); offset += 4;

icoData.writeUInt32LE(0xFF000000, offset); offset += 4;

icoData.writeUInt8(0x00, offset); offset += 1;
icoData.writeUInt8(0x00, offset); offset += 1;
icoData.writeUInt8(0x00, offset); offset += 1;
icoData.writeUInt8(0x00, offset); offset += 1;

fs.writeFileSync('icons/icon.ico', icoData);
console.log('Created icon.ico');
